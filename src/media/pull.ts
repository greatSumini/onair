// 저장소에서 take 하나의 조각을 이 맥의 캐시 폴더로 받는다. 다시 돌리면 빠진 조각만 받는다.
import { rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Storage } from '@/server/storage';
import { getEpisode, listParticipants, listTrackStatus } from '@/server/episodes';
import { chunkName, itemKey, trackPrefix } from '@/shared/keys';
import type { Episode, ParticipantInfo, Take, TrackMeta } from '@/shared/types';

export interface PulledTrack {
  meta: TrackMeta;
  participant: ParticipantInfo;
  /** 받은 조각 파일 경로. 번호 순. 0번부터 이어지는 구간만 담는다(중간이 빠지면 그 앞까지) */
  chunkFiles: string[];
  /** 0 ~ (기대 조각 수 − 1) 중 저장소에 없는 번호. 기대 조각 수 = meta.chunkCount ?? 올라온 가장 큰 번호 + 1 */
  missing: number[];
  /** meta.chunkCount가 있고 빠진 조각이 없다 */
  complete: boolean;
}

export interface PulledTake {
  episode: Episode;
  take: Take;
  participants: ParticipantInfo[];
  tracks: PulledTrack[];
  /** meta가 없어 쓸 수 없는 트랙 등, 사람이 알아야 할 것 */
  warnings: string[];
}

export interface PullOptions {
  /** 없으면 마지막 take */
  takeId?: string;
  /** 조각을 둘 폴더. 그 아래 {episodeId}/{takeId}/{participantId}/{trackId}/000000.bin */
  cacheDir: string;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  throw signal.reason instanceof Error ? signal.reason : new Error(`조각 다운로드가 중단되었습니다 (${String(signal.reason ?? 'aborted')})`);
}

const CONCURRENCY = 8;
const CHUNK_FILE = /(\d{6})\.bin$/;

interface Job {
  key: string;
  file: string;
  size: number;
}

/**
 * - 회차·take가 없으면 throw(사람이 읽을 메시지).
 * - listTrackStatus로 트랙을 얻고, 조각 목록은 storage.list(trackPrefix(…))로 얻는다.
 * - 캐시에 같은 크기의 파일이 이미 있으면 건너뛴다. 받을 때는 `.part`로 받고 끝나면 이름을 바꾼다. 동시 8개.
 * - meta가 없는 트랙은 tracks에 넣지 않고 warnings에 적는다. 참가자 기록이 없으면 displayName을 participantId로 한 임시 정보를 쓴다.
 */
export async function pullTake(storage: Storage, episodeId: string, options: PullOptions): Promise<PulledTake> {
  const { signal } = options;
  throwIfAborted(signal);
  const episode = await getEpisode(storage, episodeId);
  if (!episode) throw new Error(`회차를 찾을 수 없습니다: ${episodeId}`);
  if (episode.takes.length === 0) throw new Error(`「${episode.name}」 회차에는 아직 녹화(take)가 없습니다.`);
  const take = options.takeId ? episode.takes.find((t) => t.id === options.takeId) : episode.takes.at(-1);
  if (!take) {
    const ids = episode.takes.map((t) => t.id).join(', ');
    throw new Error(`「${episode.name}」 회차에 ${options.takeId} 녹화가 없습니다. 있는 녹화: ${ids}`);
  }

  const participants = await listParticipants(storage, episodeId);
  const byId = new Map(participants.map((p) => [p.id, p]));
  const statuses = await listTrackStatus(storage, episodeId, take.id);
  const warnings: string[] = [];
  const tracks: PulledTrack[] = [];
  const jobs: Job[] = [];

  for (const status of statuses) {
    throwIfAborted(signal);
    const { meta } = status;
    const who = byId.get(status.participantId)?.displayName ?? status.participantId;
    if (!meta) {
      warnings.push(
        `${who}의 ${status.trackId} 트랙은 설명 파일(meta.json)이 없어 쓰지 않았습니다 (조각 ${status.uploadedChunks}개).`,
      );
      continue;
    }

    let participant = byId.get(meta.participantId);
    if (!participant) {
      participant = {
        id: meta.participantId,
        displayName: meta.participantId,
        role: 'guest',
        joinedAtMs: meta.startedAtMs,
      };
      byId.set(participant.id, participant);
      participants.push(participant);
      warnings.push(`참가자 기록이 없는 사람(${meta.participantId})의 트랙이 있어 id를 이름 대신 썼습니다.`);
    }

    const sizes = new Map<number, number>();
    for (const object of await storage.list(trackPrefix(episodeId, take.id, meta.participantId, meta.trackId))) {
      const m = CHUNK_FILE.exec(object.key);
      if (m) sizes.set(Number(m[1]), object.size);
    }
    const maxSeq = sizes.size > 0 ? Math.max(...sizes.keys()) : -1;
    const expected = meta.chunkCount ?? maxSeq + 1;
    const missing: number[] = [];
    for (let seq = 0; seq < expected; seq += 1) if (!sizes.has(seq)) missing.push(seq);

    const chunkFiles: string[] = [];
    const folder = join(options.cacheDir, episodeId, take.id, meta.participantId, meta.trackId);
    for (let seq = 0; sizes.has(seq); seq += 1) {
      const file = join(folder, chunkName(seq));
      chunkFiles.push(file);
      jobs.push({ key: itemKey(episodeId, take.id, meta.participantId, meta.trackId, seq), file, size: sizes.get(seq)! });
    }

    tracks.push({ meta, participant, chunkFiles, missing, complete: meta.chunkCount !== null && missing.length === 0 });
  }

  participants.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
  tracks.sort(
    (a, b) =>
      a.participant.joinedAtMs - b.participant.joinedAtMs ||
      a.participant.id.localeCompare(b.participant.id) ||
      a.meta.startedAtMs - b.meta.startedAtMs ||
      a.meta.trackId.localeCompare(b.meta.trackId),
  );

  let done = 0;
  options.onProgress?.(done, jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      throwIfAborted(signal);
      const job = jobs[next++];
      const cached = await stat(job.file).catch(() => null);
      if (!cached || cached.size !== job.size) {
        const part = `${job.file}.part`;
        try {
          await storage.downloadTo(job.key, part, { signal });
          throwIfAborted(signal);
          await rename(part, job.file);
        } catch (error) {
          await rm(part, { force: true });
          if (signal?.aborted) throwIfAborted(signal);
          throw new Error(`조각을 받지 못했습니다 (${job.key}): ${(error as Error).message}`);
        }
      }
      done += 1;
      options.onProgress?.(done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker));

  return { episode, take, participants, tracks, warnings };
}
