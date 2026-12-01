// GET /api/auth/me — 현재 로그인된 유저, 베타 신청서, 월간 회차 한도 반환.
import { getSessionUser } from '@/server/auth';
import { countOwnerEpisodesSince, getBetaApplication } from '@/server/db';
import { loadEnv } from '@/server/env';
import { handle, json } from '@/server/http';
import type { MeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

function startOfCurrentMonthUtcMs(now = new Date()): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0);
}

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const env = loadEnv();
    const user = await getSessionUser(request);
    if (!user) {
      return json<MeResponse>({
        user: null,
        application: null,
        quota: null,
        devLoginEnabled: env.devLogin.enabled,
      });
    }

    const sinceMs = startOfCurrentMonthUtcMs();
    const [application, usedThisMonth] = await Promise.all([
      getBetaApplication(user.id),
      countOwnerEpisodesSince(user.id, sinceMs),
    ]);

    return json<MeResponse>({
      user,
      application,
      quota: {
        usedThisMonth,
        monthlyLimit: env.beta.monthlyEpisodeLimit,
        maxParticipants: env.beta.maxParticipants,
      },
      devLoginEnabled: env.devLogin.enabled,
    });
  });
}
