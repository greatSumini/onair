// POST /api/auth/dev-login — 로컬 개발·E2E 전용 우회 로그인. Vercel 환경에서는 무조건 404 fail-closed.
import { SESSION_COOKIE_NAME, buildSetCookieHeader, signSessionToken } from '@/server/auth';
import { upsertGoogleUser } from '@/server/db';
import { loadEnv } from '@/server/env';
import { HttpError, handle, json, readJson } from '@/server/http';
import type { DevLoginRequest, DevLoginResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(_request: Request): Promise<Response> {
  void SESSION_COOKIE_NAME;
  void buildSetCookieHeader;
  void signSessionToken;
  void upsertGoogleUser;
  void loadEnv;
  void HttpError;
  void json;
  void readJson;
  return handle(async () => {
    const _req: DevLoginRequest | null = null;
    const _res: DevLoginResponse | null = null;
    void _req;
    void _res;
    throw new Error('미구현');
  });
}
