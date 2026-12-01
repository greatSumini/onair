// POST /api/auth/logout — Same-Origin 검사 후 세션 쿠키를 제거한다.
import { SESSION_COOKIE_NAME, buildClearCookieHeader } from '@/server/auth';
import { assertSameOrigin, handle, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    return json({ ok: true }, 200, {
      'set-cookie': buildClearCookieHeader(SESSION_COOKIE_NAME),
    });
  });
}
