// GET/PUT/DELETE /api/webhooks/settings — 승인된 진행자의 완료 웹훅 설정 조회·저장·삭제.
import { assertSameOrigin, handle, json, readJson, requireApprovedUser } from '@/server/http';
import {
  deleteWebhookSettingsForUser,
  getWebhookSettingsForUser,
  saveWebhookSettingsForUser,
} from '@/server/service';
import type { UpdateWebhookSettingsResponse, WebhookSettingsResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApprovedUser(request);
    return json<WebhookSettingsResponse>(await getWebhookSettingsForUser(user));
  });
}

export async function PUT(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    return json<UpdateWebhookSettingsResponse>(await saveWebhookSettingsForUser(user, await readJson<unknown>(request)));
  });
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    return json<{ ok: true }>(await deleteWebhookSettingsForUser(user));
  });
}
