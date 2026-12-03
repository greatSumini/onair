// 녹화 정지 → 업로드가 끝나면(또는 10분이 지나면 있는 트랙만으로) 합치기 작업을 자동으로 넣는다. 정지 라우트가 줄을 넣고 워커가 주기적으로 처리한다.
import { trackServerEvent } from './analytics';
import { getDb } from './db';
import { findIncompleteTracks, getEpisode, listParticipants, listTrackStatus } from './episodes';
import { JobConflictError, enqueueAssembleJob, getLatestAssembleJob } from './jobs';
import type { Storage } from './storage';

/** 업로드가 덜 끝나도 이 시간이 지나면 있는 트랙만으로 합친다(카메라를 끈 참가자 등) */
export const AUTO_ASSEMBLE_WAIT_MS = 10 * 60_000;
/** 올라온 트랙이 하나도 없으면 업로드 허용 시간(24시간)까지 기다리다 포기한다 */
export const AUTO_ASSEMBLE_GIVE_UP_MS = 24 * 3600_000;

interface PendingRow {
  episode_id: string;
  take_id: string;
  owner_id: string;
  stopped_at_ms: number;
}

export type AutoAssembleOutcome = 'enqueued' | 'waiting' | 'busy' | 'dropped';

export async function scheduleAutoAssemble(input: {
  episodeId: string;
  takeId: string;
  ownerId: string;
  stoppedAtMs: number;
  nowMs?: number;
}): Promise<void> {
  await getDb().execute(
    `INSERT OR IGNORE INTO auto_assemble_pending (episode_id, take_id, owner_id, stopped_at_ms, created_at_ms)
     VALUES (?, ?, ?, ?, ?)`,
    [input.episodeId, input.takeId, input.ownerId, input.stoppedAtMs, input.nowMs ?? Date.now()],
  );
}

/** 결과 화면 안내용: 자동 합치기를 기다리는 중이면 '있는 트랙만으로 합치는' 시각 */
export async function getAutoAssembleDeadline(episodeId: string, takeId: string): Promise<number | null> {
  const { results } = await getDb().query<{ stopped_at_ms: number }>(
    'SELECT stopped_at_ms FROM auto_assemble_pending WHERE episode_id = ? AND take_id = ? LIMIT 1',
    [episodeId, takeId],
  );
  return results[0] ? Number(results[0].stopped_at_ms) + AUTO_ASSEMBLE_WAIT_MS : null;
}

async function dropPending(row: PendingRow): Promise<void> {
  await getDb().execute('DELETE FROM auto_assemble_pending WHERE episode_id = ? AND take_id = ?', [
    row.episode_id,
    row.take_id,
  ]);
}

async function processOne(storage: Storage, row: PendingRow, nowMs: number): Promise<AutoAssembleOutcome> {
  const stoppedAtMs = Number(row.stopped_at_ms);
  // 사람이 먼저 눌렀거나 API로 이미 요청했으면 손대지 않는다
  if (await getLatestAssembleJob(row.episode_id, row.take_id, nowMs)) {
    await dropPending(row);
    return 'dropped';
  }
  const episode = await getEpisode(storage, row.episode_id);
  const take = episode?.takes.find((t) => t.id === row.take_id);
  if (!take || take.stoppedAtMs === null) {
    await dropPending(row);
    return 'dropped';
  }

  const [participants, tracks] = await Promise.all([
    listParticipants(storage, row.episode_id),
    listTrackStatus(storage, row.episode_id, row.take_id),
  ]);
  const elapsed = nowMs - stoppedAtMs;
  if (tracks.length === 0) {
    if (elapsed >= AUTO_ASSEMBLE_GIVE_UP_MS) {
      await dropPending(row);
      return 'dropped';
    }
    return 'waiting';
  }
  const complete = findIncompleteTracks(take, participants, tracks).length === 0;
  if (!complete && elapsed < AUTO_ASSEMBLE_WAIT_MS) return 'waiting';

  try {
    await enqueueAssembleJob({ episodeId: row.episode_id, takeId: row.take_id, ownerId: row.owner_id, nowMs });
  } catch (error) {
    // 같은 계정의 다른 합치기가 진행 중이면 다음 주기에 다시 시도한다
    if (error instanceof JobConflictError) return 'busy';
    throw error;
  }
  await dropPending(row);
  trackServerEvent(row.owner_id, 'assemble_requested', {
    episode_id: row.episode_id,
    take_id: row.take_id,
    trigger: 'auto',
    complete_uploads: complete,
  });
  return 'enqueued';
}

/** 대기 중인 자동 합치기를 모두 점검한다. 줄 하나의 오류가 나머지를 막지 않게 따로 처리한다 */
export async function processAutoAssemblePending(
  storage: Storage,
  nowMs = Date.now(),
): Promise<Array<{ episodeId: string; takeId: string; outcome: AutoAssembleOutcome | 'error'; error?: string }>> {
  const { results } = await getDb().query<PendingRow>(
    'SELECT episode_id, take_id, owner_id, stopped_at_ms FROM auto_assemble_pending ORDER BY created_at_ms LIMIT 50',
  );
  const out = [];
  for (const row of results) {
    try {
      out.push({ episodeId: row.episode_id, takeId: row.take_id, outcome: await processOne(storage, row, nowMs) });
    } catch (error) {
      out.push({
        episodeId: row.episode_id,
        takeId: row.take_id,
        outcome: 'error' as const,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return out;
}
