// 아직 올리지 못한 조각을 탭 안 저장소(OPFS)에 두는 곳. 탭이 죽어도 같은 링크로 다시 들어오면 이어 올릴 수 있게 한다.
import type { TrackId, UploadItem } from '@/shared/types';

export interface ChunkRef {
  episodeId: string;
  takeId: string;
  participantId: string;
  trackId: TrackId;
  item: UploadItem;
}

export interface PendingChunk {
  ref: ChunkRef;
  size: number;
  /** 파일의 lastModified (epoch ms, 로컬 시계) */
  savedAtMs: number;
}

export interface ChunkStore {
  /** 같은 ref가 있으면 덮어쓴다 (meta는 시작·종료 때 두 번 쓴다) */
  put(ref: ChunkRef, blob: Blob): Promise<void>;
  /** 없으면 null */
  get(ref: ChunkRef): Promise<Blob | null>;
  /** 없어도 오류 없이 지나간다 */
  remove(ref: ChunkRef): Promise<void>;
  /** 이 회차에서 아직 남아 있는(=안 올라간) 항목 전부. take·트랙·번호 순, meta는 그 트랙의 마지막 */
  listPending(episodeId: string): Promise<PendingChunk[]>;
}

/**
 * OPFS(navigator.storage.getDirectory()) 구현. 폴더 구조: podcast-room/{episodeId}/{takeId}/{participantId}/{trackId}/{000001.bin|meta.json}
 * (파일 이름은 @/shared/keys의 chunkName·META_NAME을 쓴다). 쓰기는 createWritable()로 한다.
 * OPFS를 못 쓰는 환경(권한·용량 오류)에서는 메모리 Map으로 대신하되 console.warn을 한 번 남긴다 — 녹화 자체는 계속돼야 한다.
 * 빈 폴더는 remove 때 정리한다(실패해도 무시).
 */
export function openChunkStore(): Promise<ChunkStore> {
  throw new Error('미구현');
}
