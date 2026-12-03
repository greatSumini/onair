// GET /api/auth/google/callback — state·PKCE·OIDC ID Token 검증 후 유저 upsert 및 세션 쿠키 발급.
import {
  OAUTH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  buildClearCookieHeader,
  buildSetCookieHeader,
  exchangeGoogleCodeAndVerify,
  readCookie,
  resolveOrigin,
  signSessionToken,
  verifyOAuthStateCookie,
} from '@/server/auth';
import { trackServerEvent } from '@/server/analytics';
import { upsertGoogleUser } from '@/server/db';
import { HttpError, json } from '@/server/http';
import { safeEqual } from '@/server/token';
import type { ApiError } from '@/shared/types';

export const dynamic = 'force-dynamic';

function resolveSafeRedirectUrl(origin: string, nextPath: string): string {
  const baseOrigin = new URL(origin).origin;
  const target = new URL(nextPath, baseOrigin);
  if (target.origin !== baseOrigin) {
    return new URL('/dashboard', baseOrigin).toString();
  }
  return target.toString();
}

export async function GET(request: Request): Promise<Response> {
  let clearOAuth: string | null = null;
  const fail = (status: number, message: string): Response =>
    json<ApiError>({ error: message }, status, clearOAuth ? { 'set-cookie': clearOAuth } : undefined);

  try {
    clearOAuth = buildClearCookieHeader(OAUTH_COOKIE_NAME);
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
    trackServerEvent(user.id, 'signed_in', { is_new: Date.now() - user.createdAtMs < 60_000, status: user.status });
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
}
