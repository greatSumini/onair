// POST /api/v1/episodes/[id]/assemble/webhook — 끝난 합치기 작업의 웹훅을 새 다운로드 링크로 다시 보낸다.
import { handle, json, requireApiUser } from '@/server/http';
import { resendAssembleWebhookForUser } from '@/server/service';
import type { ResendAssembleWebhookRequest, ResendAssembleWebhookResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as ResendAssembleWebhookRequest;
    return json<ResendAssembleWebhookResponse>({ delivery: await resendAssembleWebhookForUser(user, id, body?.takeId) });
  });
}
