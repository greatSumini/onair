// 저장소에서 회차의 조각을 지운다(R2 무료 구간 10GB를 넘지 않게). 지우는 명령이라 --yes 없이는 목록만 보여 준다.
import type { Storage } from '@/server/storage';
import { episodeIndexKey, episodePrefix } from '@/shared/keys';

export interface CleanPlan {
  keys: string[];
  totalBytes: number;
}

/** 회차 아래 지울 객체 목록. keepEpisodeRecord가 true면(기본) episode.json·participants·index는 남기고 takes/ 아래만 */
export async function planClean(storage: Storage, episodeId: string, keepEpisodeRecord = true): Promise<CleanPlan> {
  void [storage, episodeId, keepEpisodeRecord, episodeIndexKey, episodePrefix];
  throw new Error('미구현');
}

/** plan의 객체를 지운다. 지운 개수를 돌려준다 */
export async function runClean(storage: Storage, plan: CleanPlan): Promise<number> {
  void [storage, plan];
  throw new Error('미구현');
}
