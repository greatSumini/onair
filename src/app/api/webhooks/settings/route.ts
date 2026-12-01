// GET/PUT/DELETE /api/webhooks/settings — 승인된 진행자의 완료 웹훅 설정 조회·저장·삭제.
import {
  deleteUserWebhook,
  getUserWebhook,
  listUserWebhookDeliveries,
  toPublicWebhookConfig,
  upsertUserWebhook,
} from '@/server/db';
import { HttpError, assertSameOrigin, handle, json, readJson, requireApprovedUser } from '@/server/http';
import { validateAuthHeader, validateWebhookEvents, validateWebhookUrl } from '@/server/webhook';
import type {
  UpdateWebhookSettingsRequest,
  UpdateWebhookSettingsResponse,
  WebhookSettingsResponse,
} from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApprovedUser(request);
    const [config, recentDeliveries] = await Promise.all([
      getUserWebhook(user.id),
      listUserWebhookDeliveries(user.id, 10),
    ]);
    return json<WebhookSettingsResponse>({
      webhook: config ? toPublicWebhookConfig(config) : null,
      recentDeliveries,
    });
  });
}

export async function PUT(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    const body = await readJson<UpdateWebhookSettingsRequest>(request);

    if (typeof body?.url !== 'string') {
      throw new HttpError(400, '웹훅 URL을 입력해 주세요');
    }
    const target = await validateWebhookUrl(body.url);
    const events = validateWebhookEvents(body.events);
    const authHeader = validateAuthHeader(body.authHeader);
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;
    const rotateSecret = body.rotateSecret === true;

    const saved = await upsertUserWebhook({
      userId: user.id,
      url: target.normalizedUrl,
      enabled,
      events,
      authHeader,
      rotateSecret,
    });

    return json<UpdateWebhookSettingsResponse>({
      webhook: toPublicWebhookConfig(saved),
    });
  });
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    await deleteUserWebhook(user.id);
    return json<{ ok: true }>({ ok: true });
  });
}
