// Google OAuth 2.0(OIDC + PKCE + state + nonce) 검증과 HttpOnly 서명 세션 쿠키 관리.
import { createHash, randomBytes } from 'node:crypto';
import { secondsInDay, secondsInMinute } from 'date-fns/constants';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import type { User } from '@/shared/types';
import { findUserById } from './db';
import { loadEnv } from './env';

export const SESSION_COOKIE_NAME = 'onair_session';
export const OAUTH_COOKIE_NAME = 'onair_oauth';
export const SESSION_TTL_SEC = 7 * secondsInDay;
export const OAUTH_STATE_TTL_SEC = 10 * secondsInMinute;

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface OAuthStartResult {
  authorizationUrl: string;
  stateCookieValue: string;
}

export interface GoogleProfile {
  googleSub: string;
  email: string;
  name: string;
  picture: string | null;
}

function sessionKey(): Uint8Array {
  return new TextEncoder().encode(loadEnv().sessionSecret);
}

function resolveRedirectUri(origin: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  const cleanOrigin = origin.replace(/\/$/, '');
  return `${cleanOrigin || loadEnv().appOrigin}/api/auth/google/callback`;
}

/** OAuth 시작·콜백 공통 origin 결정: APP_ORIGIN 설정 또는 프로덕션이면 env.appOrigin, 개발에서는 요청 origin 허용 */
export function resolveOrigin(request: Request): string {
  const env = loadEnv();
  if (process.env.APP_ORIGIN || process.env.NODE_ENV === 'production') {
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

export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || typeof next !== 'string') return '/dashboard';
  const trimmed = next.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/dashboard';
  }
  return trimmed.slice(0, 200);
}

/** 캘린더 연결용 추가 동의(incremental auth) — 로그인한 그 유저·그 Google 계정에만 붙인다 */
export interface CalendarConsentOptions {
  userId: string;
  loginHint: string;
  scope: string;
  /** 동의 화면 언어(예: 'en' — 심사용 시연 영상) */
  hl?: string;
}

export async function createGoogleAuthStart(
  nextPath: string,
  origin: string,
  calendar?: CalendarConsentOptions,
): Promise<OAuthStartResult> {
  const { google } = loadEnv();
  if (!google.clientId) {
    throw new Error('GOOGLE_CLIENT_ID가 설정되지 않았습니다');
  }
  const state = randomBytes(24).toString('base64url');
  const nonce = randomBytes(24).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const safeNext = sanitizeNextPath(nextPath);

  const stateCookieValue = await new SignJWT({
    s: state,
    n: nonce,
    v: codeVerifier,
    next: safeNext,
    ...(calendar ? { cal: calendar.userId } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('onair')
    .setAudience('onair-oauth')
    .setIssuedAt()
    .setExpirationTime(`${OAUTH_STATE_TTL_SEC}s`)
    .sign(sessionKey());

  const params = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: resolveRedirectUri(origin),
    response_type: 'code',
    scope: calendar ? `openid email profile ${calendar.scope}` : 'openid email profile',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: calendar ? 'consent' : 'select_account',
  });
  if (calendar) {
    // refresh token을 받으려면 offline + consent가 필요하다. 이미 받은 로그인 권한은 그대로 둔다
    params.set('access_type', 'offline');
    params.set('include_granted_scopes', 'true');
    params.set('login_hint', calendar.loginHint);
    if (calendar.hl) params.set('hl', calendar.hl);
  }

  return {
    authorizationUrl: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
    stateCookieValue,
  };
}

export async function verifyOAuthStateCookie(cookieValue: string | undefined): Promise<{
  state: string;
  nonce: string;
  codeVerifier: string;
  nextPath: string;
  /** 캘린더 연결 동의면 시작한 유저 id */
  calendarUserId: string | null;
} | null> {
  if (!cookieValue) return null;
  try {
    const { payload } = await jwtVerify(cookieValue, sessionKey(), {
      algorithms: ['HS256'],
      issuer: 'onair',
      audience: 'onair-oauth',
    });
    if (
      typeof payload.s !== 'string' ||
      typeof payload.n !== 'string' ||
      typeof payload.v !== 'string'
    ) {
      return null;
    }
    return {
      state: payload.s,
      nonce: payload.n,
      codeVerifier: payload.v,
      nextPath: sanitizeNextPath(typeof payload.next === 'string' ? payload.next : null),
      calendarUserId: typeof payload.cal === 'string' && payload.cal ? payload.cal : null,
    };
  } catch {
    return null;
  }
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedNonce: string,
  jwks: Parameters<typeof jwtVerify>[1] = GOOGLE_JWKS,
): Promise<GoogleProfile> {
  const { google } = loadEnv();
  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: GOOGLE_ISSUERS,
    audience: google.clientId,
    requiredClaims: ['sub', 'exp', 'iat'],
  });
  if (payload.nonce !== expectedNonce) {
    throw new Error('OAuth nonce가 일치하지 않습니다');
  }
  if (payload.email_verified !== true) {
    throw new Error('이메일 인증이 완료된 Google 계정만 사용할 수 있습니다');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || typeof payload.email !== 'string' || !payload.email) {
    throw new Error('Google 계정 정보(sub/email)가 비어 있습니다');
  }
  return {
    googleSub: payload.sub,
    email: payload.email.toLowerCase(),
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : payload.email,
    picture: typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? payload.picture : null,
  };
}

export async function exchangeGoogleCodeAndVerify(input: {
  code: string;
  codeVerifier: string;
  expectedNonce: string;
  origin: string;
}): Promise<{ profile: GoogleProfile; refreshToken: string | null; scope: string }> {
  const { google } = loadEnv();
  if (!google.clientId || !google.clientSecret) {
    throw new Error('Google OAuth 클라이언트 설정이 누락됐습니다');
  }
  const body = new URLSearchParams({
    code: input.code,
    client_id: google.clientId,
    client_secret: google.clientSecret,
    redirect_uri: resolveRedirectUri(input.origin),
    grant_type: 'authorization_code',
    code_verifier: input.codeVerifier,
  });
  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    cache: 'no-store',
  });
  if (!tokenRes.ok) {
    throw new Error(`Google 토큰 교환 실패 (${tokenRes.status})`);
  }
  const tokenJson = (await tokenRes.json()) as { id_token?: unknown; refresh_token?: unknown; scope?: unknown };
  if (typeof tokenJson.id_token !== 'string' || !tokenJson.id_token) {
    throw new Error('Google 응답에 id_token이 없습니다');
  }
  return {
    profile: await verifyGoogleIdToken(tokenJson.id_token, input.expectedNonce),
    refreshToken: typeof tokenJson.refresh_token === 'string' && tokenJson.refresh_token ? tokenJson.refresh_token : null,
    scope: typeof tokenJson.scope === 'string' ? tokenJson.scope : '',
  };
}

export async function signSessionToken(userId: string): Promise<string> {
  return new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('onair')
    .setAudience('onair-session')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SEC}s`)
    .sign(sessionKey());
}

export async function verifySessionToken(token: string | undefined): Promise<{ userId: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), {
      algorithms: ['HS256'],
      issuer: 'onair',
      audience: 'onair-session',
      requiredClaims: ['exp', 'iat'],
    });
    if (typeof payload.uid !== 'string' || !payload.uid) return null;
    return { userId: payload.uid };
  } catch {
    return null;
  }
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const raw = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return undefined;
}

function isSecureCookie(): boolean {
  return process.env.NODE_ENV === 'production' || loadEnv().appOrigin.startsWith('https://');
}

export function buildSetCookieHeader(name: string, value: string, maxAgeSec = SESSION_TTL_SEC): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
  ];
  if (isSecureCookie()) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookieHeader(name: string): string {
  return buildSetCookieHeader(name, '', 0);
}

/** 세션 쿠키의 userId로 매 요청마다 최신 DB 유저를 조회한다(승인 취소 즉시 반영) */
export async function getSessionUser(request: Request): Promise<User | null> {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  const claims = await verifySessionToken(token);
  if (!claims) return null;
  return findUserById(claims.userId);
}
