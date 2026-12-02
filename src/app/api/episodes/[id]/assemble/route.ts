// POST/GET /api/episodes/[id]/assemble — 회차 소유자의 합치기 작업 등록(멱등) · 상태 및 완성본 Presigned GET URL 조회.
import { HttpError, assertSameOrigin, handle, json, readJson, requireApprovedUser } from '@/server/http';
import { getAssembleStatusForUser, requestAssembleForUser } from '@/server/service';
import { isSafeId } from '@/shared/keys';
import type { AssembleRequest, AssembleStatusResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const { id } = await context.params;
    const user = await requireApprovedUser(request);
    const takeId = new URL(request.url).searchParams.get('takeId');
    if (!isSafeId(takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');
    return json<AssembleStatusResponse>(await getAssembleStatusForUser(user, id, takeId));
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    const user = await requireApprovedUser(request);
    const body = await readJson<AssembleRequest>(request);
    if (!isSafeId(body?.takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');
    return json<AssembleStatusResponse>(await requestAssembleForUser(user, id, body));
  });
}
