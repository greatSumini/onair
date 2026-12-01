// GET /api/auth/google — state·nonce·PKCE 쿠키를 굽고 Google OAuth 동의 화면으로 리다이렉트한다.
import {
  OAUTH_COOKIE_NAME,
  buildSetCookieHeader,
  createGoogleAuthStart,
  resolveOrigin,
  sanitizeNextPath,
} from '@/server/auth';
import { loadEnv } from '@/server/env';
import { HttpError, handle } from '@/server/http';

export const dynamic = 'force-dynamic';

const OAUTH_COOKIE_TTL_SEC = 600;

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const env = loadEnv();
    if (!env.google.clientId) {
      throw new HttpError(503, 'Google 로그인이 아직 설정되지 않았습니다');
    }

    const url = new URL(request.url);
    const next = sanitizeNextPath(url.searchParams.get('next'));
    const origin = resolveOrigin(request);

    const { authorizationUrl, stateCookieValue } = await createGoogleAuthStart(next, origin);
    const headers = new Headers({
      location: authorizationUrl,
      'cache-control': 'no-store',
    });
    headers.append('set-cookie', buildSetCookieHeader(OAUTH_COOKIE_NAME, stateCookieValue, OAUTH_COOKIE_TTL_SEC));

    return new Response(null, { status: 302, headers });
  });
}
