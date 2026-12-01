// Google OAuth 2.0(OIDC + PKCE + state + nonce) 검증과 HttpOnly 서명 세션 쿠키 관리.
import type { User } from '@/shared/types';
import { findUserById, upsertGoogleUser } from './db';
import { loadEnv } from './env';

export const SESSION_COOKIE_NAME = 'pr_session';
export const OAUTH_COOKIE_NAME = 'pr_oauth';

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

export async function createGoogleAuthStart(_nextPath: string, _origin: string): Promise<OAuthStartResult> {
  void loadEnv;
  throw new Error('미구현');
}

export async function verifyOAuthStateCookie(_cookieValue: string | undefined): Promise<{
  state: string;
  nonce: string;
  codeVerifier: string;
  nextPath: string;
} | null> {
  throw new Error('미구현');
}

export async function exchangeGoogleCodeAndVerify(_input: {
  code: string;
  codeVerifier: string;
  expectedNonce: string;
  origin: string;
}): Promise<GoogleProfile> {
  void upsertGoogleUser;
  throw new Error('미구현');
}

export async function signSessionToken(_userId: string): Promise<string> {
  throw new Error('미구현');
}

export async function verifySessionToken(_token: string | undefined): Promise<{ userId: string } | null> {
  throw new Error('미구현');
}

export function readCookie(_request: Request, _name: string): string | undefined {
  throw new Error('미구현');
}

export function buildSetCookieHeader(_name: string, _value: string, _maxAgeSec: number): string {
  throw new Error('미구현');
}

export function buildClearCookieHeader(_name: string): string {
  throw new Error('미구현');
}

export async function getSessionUser(_request: Request): Promise<User | null> {
  void findUserById;
  throw new Error('미구현');
}

export function sanitizeNextPath(_next: string | null | undefined): string {
  throw new Error('미구현');
}
