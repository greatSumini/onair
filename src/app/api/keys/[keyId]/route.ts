// DELETE /api/keys/[keyId] — 내 API 키 폐기(즉시 무효). 세션 쿠키 전용.
import { revokeApiKey } from '@/server/api-keys';
import { HttpError, assertSameOrigin, handle, json, requireApprovedUser } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, context: { params: Promise<{ keyId: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    const { keyId } = await context.params;
    if (!(await revokeApiKey(user.id, keyId))) throw new HttpError(404, 'API 키가 없습니다');
    return json<{ ok: true }>({ ok: true });
  });
}
