// POST /api/v1/webhook/test — 저장된 웹훅 URL로 샘플 페이로드를 바로 보낸다.
import { handle, json, requireApiUser } from '@/server/http';
import { testWebhookForUser } from '@/server/service';
import type { TestWebhookResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<TestWebhookResponse>({ delivery: await testWebhookForUser(user) });
  });
}
