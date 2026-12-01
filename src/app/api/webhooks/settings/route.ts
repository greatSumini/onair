// GET/PUT/DELETE /api/webhooks/settings — 승인된 진행자의 완료 웹훅 설정 조회·저장·삭제.
import {
  deleteUserWebhook,
  getUserWebhook,
  listUserWebhookDeliveries,
  toPublicWebhookConfig,
  upsertUserWebhook,
} from '@/server/db';
import { assertSameOrigin, handle, json, parseBody, readJson, requireApprovedUser } from '@/server/http';
import { validateAuthHeader, validateWebhookEvents, validateWebhookUrl } from '@/server/webhook';
import { updateWebhookSettingsRequestSchema } from '@/shared/schemas/webhook';
import type {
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
    const raw = await readJson<unknown>(request);
    const parsed = parseBody(updateWebhookSettingsRequestSchema, raw);

    const target = await validateWebhookUrl(parsed.url);
    const events = validateWebhookEvents(parsed.events);
    const authHeader = validateAuthHeader(parsed.authHeader);

    const saved = await upsertUserWebhook({
      userId: user.id,
      url: target.normalizedUrl,
      enabled: parsed.enabled,
      events,
      authHeader,
      rotateSecret: parsed.rotateSecret,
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
