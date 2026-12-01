// POST /api/episodes — 회차 만들기, GET /api/episodes — 지난 회차 목록. 둘 다 관리 키(x-admin-key)가 있어야 한다.
import { createEpisode, listEpisodes } from '@/server/episodes';
import { HttpError, handle, json, readJson, requireAdmin } from '@/server/http';
import { getStorage } from '@/server/storage';
import { episodePath } from '@/server/token';
import type { CreateEpisodeRequest, Episode, EpisodeWithLinks, ListEpisodesResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

const withLinks = (episode: Episode): EpisodeWithLinks => ({
  episode,
  hostPath: episodePath(episode.id, 'host'),
  guestPath: episodePath(episode.id, 'guest'),
});

/** name이 비었거나 80자를 넘으면 400. 만든 회차와 진행자·게스트 경로(episodePath)를 돌려준다 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    requireAdmin(request);
    const body = await readJson<CreateEpisodeRequest>(request);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 80) throw new HttpError(400, '회차 이름은 1~80자로 적어 주세요');
    const episode = await createEpisode(getStorage(), name);
    return json<EpisodeWithLinks>(withLinks(episode));
  });
}

/** 최근 것부터 전부. 회차마다 진행자·게스트 경로를 붙인다 */
export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    requireAdmin(request);
    const episodes = await listEpisodes(getStorage());
    return json<ListEpisodesResponse>({ episodes: episodes.map(withLinks) });
  });
}
