// POST /api/episodes/[id]/take — 녹화 시작·정지. 진행자 토큰만 된다. episode.json이 녹화 상태의 원본이다.
import { startTake, stopTake } from '@/server/episodes';
import { HttpError, handle, json, readJson, requireHost } from '@/server/http';
import { getStorage } from '@/server/storage';
import type { TakeRequest, TakeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/** action 'start' → startTake, 'stop' → stopTake(멈출 take가 없으면 409). 회차가 없으면 404, action이 다르면 400 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  void [startTake, stopTake, HttpError, handle, json<TakeResponse>, readJson<TakeRequest>, requireHost, getStorage, request, context];
  throw new Error('미구현');
}
