// GET/POST /api/v1/episodes — 내 회차 목록·한도 조회, 회차 생성(진행자·게스트 링크 반환). API 키 인증.
import { handle, json, readJson, requireApiUser } from '@/server/http';
import { createEpisodeForUser, listEpisodesForUser } from '@/server/service';
import type { EpisodeWithLinks, ListEpisodesResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<ListEpisodesResponse>(await listEpisodesForUser(user));
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<EpisodeWithLinks>(await createEpisodeForUser(user, await readJson<unknown>(request)), 201);
  });
}
