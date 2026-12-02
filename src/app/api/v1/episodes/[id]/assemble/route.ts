// GET/POST /api/v1/episodes/[id]/assemble — 합치기 상태·다운로드 주소 조회, 합치기 요청(멱등). takeId를 빼면 마지막 take.
// 이미 끝난 take는 끝난 결과를 그대로 돌려주고, redo: true일 때만 처음부터 다시 합친다.
import { handle, json, requireApiUser } from '@/server/http';
import { getAssembleStatusForUser, requestAssembleForUser } from '@/server/service';
import type { AssembleRequest } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    return json(await getAssembleStatusForUser(user, id, new URL(request.url).searchParams.get('takeId')));
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    // 본문 없이 불러도 마지막 take로 요청한다
    const body = (await request.json().catch(() => ({}))) as AssembleRequest;
    return json(await requestAssembleForUser(user, id, body, { reuseSucceeded: body?.redo !== true }));
  });
}
