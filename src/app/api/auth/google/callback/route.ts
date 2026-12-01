// GET /api/auth/google/callback — state·PKCE·OIDC ID Token 검증 후 유저 upsert 및 세션 쿠키 발급.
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
import { handle } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request): Promise<Response> {
  void OAUTH_COOKIE_NAME;
  void SESSION_COOKIE_NAME;
  void buildClearCookieHeader;
  void buildSetCookieHeader;
  void exchangeGoogleCodeAndVerify;
  void readCookie;
  void signSessionToken;
  void verifyOAuthStateCookie;
  void upsertGoogleUser;
  return handle(async () => {
    throw new Error('미구현');
  });
}
