// OKR 데일리 수치 수집 — D1(유저·회차·합치기·설문)과 R2(참여자·트랙)를 읽어 대시보드 데이터로 묶는다.
// 읽기만 한다. 운영 데이터에 쓰지 않는다.
import { getDb } from '@/server/db';
import { getEpisode, listParticipants, listTrackStatus } from '@/server/episodes';
import { getStorage } from '@/server/storage';
import type { ParticipantInfo } from '@/shared/types';

const DAY = 86_400_000;

export interface RawData {
  nowMs: number;
  users: { id: string; createdAtMs: number; status: string; isAdmin: boolean }[];
  episodes: {
    id: string;
    ownerId: string;
    createdAtMs: number;
    participants: ParticipantInfo[];
    /** take별로 실제 트랙을 올린 참가자 id */
    takes: { id: string; startAtMs: number; stoppedAtMs: number | null; recorders: string[]; durationMs: number }[];
  }[];
  jobs: { episodeId: string; takeId: string; ownerId: string; state: string; createdAtMs: number }[];
  surveys: { userId: string; kind: string; answers: Record<string, unknown> | null; skipped: boolean; createdAtMs: number }[];
  /** 게스트로 먼저 참여했다가 가입한 기록(user_guest_origins) */
  guestOrigins: { userId: string; episodeId: string; participantId: string; joinedAtMs: number }[];
}

export async function collect(): Promise<RawData> {
  const db = getDb();
  const storage = getStorage();
  const [users, access, jobs, surveys] = await Promise.all([
    db.query<{ id: string; created_at_ms: number; status: string; is_admin: number }>('SELECT id, created_at_ms, status, is_admin FROM users'),
    db.query<{ episode_id: string; owner_id: string; created_at_ms: number }>('SELECT episode_id, owner_id, created_at_ms FROM episode_access'),
    db.query<{ episode_id: string; take_id: string; owner_id: string; state: string; created_at_ms: number }>(
      'SELECT episode_id, take_id, owner_id, state, created_at_ms FROM assemble_jobs',
    ),
    db.query<{ user_id: string; kind: string; answers_json: string | null; skipped: number; created_at_ms: number }>(
      'SELECT user_id, kind, answers_json, skipped, created_at_ms FROM user_surveys',
    ),
  ]);

  // 0006 마이그레이션 전이면 테이블이 없다 — 빈 목록으로 본다
  const origins = await db
    .query<{ user_id: string; episode_id: string; participant_id: string; joined_at_ms: number }>(
      'SELECT user_id, episode_id, participant_id, joined_at_ms FROM user_guest_origins',
    )
    .then((r) => r.results)
    .catch(() => []);

  const episodes = await Promise.all(
    access.results.map(async (a) => {
      const [episode, participants, tracks] = await Promise.all([
        getEpisode(storage, a.episode_id),
        listParticipants(storage, a.episode_id),
        listTrackStatus(storage, a.episode_id),
      ]);
      const takes = (episode?.takes ?? []).map((t) => {
        const own = tracks.filter((tr) => tr.takeId === t.id && tr.uploadedChunks > 0);
        return {
          id: t.id,
          startAtMs: t.startAtMs,
          stoppedAtMs: t.stoppedAtMs,
          recorders: [...new Set(own.map((tr) => tr.participantId))],
          durationMs: t.stoppedAtMs ? Math.max(0, t.stoppedAtMs - t.startAtMs) : 0,
        };
      });
      return { id: a.episode_id, ownerId: a.owner_id, createdAtMs: a.created_at_ms, participants, takes };
    }),
  );

  return {
    nowMs: Date.now(),
    users: users.results.map((u) => ({ id: u.id, createdAtMs: u.created_at_ms, status: u.status, isAdmin: !!u.is_admin })),
    episodes,
    jobs: jobs.results.map((j) => ({ episodeId: j.episode_id, takeId: j.take_id, ownerId: j.owner_id, state: j.state, createdAtMs: j.created_at_ms })),
    surveys: surveys.results.map((s) => ({
      userId: s.user_id,
      kind: s.kind,
      answers: s.answers_json ? (JSON.parse(s.answers_json) as Record<string, unknown>) : null,
      skipped: !!s.skipped,
      createdAtMs: s.created_at_ms,
    })),
    guestOrigins: origins.map((o) => ({ userId: o.user_id, episodeId: o.episode_id, participantId: o.participant_id, joinedAtMs: o.joined_at_ms })),
  };
}

export { DAY };
