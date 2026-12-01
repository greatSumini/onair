// POST /api/auth/dev-login — 로컬 개발·E2E 전용 우회 로그인. Vercel 환경에서는 무조건 404 fail-closed.
import { timingSafeEqual } from 'node:crypto';
import { SESSION_COOKIE_NAME, buildSetCookieHeader, signSessionToken } from '@/server/auth';
import { upsertGoogleUser } from '@/server/db';
import { loadEnv } from '@/server/env';
import { HttpError, handle, json, readJson } from '@/server/http';
import type { DevLoginRequest, DevLoginResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    if (process.env.VERCEL === '1') {
      throw new HttpError(404, '찾을 수 없습니다');
    }
    const env = loadEnv();
    if (!env.devLogin.enabled) {
      throw new HttpError(404, '찾을 수 없습니다');
    }

    if (env.devLogin.secret) {
      const provided = request.headers.get('x-dev-login-secret') ?? '';
      if (!provided || !safeEqual(provided, env.devLogin.secret)) {
        throw new HttpError(403, '개발 로그인 비밀키가 올바르지 않습니다');
      }
    }

    const body = await readJson<DevLoginRequest>(request);
    if (!body || typeof body !== 'object') {
      throw new HttpError(400, '요청 형식이 잘못됐습니다');
    }

    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (!email || email.length > 120) {
      throw new HttpError(400, '이메일은 1~120자로 적어 주세요');
    }

    const rawGoogleSub = typeof body.googleSub === 'string' ? body.googleSub.trim() : '';
    if (rawGoogleSub.length > 120) {
      throw new HttpError(400, 'googleSub는 120자 이하로 적어 주세요');
    }
    const googleSub = rawGoogleSub || `dev:${email.toLowerCase()}`;

    const rawName = typeof body.name === 'string' ? body.name.trim() : '';
    if (rawName.length > 80) {
      throw new HttpError(400, '이름은 80자 이하로 적어 주세요');
    }
    const name = rawName || email.split('@')[0] || email;

    const user = await upsertGoogleUser({
      googleSub,
      email,
      name,
      picture: null,
      forceAdmin: Boolean(body.asAdmin),
      forceApproved: Boolean(body.approved),
    });

    const sessionToken = await signSessionToken(user.id);
    return json<DevLoginResponse>({ user }, 200, {
      'set-cookie': buildSetCookieHeader(SESSION_COOKIE_NAME, sessionToken),
    });
  });
}
