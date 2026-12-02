// POST /api/episodes/[id]/assemble/webhook — 완료/실패된 합치기 작업의 웹훅을 새 24시간 다운로드 링크로 수동 재전송한다.
import { HttpError, assertSameOrigin, handle, json, readJson, requireApprovedUser } from '@/server/http';
import { resendAssembleWebhookForUser } from '@/server/service';
import { isSafeId } from '@/shared/keys';
import type { ResendAssembleWebhookRequest, ResendAssembleWebhookResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    const user = await requireApprovedUser(request);
    const body = await readJson<ResendAssembleWebhookRequest>(request);
    if (!isSafeId(body?.takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');
    return json<ResendAssembleWebhookResponse>({ delivery: await resendAssembleWebhookForUser(user, id, body.takeId) });
  });
}
