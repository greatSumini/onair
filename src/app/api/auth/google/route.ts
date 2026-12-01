// GET /api/auth/google — state·nonce·PKCE 쿠키를 굽고 Google OAuth 동의 화면으로 리다이렉트한다.
import { OAUTH_COOKIE_NAME, buildSetCookieHeader, createGoogleAuthStart, sanitizeNextPath } from '@/server/auth';
import { handle } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request): Promise<Response> {
  void OAUTH_COOKIE_NAME;
  void buildSetCookieHeader;
  void createGoogleAuthStart;
  void sanitizeNextPath;
  return handle(async () => {
    throw new Error('미구현');
  });
}
