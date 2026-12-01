// 합치기 작업 큐 상태 머신: 멱등 등록 · 조건부 원자적 claim · lease/heartbeat · 재시도 · 완료/실패.
import { randomBytes } from 'node:crypto';
import type { AssembleJob, AssembleJobState, AssembleResultFile } from '@/shared/types';
import { getDb } from './db';

export const DEFAULT_LEASE_MS = 60_000;
export const MAX_JOB_ATTEMPTS = 3;

export class JobConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JobConflictError';
  }
}

interface JobRow {
  id: string;
  episode_id: string;
  take_id: string;
  owner_id: string;
  generation: number;
  idempotency_key: string;
  state: AssembleJobState;
  attempt: number;
  lease_owner: string | null;
  lease_expires_at_ms: number | null;
  heartbeat_at_ms: number | null;
  progress_text: string;
  result_prefix: string | null;
  files_json: string | null;
  error: string | null;
  created_at_ms: number;
  started_at_ms: number | null;
  finished_at_ms: number | null;
}

function toJob(row: JobRow): AssembleJob {
  let files: AssembleResultFile[] = [];
  if (row.files_json) {
    try {
      files = JSON.parse(row.files_json) as AssembleResultFile[];
    } catch {
      files = [];
    }
  }
  return {
    id: row.id,
    episodeId: row.episode_id,
    takeId: row.take_id,
    ownerId: row.owner_id,
    generation: Number(row.generation),
    idempotencyKey: row.idempotency_key,
    state: row.state,
    attempt: Number(row.attempt),
    leaseOwner: row.lease_owner,
    leaseExpiresAtMs: row.lease_expires_at_ms === null ? null : Number(row.lease_expires_at_ms),
    heartbeatAtMs: row.heartbeat_at_ms === null ? null : Number(row.heartbeat_at_ms),
    progressText: row.progress_text ?? '',
    resultPrefix: row.result_prefix,
    files,
    error: row.error,
    createdAtMs: Number(row.created_at_ms),
    startedAtMs: row.started_at_ms === null ? null : Number(row.started_at_ms),
    finishedAtMs: row.finished_at_ms === null ? null : Number(row.finished_at_ms),
  };
}

/** 시도 횟수 상한에 도달했고 lease가 만료된 running 작업을 failed로 자동 정리한다 */
export async function expireExhaustedAssembleJobs(nowMs = Date.now()): Promise<number> {
  return getDb().execute(
    `UPDATE assemble_jobs
     SET state = 'failed',
         lease_expires_at_ms = NULL,
         heartbeat_at_ms = ?,
         progress_text = '실패',
         error = COALESCE(error, '워커 응답 시간 초과(최대 재시도 초과)'),
         finished_at_ms = ?
     WHERE state = 'running'
       AND lease_expires_at_ms IS NOT NULL
       AND lease_expires_at_ms < ?
       AND attempt >= ?`,
    [nowMs, nowMs, nowMs, MAX_JOB_ATTEMPTS],
  );
}

export async function getAssembleJobById(jobId: string, nowMs = Date.now()): Promise<AssembleJob | null> {
  await expireExhaustedAssembleJobs(nowMs);
  const { results } = await getDb().query<JobRow>('SELECT * FROM assemble_jobs WHERE id = ? LIMIT 1', [jobId]);
  return results[0] ? toJob(results[0]) : null;
}

export async function getLatestAssembleJob(
  episodeId: string,
  takeId: string,
  nowMs = Date.now(),
): Promise<AssembleJob | null> {
  await expireExhaustedAssembleJobs(nowMs);
  const { results } = await getDb().query<JobRow>(
    `SELECT * FROM assemble_jobs
     WHERE episode_id = ? AND take_id = ?
     ORDER BY generation DESC
     LIMIT 1`,
    [episodeId, takeId],
  );
  return results[0] ? toJob(results[0]) : null;
}

export async function listRecentAssembleJobs(limit = 30, nowMs = Date.now()): Promise<AssembleJob[]> {
  await expireExhaustedAssembleJobs(nowMs);
  const { results } = await getDb().query<JobRow>(
    'SELECT * FROM assemble_jobs ORDER BY created_at_ms DESC LIMIT ?',
    [limit],
  );
  return results.map(toJob);
}

export async function enqueueAssembleJob(input: {
  episodeId: string;
  takeId: string;
  ownerId: string;
  idempotencyKey?: string;
  nowMs?: number;
}): Promise<{ job: AssembleJob; created: boolean }> {
  const now = input.nowMs ?? Date.now();
  await expireExhaustedAssembleJobs(now);
  const db = getDb();

  const scopedIdempotencyKey = input.idempotencyKey
    ? `${input.ownerId}:${input.episodeId}:${input.takeId}:${input.idempotencyKey}`
    : null;

  // 1) 같은 idempotencyKey가 이미 있으면 그대로 반환(네트워크 재시도 멱등)
  if (scopedIdempotencyKey) {
    const { results } = await db.query<JobRow>(
      'SELECT * FROM assemble_jobs WHERE idempotency_key = ? LIMIT 1',
      [scopedIdempotencyKey],
    );
    if (results[0]) return { job: toJob(results[0]), created: false };
  }

  // 2) 같은 take에 이미 queued/running job이 있으면 중복 생성하지 않고 반환
  const { results: existingActive } = await db.query<JobRow>(
    `SELECT * FROM assemble_jobs
     WHERE episode_id = ? AND take_id = ? AND state IN ('queued', 'running')
     ORDER BY generation DESC
     LIMIT 1`,
    [input.episodeId, input.takeId],
  );
  if (existingActive[0]) return { job: toJob(existingActive[0]), created: false };

  // 3) 베타 가드레일: 한 유저가 동시에 진행할 수 있는 합치기 작업은 1건
  const { results: ownerBusy } = await db.query<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM assemble_jobs
     WHERE owner_id = ? AND state IN ('queued', 'running')`,
    [input.ownerId],
  );
  if (Number(ownerBusy[0]?.cnt ?? 0) > 0) {
    throw new JobConflictError('이미 진행 중인 합치기 작업이 있습니다. 완료된 뒤 다시 시도해 주세요');
  }

  // 4) 새 generation 발급
  const { results: maxGen } = await db.query<{ g: number | null }>(
    'SELECT MAX(generation) AS g FROM assemble_jobs WHERE episode_id = ? AND take_id = ?',
    [input.episodeId, input.takeId],
  );
  const generation = Number(maxGen[0]?.g ?? 0) + 1;
  const id = `j_${randomBytes(8).toString('hex')}`;
  const idempotencyKey = scopedIdempotencyKey ?? `${input.ownerId}:${input.episodeId}:${input.takeId}:g${generation}`;

  try {
    const { results } = await db.query<JobRow>(
      `INSERT INTO assemble_jobs (
         id, episode_id, take_id, owner_id, generation, idempotency_key,
         state, attempt, progress_text, created_at_ms
       ) VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, '대기 중', ?)
       RETURNING *`,
      [id, input.episodeId, input.takeId, input.ownerId, generation, idempotencyKey, now],
    );
    return { job: toJob(results[0]), created: true };
  } catch (error) {
    // 동시 요청으로 UNIQUE 충돌 시 이미 등록된 job을 조회해 반환
    const latest = await getLatestAssembleJob(input.episodeId, input.takeId, now);
    if (latest && (latest.idempotencyKey === idempotencyKey || latest.state === 'queued' || latest.state === 'running')) {
      return { job: latest, created: false };
    }
    throw error;
  }
}

export async function getQueuePosition(jobId: string): Promise<number> {
  const job = await getAssembleJobById(jobId);
  if (!job || job.state !== 'queued') return 0;
  const { results } = await getDb().query<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM assemble_jobs
     WHERE state = 'running'
        OR (state = 'queued' AND (created_at_ms < ? OR (created_at_ms = ? AND id < ?)))`,
    [job.createdAtMs, job.createdAtMs, job.id],
  );
  return Number(results[0]?.cnt ?? 0);
}

/** 조건부 원자적 선점: queued 작업 또는 lease가 만료된 running 작업 중 가장 오래된 1건을 가져간다 */
export async function claimNextAssembleJob(
  workerId: string,
  leaseMs = DEFAULT_LEASE_MS,
  nowMs = Date.now(),
): Promise<AssembleJob | null> {
  await expireExhaustedAssembleJobs(nowMs);
  const leaseUntil = nowMs + leaseMs;
  const { results } = await getDb().query<JobRow>(
    `UPDATE assemble_jobs
     SET state = 'running',
         attempt = attempt + 1,
         lease_owner = ?,
         lease_expires_at_ms = ?,
         heartbeat_at_ms = ?,
         started_at_ms = COALESCE(started_at_ms, ?),
         progress_text = '작업 준비 중',
         error = NULL
     WHERE id = (
       SELECT id FROM assemble_jobs
       WHERE attempt < ?
         AND (
           state = 'queued'
           OR (state = 'running' AND lease_expires_at_ms IS NOT NULL AND lease_expires_at_ms < ?)
         )
       ORDER BY created_at_ms ASC, id ASC
       LIMIT 1
     )
     AND attempt < ?
     AND (
       state = 'queued'
       OR (state = 'running' AND lease_expires_at_ms IS NOT NULL AND lease_expires_at_ms < ?)
     )
     RETURNING *`,
    [workerId, leaseUntil, nowMs, nowMs, MAX_JOB_ATTEMPTS, nowMs, MAX_JOB_ATTEMPTS, nowMs],
  );
  return results[0] ? toJob(results[0]) : null;
}

export async function heartbeatAssembleJob(
  jobId: string,
  workerId: string,
  leaseMs = DEFAULT_LEASE_MS,
  progressText?: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const leaseUntil = nowMs + leaseMs;
  const changes = progressText !== undefined
    ? await getDb().execute(
        `UPDATE assemble_jobs
         SET lease_expires_at_ms = ?, heartbeat_at_ms = ?, progress_text = ?
         WHERE id = ? AND state = 'running' AND lease_owner = ?`,
        [leaseUntil, nowMs, progressText.slice(0, 200), jobId, workerId],
      )
    : await getDb().execute(
        `UPDATE assemble_jobs
         SET lease_expires_at_ms = ?, heartbeat_at_ms = ?
         WHERE id = ? AND state = 'running' AND lease_owner = ?`,
        [leaseUntil, nowMs, jobId, workerId],
      );
  return changes > 0;
}

export async function completeAssembleJob(
  jobId: string,
  workerId: string,
  resultPrefix: string,
  files: AssembleResultFile[],
): Promise<boolean> {
  const now = Date.now();
  const changes = await getDb().execute(
    `UPDATE assemble_jobs
     SET state = 'succeeded',
         lease_expires_at_ms = NULL,
         heartbeat_at_ms = ?,
         progress_text = '완료',
         result_prefix = ?,
         files_json = ?,
         error = NULL,
         finished_at_ms = ?
     WHERE id = ? AND state = 'running' AND lease_owner = ?`,
    [now, resultPrefix, JSON.stringify(files), now, jobId, workerId],
  );
  return changes > 0;
}

export async function failAssembleJob(
  jobId: string,
  workerId: string,
  errorMessage: string,
): Promise<boolean> {
  const job = await getAssembleJobById(jobId);
  if (!job || job.state !== 'running' || job.leaseOwner !== workerId) return false;

  const cleanError = errorMessage.slice(0, 1000);
  const now = Date.now();
  if (job.attempt < MAX_JOB_ATTEMPTS) {
    const changes = await getDb().execute(
      `UPDATE assemble_jobs
       SET state = 'queued',
           lease_owner = NULL,
           lease_expires_at_ms = NULL,
           heartbeat_at_ms = ?,
           progress_text = ?,
           error = ?
       WHERE id = ? AND state = 'running' AND lease_owner = ?`,
      [now, `재시도 대기 (${job.attempt}/${MAX_JOB_ATTEMPTS})`, cleanError, jobId, workerId],
    );
    return changes > 0;
  }

  const changes = await getDb().execute(
    `UPDATE assemble_jobs
     SET state = 'failed',
         lease_expires_at_ms = NULL,
         heartbeat_at_ms = ?,
         progress_text = '실패',
         error = ?,
         finished_at_ms = ?
     WHERE id = ? AND state = 'running' AND lease_owner = ?`,
    [now, cleanError, now, jobId, workerId],
  );
  return changes > 0;
}

/** 워커 SIGTERM 정상 종료 시 시도 횟수를 소모하지 않고 작업을 재대기 상태로 되돌린다 */
export async function requeueAssembleJobOnShutdown(jobId: string, workerId: string): Promise<boolean> {
  const now = Date.now();
  const changes = await getDb().execute(
    `UPDATE assemble_jobs
     SET state = 'queued',
         attempt = CASE WHEN attempt > 0 THEN attempt - 1 ELSE 0 END,
         lease_owner = NULL,
         lease_expires_at_ms = NULL,
         heartbeat_at_ms = ?,
         progress_text = '워커 재시작으로 재대기 중'
     WHERE id = ? AND state = 'running' AND lease_owner = ?`,
    [now, jobId, workerId],
  );
  return changes > 0;
}

/** 현재 lease가 유효하게 살아 있는 running 작업 id 목록(워커 시작 시 임시 폴더 정리용) */
export async function listActiveAssembleJobIds(nowMs = Date.now()): Promise<string[]> {
  await expireExhaustedAssembleJobs(nowMs);
  const { results } = await getDb().query<{ id: string }>(
    `SELECT id FROM assemble_jobs
     WHERE state = 'running' AND lease_expires_at_ms IS NOT NULL AND lease_expires_at_ms >= ?`,
    [nowMs],
  );
  return results.map((r) => r.id);
}
