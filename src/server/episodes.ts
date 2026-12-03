// 회차·take·참가자 메타는 저장소(R2/로컬) JSON, 유저·소유권·작업 큐·웹훅은 D1/SQLite로 분리해 관리한다. API 라우트와 워커·CLI가 함께 쓴다.
import { randomBytes } from 'node:crypto';
import { formatEpisodeIdDate } from '@/shared/date';
import {
  episodeIndexKey,
  episodeIndexPrefix,
  episodeKey,
  episodePrefix,
  parseTrackKey,
  participantKey,
  participantsPrefix,
  takeIdOf,
} from '@/shared/keys';
import { TAKE_START_LEAD_MS } from '@/shared/signals';
import type {
  Episode,
  IncompleteTrackSummary,
  ParticipantInfo,
  Role,
  Take,
  TrackKind,
  TrackMeta,
  TrackStatus,
} from '@/shared/types';
import type { Storage } from './storage';

function newEpisodeId(now: Date): string {
  const yymmdd = formatEpisodeIdDate(now);
  return `${yymmdd}-${randomBytes(3).toString('hex').slice(0, 4)}`;
}

export async function createEpisode(storage: Storage, name: string): Promise<Episode> {
  const now = new Date();
  const episode: Episode = { id: newEpisodeId(now), name: name.trim(), createdAtMs: now.getTime(), takes: [] };
  await storage.putJson(episodeKey(episode.id), episode);
  await storage.putJson(episodeIndexKey(episode.id), { id: episode.id });
  return episode;
}

/** 회차 생성 중 DB 저장 실패 시 저장소의 고아 회차 메타·인덱스를 보상 삭제한다 */
export async function deleteEpisodeMeta(storage: Storage, episodeId: string): Promise<void> {
  await storage.deleteMany([episodeKey(episodeId), episodeIndexKey(episodeId)]);
}

export function getEpisode(storage: Storage, episodeId: string): Promise<Episode | null> {
  return storage.getJson<Episode>(episodeKey(episodeId));
}

/** 최근 것부터 */
export async function listEpisodes(storage: Storage): Promise<Episode[]> {
  const index = await storage.list(episodeIndexPrefix);
  const ids = index.map((o) => o.key.slice(episodeIndexPrefix.length).replace(/\.json$/, ''));
  const episodes = await Promise.all(ids.map((id) => getEpisode(storage, id)));
  return episodes.filter((e): e is Episode => e !== null).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

/** 진행 중인 take가 있으면 그것을 그대로 돌려준다(두 번 눌러도 take가 둘 생기지 않게). changed는 이번 호출로 새 take가 생겼는지 */
export async function startTake(
  storage: Storage,
  episodeId: string,
): Promise<{ episode: Episode; take: Take; changed: boolean } | null> {
  const episode = await getEpisode(storage, episodeId);
  if (!episode) return null;
  const open = episode.takes.find((t) => t.stoppedAtMs === null);
  if (open) return { episode, take: open, changed: false };
  const take: Take = {
    id: takeIdOf(episode.takes.length + 1),
    startAtMs: Date.now() + TAKE_START_LEAD_MS,
    stoppedAtMs: null,
  };
  episode.takes.push(take);
  await storage.putJson(episodeKey(episodeId), episode);
  return { episode, take, changed: true };
}

/** 이미 멈춰 있으면 마지막 take를 그대로 돌려준다. changed는 이번 호출로 녹화가 멈췄는지 */
export async function stopTake(
  storage: Storage,
  episodeId: string,
): Promise<{ episode: Episode; take: Take; changed: boolean } | null> {
  const episode = await getEpisode(storage, episodeId);
  if (!episode) return null;
  const open = episode.takes.find((t) => t.stoppedAtMs === null);
  if (!open) {
    const last = episode.takes.at(-1);
    return last ? { episode, take: last, changed: false } : null;
  }
  open.stoppedAtMs = Date.now();
  await storage.putJson(episodeKey(episodeId), episode);
  return { episode, take: open, changed: true };
}

/** 같은 id로 다시 들어오면 이름만 갱신한다 */
export async function registerParticipant(
  storage: Storage,
  episodeId: string,
  input: { id: string; displayName: string; role: Role },
): Promise<ParticipantInfo> {
  const key = participantKey(episodeId, input.id);
  const existing = await storage.getJson<ParticipantInfo>(key);
  const info: ParticipantInfo = {
    id: input.id,
    displayName: input.displayName.trim().slice(0, 40) || '이름 없음',
    role: input.role,
    joinedAtMs: existing?.joinedAtMs ?? Date.now(),
  };
  await storage.putJson(key, info);
  return info;
}

export async function listParticipants(storage: Storage, episodeId: string): Promise<ParticipantInfo[]> {
  const objects = await storage.list(participantsPrefix(episodeId));
  const infos = await Promise.all(objects.map((o) => storage.getJson<ParticipantInfo>(o.key)));
  return infos.filter((p): p is ParticipantInfo => p !== null).sort((a, b) => a.joinedAtMs - b.joinedAtMs);
}

/** 회차에 올라온 모든 트랙의 업로드 현황. takeId를 주면 그 take만 */
export async function listTrackStatus(storage: Storage, episodeId: string, takeId?: string): Promise<TrackStatus[]> {
  const objects = await storage.list(`${episodePrefix(episodeId)}takes/${takeId ? `${takeId}/` : ''}`);
  const byTrack = new Map<string, TrackStatus & { metaKey: string | null }>();
  for (const object of objects) {
    const parsed = parseTrackKey(object.key);
    if (!parsed) continue;
    const id = `${parsed.takeId}/${parsed.participantId}/${parsed.trackId}`;
    let status = byTrack.get(id);
    if (!status) {
      status = {
        takeId: parsed.takeId,
        participantId: parsed.participantId,
        trackId: parsed.trackId,
        meta: null,
        uploadedChunks: 0,
        bytes: 0,
        metaKey: null,
      };
      byTrack.set(id, status);
    }
    if (parsed.item === 'meta') status.metaKey = object.key;
    else {
      status.uploadedChunks += 1;
      status.bytes += object.size;
    }
  }
  return Promise.all(
    [...byTrack.values()].map(async ({ metaKey, ...status }) => ({
      ...status,
      meta: metaKey ? await storage.getJson<TrackMeta>(metaKey) : null,
    })),
  );
}

/** take의 업로드 완료 여부를 검사해 미완료 트랙 요약을 돌려준다(합치기 전 가드용) */
export function findIncompleteTracks(
  take: Take,
  participants: ParticipantInfo[],
  tracks: TrackStatus[],
): IncompleteTrackSummary[] {
  const ownTracks = tracks.filter((t) => t.takeId === take.id);
  const nameById = new Map(participants.map((p) => [p.id, p.displayName]));
  const incomplete: IncompleteTrackSummary[] = [];

  for (const track of ownTracks) {
    const kind: TrackKind =
      track.meta?.kind ?? (track.trackId.startsWith('mic') ? 'mic' : track.trackId.startsWith('cam') ? 'cam' : 'screen');
    const displayName = nameById.get(track.participantId) ?? track.participantId;

    if (!track.meta) {
      incomplete.push({
        participantId: track.participantId,
        displayName,
        trackId: track.trackId,
        kind,
        reason: 'meta-missing',
        uploadedChunks: track.uploadedChunks,
        expectedChunks: null,
      });
    } else if (track.meta.endedAtMs === null || track.meta.chunkCount === null) {
      incomplete.push({
        participantId: track.participantId,
        displayName,
        trackId: track.trackId,
        kind,
        reason: 'not-ended',
        uploadedChunks: track.uploadedChunks,
        expectedChunks: track.meta.chunkCount,
      });
    } else if (track.uploadedChunks < track.meta.chunkCount) {
      incomplete.push({
        participantId: track.participantId,
        displayName,
        trackId: track.trackId,
        kind,
        reason: 'chunks-missing',
        uploadedChunks: track.uploadedChunks,
        expectedChunks: track.meta.chunkCount,
      });
    }
  }

  if (take.stoppedAtMs !== null) {
    for (const p of participants) {
      if (p.joinedAtMs > take.stoppedAtMs) continue;
      for (const reqKind of ['mic', 'cam'] as const) {
        const hasTrack = ownTracks.some(
          (t) => t.participantId === p.id && (t.meta?.kind === reqKind || t.trackId.startsWith(`${reqKind}-`)),
        );
        if (!hasTrack) {
          incomplete.push({
            participantId: p.id,
            displayName: p.displayName,
            trackId: `${reqKind}-01`,
            kind: reqKind,
            reason: 'track-missing',
            uploadedChunks: 0,
            expectedChunks: null,
          });
        }
      }
    }
  }

  return incomplete;
}
