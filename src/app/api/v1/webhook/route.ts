// GET/PUT/DELETE /api/v1/webhook — 합치기 완료·실패 웹훅 설정 조회·저장·삭제. API 키 인증.
import { handle, json, readJson, requireApiUser } from '@/server/http';
import {
  deleteWebhookSettingsForUser,
  getWebhookSettingsForUser,
  saveWebhookSettingsForUser,
} from '@/server/service';
import type { UpdateWebhookSettingsResponse, WebhookSettingsResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<WebhookSettingsResponse>(await getWebhookSettingsForUser(user));
  });
}

export async function PUT(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<UpdateWebhookSettingsResponse>(await saveWebhookSettingsForUser(user, await readJson<unknown>(request)));
  });
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<{ ok: true }>(await deleteWebhookSettingsForUser(user));
  });
}
