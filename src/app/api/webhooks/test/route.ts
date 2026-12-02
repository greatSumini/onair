// POST /api/webhooks/test — 저장된 웹훅 URL로 샘플 페이로드(webhook.test)를 즉시 발송한다.
import { assertSameOrigin, handle, json, requireApprovedUser } from '@/server/http';
import { testWebhookForUser } from '@/server/service';
import type { TestWebhookResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    return json<TestWebhookResponse>({ delivery: await testWebhookForUser(user) });
  });
}
