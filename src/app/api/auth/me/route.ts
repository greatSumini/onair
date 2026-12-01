// GET /api/auth/me — 현재 로그인된 유저, 베타 신청서, 월간 회차 한도 반환.
import { getSessionUser } from '@/server/auth';
import { countOwnerEpisodesSince, getBetaApplication } from '@/server/db';
import { loadEnv } from '@/server/env';
import { handle, json } from '@/server/http';
import type { MeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request): Promise<Response> {
  void getSessionUser;
  void countOwnerEpisodesSince;
  void getBetaApplication;
  void loadEnv;
  void json;
  return handle(async () => {
    const _res: MeResponse | null = null;
    void _res;
    throw new Error('미구현');
  });
}
