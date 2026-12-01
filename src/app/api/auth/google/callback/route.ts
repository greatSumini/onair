// GET /api/auth/google/callback — state·PKCE·OIDC ID Token 검증 후 유저 upsert 및 세션 쿠키 발급.
import { timingSafeEqual } from 'node:crypto';
import {
  OAUTH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  buildClearCookieHeader,
  buildSetCookieHeader,
  exchangeGoogleCodeAndVerify,
  readCookie,
  signSessionToken,
  verifyOAuthStateCookie,
} from '@/server/auth';
import { upsertGoogleUser } from '@/server/db';
import { loadEnv } from '@/server/env';
import { HttpError, handle, json } from '@/server/http';
import type { ApiError } from '@/shared/types';

export const dynamic = 'force-dynamic';

function resolveOrigin(request: Request): string {
  const env = loadEnv();
  if (process.env.APP_ORIGIN) return env.appOrigin;
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_DEV_DEFAULTS) {
    return env.appOrigin;
  }
  try {
    const reqOrigin = new URL(request.url).origin;
    if (reqOrigin && reqOrigin !== 'null') return reqOrigin;
  } catch {
    // fallback to configured appOrigin
  }
  return env.appOrigin;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function resolveSafeRedirectUrl(origin: string, nextPath: string): string {
  const baseOrigin = new URL(origin).origin;
  const target = new URL(nextPath, baseOrigin);
  if (target.origin !== baseOrigin) {
    return new URL('/dashboard', baseOrigin).toString();
  }
  return target.toString();
}

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const clearOAuth = buildClearCookieHeader(OAUTH_COOKIE_NAME);
    const fail = (status: number, message: string): Response =>
      json<ApiError>({ error: message }, status, { 'set-cookie': clearOAuth });

    try {
      const url = new URL(request.url);
      const oauthError = url.searchParams.get('error');
      if (oauthError) {
        return fail(400, `Google 로그인이 취소되었거나 실패했습니다 (${oauthError})`);
      }

      const code = url.searchParams.get('code')?.trim() ?? '';
      const state = url.searchParams.get('state')?.trim() ?? '';
      const oauth = await verifyOAuthStateCookie(readCookie(request, OAUTH_COOKIE_NAME));

      if (!code || !state || !oauth || !safeEqual(oauth.state, state)) {
        return fail(400, 'OAuth state가 유효하지 않거나 만료되었습니다');
      }

      const origin = resolveOrigin(request);
      let profile;
      try {
        profile = await exchangeGoogleCodeAndVerify({
          code,
          codeVerifier: oauth.codeVerifier,
          expectedNonce: oauth.nonce,
          origin,
        });
      } catch (error) {
        console.warn('[auth/google/callback] OIDC 검증 실패:', error instanceof Error ? error.message : error);
        return fail(401, 'Google 로그인 검증에 실패했습니다');
      }

      const user = await upsertGoogleUser(profile);
      const sessionToken = await signSessionToken(user.id);

      const headers = new Headers({
        location: resolveSafeRedirectUrl(origin, oauth.nextPath),
        'cache-control': 'no-store',
      });
      headers.append('set-cookie', clearOAuth);
      headers.append('set-cookie', buildSetCookieHeader(SESSION_COOKIE_NAME, sessionToken));

      return new Response(null, { status: 302, headers });
    } catch (error) {
      if (error instanceof HttpError) {
        return fail(error.status, error.message);
      }
      console.error(error);
      return fail(500, '서버 오류');
    }
  });
}
