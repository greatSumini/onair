// POST /api/episodes/[id]/take — 녹화 시작·정지. 진행자 토큰만 된다. episode.json이 녹화 상태의 원본이다.
import { getEpisode, startTake, stopTake } from '@/server/episodes';
import { HttpError, handle, json, readJson, requireHost } from '@/server/http';
import { getStorage } from '@/server/storage';
import { isSafeId } from '@/shared/keys';
import type { TakeRequest, TakeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/** action 'start' → startTake, 'stop' → stopTake(멈출 take가 없으면 409). 회차가 없으면 404, action이 다르면 400 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    const body = await readJson<TakeRequest>(request);
    requireHost(body?.token, id);
    if (body.action !== 'start' && body.action !== 'stop') throw new HttpError(400, 'action은 start 또는 stop이어야 합니다');

    const storage = getStorage();
    const result = body.action === 'start' ? await startTake(storage, id) : await stopTake(storage, id);
    if (!result) {
      // startTake는 회차가 없을 때만 null. stopTake는 회차가 없거나 take가 하나도 없을 때 null
      if (body.action === 'start' || !(await getEpisode(storage, id))) throw new HttpError(404, '회차가 없습니다');
      throw new HttpError(409, '멈출 녹화가 없습니다');
    }
    return json<TakeResponse>(result);
  });
}
