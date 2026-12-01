// 저장소에서 회차의 조각을 지운다(R2 무료 구간 10GB를 넘지 않게). 지우는 명령이라 --yes 없이는 목록만 보여 준다.
import type { Storage } from '@/server/storage';
import { episodeIndexKey, episodePrefix, isResultKey, isSafeId } from '@/shared/keys';

export interface CleanPlan {
  keys: string[];
  totalBytes: number;
}

/** 회차 아래 지울 객체 목록. keepEpisodeRecord가 true면(기본) episode.json·participants·index는 남기고 takes/ 아래만 */
export async function planClean(storage: Storage, episodeId: string, keepEpisodeRecord = true): Promise<CleanPlan> {
  // 이상한 id가 접두어를 넓혀 다른 회차까지 고르지 않게 막는다
  if (!isSafeId(episodeId)) throw new Error(`회차 id가 올바르지 않습니다: ${episodeId}`);
  const prefix = episodePrefix(episodeId);
  // keys.ts에 회차 전체 takes 접두어 함수가 없어 여기서 붙인다(takePrefix와 같은 규칙)
  const takesRoot = `${prefix}takes/`;

  let objects = await storage.list(prefix);
  if (keepEpisodeRecord) {
    objects = objects.filter((o) => o.key.startsWith(takesRoot));
  } else {
    const indexKey = episodeIndexKey(episodeId);
    // index 항목은 회차 기록이 다 지워진 뒤 마지막에 지운다
    objects = [...objects, ...(await storage.list(indexKey)).filter((o) => o.key === indexKey)];
  }
  // 합치기 완성본(results/ 네임스페이스)은 어떤 경우에도 clean 대상에 포함되지 않도록 이중 방어한다
  objects = objects.filter((o) => !isResultKey(o.key));

  return {
    keys: objects.map((o) => o.key),
    totalBytes: objects.reduce((sum, o) => sum + o.size, 0),
  };
}

/** plan의 객체를 지운다. 지운 개수를 돌려준다 */
export async function runClean(storage: Storage, plan: CleanPlan): Promise<number> {
  const safeKeys = plan.keys.filter((key) => !isResultKey(key));
  if (safeKeys.length === 0) return 0;
  await storage.deleteMany(safeKeys);
  return safeKeys.length;
}
