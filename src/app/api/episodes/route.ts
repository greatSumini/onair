// POST /api/episodes — 승인된 진행자의 회차 생성(월간 한도 적용), GET /api/episodes — 내 회차 목록과 한도 조회.
import { assertSameOrigin, handle, json, readJson, requireApprovedUser } from '@/server/http';
import { createEpisodeForUser, listEpisodesForUser } from '@/server/service';
import type { EpisodeWithLinks, ListEpisodesResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/** 승인된 진행자 세션으로 회차를 만든다. 월간 한도 초과 시 429, 이름이 1~80자가 아니면 400 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    return json<EpisodeWithLinks>(await createEpisodeForUser(user, await readJson<unknown>(request)));
  });
}

/** 로그인된 진행자가 소유한 회차 목록과 이번 달 사용 한도를 돌려준다 */
export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApprovedUser(request);
    return json<ListEpisodesResponse>(await listEpisodesForUser(user));
  });
}
