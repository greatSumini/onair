// GET /api/auth/google/callback — state·PKCE·OIDC ID Token 검증 후 유저 upsert 및 세션 쿠키 발급.
// state 쿠키에 캘린더 연결 표시(cal)가 있으면 로그인 대신 캘린더 연결을 마무리하고 대시보드로 돌려보낸다(같은 리디렉션 URI를 쓴다).
import {
  OAUTH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  buildClearCookieHeader,
  buildSetCookieHeader,
  exchangeGoogleCodeAndVerify,
  getSessionUser,
  readCookie,
  resolveOrigin,
  signSessionToken,
  verifyOAuthStateCookie,
} from '@/server/auth';
import { trackServerEvent } from '@/server/analytics';
import { notifyOps } from '@/server/ops-alert';
import { upsertGoogleUser } from '@/server/db';
import { linkGuestOrigin } from '@/server/guest-origin';
import { finishCalendarConnect } from '@/server/service';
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
    const oauth = await verifyOAuthStateCookie(readCookie(request, OAUTH_COOKIE_NAME));
    const origin = resolveOrigin(request);
    const backToDashboard = (result: string) => {
      const headers = new Headers({
        location: resolveSafeRedirectUrl(origin, `/dashboard/settings?calendar=${result}#calendar`),
        'cache-control': 'no-store',
      });
      headers.append('set-cookie', clearOAuth ?? '');
      return new Response(null, { status: 302, headers });
    };

    const oauthError = url.searchParams.get('error');
    if (oauthError) {
      if (oauth?.calendarUserId) return backToDashboard('cancelled');
      return fail(400, `Google 로그인이 취소되었거나 실패했습니다 (${oauthError})`);
    }

    const code = url.searchParams.get('code')?.trim() ?? '';
    const state = url.searchParams.get('state')?.trim() ?? '';

    if (!code || !state || !oauth || !safeEqual(oauth.state, state)) {
      return fail(400, 'OAuth state가 유효하지 않거나 만료되었습니다');
    }

    let exchanged;
    try {
      exchanged = await exchangeGoogleCodeAndVerify({
        code,
        codeVerifier: oauth.codeVerifier,
        expectedNonce: oauth.nonce,
        origin,
      });
    } catch (error) {
      console.warn('[auth/google/callback] OIDC 검증 실패:', error instanceof Error ? error.message : error);
      if (oauth.calendarUserId) return backToDashboard('failed');
      return fail(401, 'Google 로그인 검증에 실패했습니다');
    }

    if (oauth.calendarUserId) {
      // 연결을 시작한 사람이 지금도 같은 세션이어야 한다(쿠키를 다른 브라우저로 옮겨 남의 계정에 붙이는 것을 막는다)
      const sessionUser = await getSessionUser(request);
      if (!sessionUser || sessionUser.id !== oauth.calendarUserId) return backToDashboard('failed');
      return backToDashboard(await finishCalendarConnect(sessionUser, exchanged));
    }

    const profile = exchanged.profile;

    const user = await upsertGoogleUser(profile);
    const isNew = Date.now() - user.createdAtMs < 60_000;
    trackServerEvent(user.id, 'signed_in', { is_new: isNew, status: user.status });
    if (isNew) notifyOps({ kind: 'signed_up', user });
    const sessionToken = await signSessionToken(user.id);

    const headers = new Headers({
      location: resolveSafeRedirectUrl(origin, oauth.nextPath),
      'cache-control': 'no-store',
    });
    headers.append('set-cookie', clearOAuth);
    headers.append('set-cookie', buildSetCookieHeader(SESSION_COOKIE_NAME, sessionToken));
    // 게스트로 먼저 써 본 브라우저에서 새로 가입했으면 그 참여를 계정에 잇는다(OKR O2)
    const clearGuestOrigin = await linkGuestOrigin(request, user);
    if (clearGuestOrigin) headers.append('set-cookie', clearGuestOrigin);

    return new Response(null, { status: 302, headers });
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.status, error.message);
    }
    console.error(error);
    return fail(500, '서버 오류');
  }
}
