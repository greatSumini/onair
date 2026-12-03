// 실시간 전사(STT) 서버 쪽: 브라우저용 AssemblyAI 임시 토큰 발급 + 월 사용 시간 계량(소프트 한도) + 확정 문장 저장·조회.
// 음성은 각자 브라우저가 AssemblyAI로 직접 보낸다. 서버는 키를 숨기고 시간을 세고 글만 받는다.
import { randomBytes } from 'node:crypto';
import {
  STT_SESSION_SEC,
  TRANSCRIPT_LOW_RATIO,
  computeTranscriptUsage,
  decideSttGrant,
  type SttTokenResult,
  type TranscriptQuota,
  type TranscriptSegment,
  type TranscriptSegmentInput,
  type TranscriptUsage,
} from '@/shared/transcript';
import type { ParticipantClaims, User } from '@/shared/types';
import { trackServerEvent } from './analytics';
import { startOfCurrentMonthKstMs } from '@/shared/date';
import { findUserById, getDb, getEpisodeAccess } from './db';
import { loadEnv } from './env';
import { getEpisode, listParticipants } from './episodes';
import { HttpError } from './http';
import { getStorage } from './storage';

export const ASSEMBLYAI_STREAM_URL = 'wss://streaming.assemblyai.com/v3/ws';
/** 브라우저가 붙을 때 쓰는 연결 설정. 모델·언어를 서버 한 곳에서 정한다 */
export const ASSEMBLYAI_STREAM_PARAMS = {
  sample_rate: '16000',
  encoding: 'pcm_s16le',
  speech_model: 'assemblyai-stt-3-7-realtime',
  language_codes: 'ko',
  format_turns: 'true',
} as const;

function toQuota(usage: TranscriptUsage): TranscriptQuota {
  return { ...usage, low: usage.limitSec - usage.usedSec <= usage.limitSec * TRANSCRIPT_LOW_RATIO };
}

/** 이번 달(KST 기준 월초부터) 사용 시간 */
export async function getTranscriptQuota(ownerId: string, nowMs = Date.now()): Promise<TranscriptQuota> {
  const { results } = await getDb().query<{ episode_id: string; started_at_ms: number; granted_sec: number }>(
    'SELECT episode_id, started_at_ms, granted_sec FROM stt_sessions WHERE owner_id = ? AND started_at_ms >= ?',
    [ownerId, startOfCurrentMonthKstMs(new Date(nowMs))],
  );
  const usage = computeTranscriptUsage(
    results.map((r) => ({ episodeId: r.episode_id, startedAtMs: r.started_at_ms, grantedSec: r.granted_sec })),
    loadEnv().transcript.monthlyLimitSec,
  );
  return toQuota(usage);
}

/** 회차 소유자가 전사를 쓸 수 있는지(키·공개 범위). 쓸 수 없으면 null, 쓸 수 있으면 소유자 */
async function transcriptOwner(episodeId: string): Promise<User | null> {
  const env = loadEnv().transcript;
  if (!env.assemblyAiKey) return null;
  const access = await getEpisodeAccess(episodeId);
  if (!access) return null;
  const owner = await findUserById(access.ownerId);
  if (!owner || owner.status === 'rejected') return null;
  if (env.access === 'admins' && !owner.isAdmin) return null;
  return owner;
}

async function requireOpenTake(episodeId: string, takeId: string) {
  const episode = await getEpisode(getStorage(), episodeId);
  const take = episode?.takes.find((t) => t.id === takeId);
  if (!episode || !take) throw new HttpError(404, 'take가 없습니다');
  return { episode, take };
}

async function fetchAssemblyAiToken(apiKey: string): Promise<string> {
  const url = new URL('https://streaming.assemblyai.com/v3/token');
  url.searchParams.set('expires_in_seconds', '60');
  url.searchParams.set('max_session_duration_seconds', String(STT_SESSION_SEC));
  const res = await fetch(url, { headers: { authorization: apiKey }, cache: 'no-store' });
  if (!res.ok) {
    console.error('[stt] AssemblyAI 토큰 발급 실패', res.status, await res.text().catch(() => ''));
    throw new HttpError(502, '전사 서버에 연결하지 못했습니다');
  }
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== 'string') throw new HttpError(502, '전사 서버 응답이 올바르지 않습니다');
  return body.token;
}

/**
 * 녹화 중인 참가자에게 STT 세션(5분) 하나를 내준다. 발급한 만큼을 사용 시간으로 센다.
 * 녹화 중이 아니면 409, 전사를 쓸 수 없는 회차면 ok:false(disabled), 한도를 넘었으면 ok:false(quota_exceeded).
 */
export async function issueSttSession(claims: ParticipantClaims, takeId: string, nowMs = Date.now()): Promise<SttTokenResult> {
  const owner = await transcriptOwner(claims.episodeId);
  if (!owner) return { ok: false, reason: 'disabled', quota: null };
  const { take } = await requireOpenTake(claims.episodeId, takeId);
  if (take.stoppedAtMs !== null) throw new HttpError(409, '녹화 중일 때만 전사합니다');

  const quota = await getTranscriptQuota(owner.id, nowMs);
  const decision = decideSttGrant(quota, claims.episodeId);
  if (!decision.allow) {
    trackServerEvent(owner.id, 'transcript_quota_exceeded', { episode_id: claims.episodeId, used_sec: quota.usedSec });
    return { ok: false, reason: 'quota_exceeded', quota };
  }

  void purgeExpiredTranscripts(nowMs).catch((error) => console.error('[stt] 오래된 대본 정리 실패', error));
  const token = await fetchAssemblyAiToken(loadEnv().transcript.assemblyAiKey as string);
  await getDb().execute(
    `INSERT INTO stt_sessions (id, owner_id, episode_id, take_id, participant_id, started_at_ms, granted_sec, overflow)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [`stt_${randomBytes(8).toString('hex')}`, owner.id, claims.episodeId, takeId, claims.participantId, nowMs, STT_SESSION_SEC, decision.overflow ? 1 : 0],
  );
  const url = new URL(ASSEMBLYAI_STREAM_URL);
  for (const [k, v] of Object.entries(ASSEMBLYAI_STREAM_PARAMS)) url.searchParams.set(k, v);
  return { ok: true, url: url.toString(), token, sessionSec: STT_SESSION_SEC, overflow: decision.overflow, quota };
}

/** 참가자가 확정된 자기 문장을 올린다. 같은 시작 시각 문장은 한 번만 저장한다 */
export async function saveTranscriptSegments(
  claims: ParticipantClaims,
  takeId: string,
  segments: TranscriptSegmentInput[],
  nowMs = Date.now(),
): Promise<number> {
  if (!(await transcriptOwner(claims.episodeId))) throw new HttpError(403, '이 회차는 전사를 쓰지 않습니다');
  const { take } = await requireOpenTake(claims.episodeId, takeId);
  // 녹화가 끝난 뒤에도 늦게 도착한 마지막 문장은 10분까지 받는다
  if (take.stoppedAtMs !== null && nowMs - take.stoppedAtMs > 10 * 60_000) throw new HttpError(409, '녹화가 끝난 지 오래됐습니다');
  const db = getDb();
  let saved = 0;
  for (const s of segments) {
    saved += await db.execute(
      `INSERT OR IGNORE INTO transcript_segments (episode_id, take_id, participant_id, start_ms, end_ms, text, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [claims.episodeId, takeId, claims.participantId, s.startMs, s.endMs, s.text, nowMs],
    );
  }
  return saved;
}

export const TRANSCRIPT_RETENTION_MS = 14 * 24 * 3600_000;
export const STT_SESSION_RETENTION_MS = 90 * 24 * 3600_000;

/** 보관 기간이 지난 대본(14일)·세션 기록(90일)을 지운다. 세션을 내줄 때마다 같이 돈다 */
export async function purgeExpiredTranscripts(nowMs = Date.now()): Promise<void> {
  const db = getDb();
  await db.execute('DELETE FROM transcript_segments WHERE created_at_ms < ?', [nowMs - TRANSCRIPT_RETENTION_MS]);
  await db.execute('DELETE FROM stt_sessions WHERE started_at_ms < ?', [nowMs - STT_SESSION_RETENTION_MS]);
}

/** take의 대본(시간순, 말한 사람 이름 포함) */
export async function listTranscript(episodeId: string, takeId: string): Promise<TranscriptSegment[]> {
  const [{ results }, participants] = await Promise.all([
    getDb().query<{ participant_id: string; start_ms: number; end_ms: number; text: string }>(
      `SELECT participant_id, start_ms, end_ms, text FROM transcript_segments
       WHERE episode_id = ? AND take_id = ? ORDER BY start_ms, participant_id`,
      [episodeId, takeId],
    ),
    listParticipants(getStorage(), episodeId),
  ]);
  const names = new Map(participants.map((p) => [p.id, p.displayName]));
  return results.map((r) => ({
    participantId: r.participant_id,
    speaker: names.get(r.participant_id) ?? '참가자',
    startMs: r.start_ms,
    endMs: r.end_ms,
    text: r.text,
  }));
}

/** 방 안의 참가자가 쓸 수 있는지만 알려 준다(늦게 들어온 사람이 지난 자막을 받을 때) */
export async function isTranscriptEnabled(episodeId: string): Promise<boolean> {
  return (await transcriptOwner(episodeId)) !== null;
}
