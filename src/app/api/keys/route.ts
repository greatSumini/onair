// GET/POST /api/keys — 승인된 진행자의 개인 API 키 목록 · 발급. 세션 쿠키로만 부를 수 있다(API 키로 키를 만들 수 없다).
import { trackServerEvent } from '@/server/analytics';
import { ApiKeyLimitError, MAX_ACTIVE_API_KEYS, createApiKey, listApiKeys } from '@/server/api-keys';
import { HttpError, assertSameOrigin, handle, json, parseBody, readJson, requireApprovedUser } from '@/server/http';
import { createApiKeySchema } from '@/shared/schemas/api-key';
import type { ApiKeysResponse, CreateApiKeyResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApprovedUser(request);
    return json<ApiKeysResponse>({ keys: await listApiKeys(user.id), maxKeys: MAX_ACTIVE_API_KEYS });
  });
}

/** 키 원문(rawKey)은 이 응답에서만 볼 수 있다. 활성 키가 상한이면 409 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    const { name } = parseBody(createApiKeySchema, await readJson<unknown>(request));
    try {
      const created = await createApiKey(user.id, name);
      trackServerEvent(user.id, 'api_key_created');
      return json<CreateApiKeyResponse>(created);
    } catch (error) {
      if (error instanceof ApiKeyLimitError) throw new HttpError(409, error.message);
      throw error;
    }
  });
}
