// GET /api/calendar/connect — 캘린더 권한(calendar.events.owned) 추가 동의 화면으로 보낸다. 돌아오는 곳은 로그인과 같은 콜백.
import {
  OAUTH_COOKIE_NAME,
  OAUTH_STATE_TTL_SEC,
  buildSetCookieHeader,
  createGoogleAuthStart,
  resolveOrigin,
} from '@/server/auth';
import { handle, requireApprovedUser } from '@/server/http';
import { calendarConsentFor } from '@/server/service';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApprovedUser(request);
    const { authorizationUrl, stateCookieValue } = await createGoogleAuthStart(
      '/dashboard/settings',
      resolveOrigin(request),
      { ...calendarConsentFor(user), hl: new URL(request.url).searchParams.get('hl') === 'en' ? 'en' : undefined },
    );
    const headers = new Headers({ location: authorizationUrl, 'cache-control': 'no-store' });
    headers.append('set-cookie', buildSetCookieHeader(OAUTH_COOKIE_NAME, stateCookieValue, OAUTH_STATE_TTL_SEC));
    return new Response(null, { status: 302, headers });
  });
}
