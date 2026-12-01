// 저장소에서 take 하나의 조각을 이 맥의 캐시 폴더로 받는다. 다시 돌리면 빠진 조각만 받는다.
import type { Storage } from '@/server/storage';
import { getEpisode, listParticipants, listTrackStatus } from '@/server/episodes';
import { itemKey, trackPrefix } from '@/shared/keys';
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
  onProgress?: (done: number, total: number) => void;
}

/**
 * - 회차·take가 없으면 throw(사람이 읽을 메시지).
 * - listTrackStatus로 트랙을 얻고, 조각 목록은 storage.list(trackPrefix(…))로 얻는다.
 * - 캐시에 같은 크기의 파일이 이미 있으면 건너뛴다. 받을 때는 `.part`로 받고 끝나면 이름을 바꾼다. 동시 8개.
 * - meta가 없는 트랙은 tracks에 넣지 않고 warnings에 적는다. 참가자 기록이 없으면 displayName을 participantId로 한 임시 정보를 쓴다.
 */
export async function pullTake(storage: Storage, episodeId: string, options: PullOptions): Promise<PulledTake> {
  void [storage, episodeId, options, getEpisode, listParticipants, listTrackStatus, itemKey, trackPrefix];
  throw new Error('미구현');
}
