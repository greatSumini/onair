// 조각을 저장소로 올리는 큐. 조각을 먼저 ChunkStore에 쓰고, 서명된 주소를 받아 PUT 하고, 성공하면 지운다. 실패하면 계속 다시 시도한다.
import type { TrackId, TrackKind, UploadItem, UploadSnapshot } from '@/shared/types';
import { api } from './api';
import type { ChunkStore } from './chunk-store';

export interface UploaderOptions {
  episodeId: string;
  token: string;
  participantId: string;
  store: ChunkStore;
  /** 상태가 바뀔 때마다(조각 추가·업로드 성공·실패). 초당 4번 이하로 묶어서 부른다 */
  onChange?: (snapshot: UploadSnapshot) => void;
}

export interface Uploader {
  /**
   * 항목을 ChunkStore에 쓴 뒤 큐에 넣는다. store 쓰기가 끝나면 resolve(업로드 완료를 기다리지 않는다).
   * item이 'meta'면 blob은 TrackMeta JSON이고, 같은 트랙의 meta를 다시 넣으면 나중 것이 이긴다.
   */
  enqueue(takeId: string, trackId: TrackId, kind: TrackKind, item: UploadItem, blob: Blob): Promise<void>;
  /** 이 트랙의 녹화기가 끝났다(더 올 조각 없음). 남은 조각·meta가 다 올라가면 그 트랙의 done이 true가 된다 */
  markTrackEnded(takeId: string, trackId: TrackId): void;
  /** ChunkStore에 남아 있던 이전 방문의 항목을 큐에 넣는다. 넣은 개수를 돌려준다. 그 트랙들은 ended로 본다 */
  resumePending(): Promise<number>;
  snapshot(): UploadSnapshot;
  /** 큐가 비고 진행 중인 업로드가 없을 때 resolve */
  whenIdle(): Promise<void>;
  dispose(): void;
}

/**
 * 동작 규칙:
 * - 동시 업로드 3개. 한 트랙 안에서는 번호 순서를 지키지 않아도 된다(저장 경로에 번호가 있다).
 * - 주소 발급은 api.uploadUrls로 트랙별로 묶어 한 번에 최대 20개. 발급받은 주소는 50분 동안 재사용한다.
 * - PUT은 fetch(url, {method:'PUT', body: blob}). 2xx만 성공. 실패하면 1s→2s→4s… 최대 15s 간격으로 무한 재시도하고,
 *   403이면 주소를 버리고 새로 받는다. 네트워크 오류면 snapshot.online=false, 한 번이라도 성공하면 true.
 * - 성공하면 store.remove 하고 진행률을 올린다. TrackProgress의 totalChunks·totalBytes는 enqueue 된 조각 기준(meta 제외).
 * - window 'online' 이벤트가 오면 대기 중인 재시도를 바로 깨운다.
 * - oldestPendingAgeMs는 큐에 가장 오래 있은 조각의 대기 시간(meta 제외).
 */
export function createUploader(options: UploaderOptions): Uploader {
  void options;
  void api;
  throw new Error('미구현');
}
