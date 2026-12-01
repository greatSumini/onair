// POST /api/auth/logout — Same-Origin 검사 후 세션 쿠키를 제거한다.
import { SESSION_COOKIE_NAME, buildClearCookieHeader } from '@/server/auth';
import { assertSameOrigin, handle, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function POST(_request: Request): Promise<Response> {
  void SESSION_COOKIE_NAME;
  void buildClearCookieHeader;
  void assertSameOrigin;
  void json;
  return handle(async () => {
    throw new Error('미구현');
  });
}
