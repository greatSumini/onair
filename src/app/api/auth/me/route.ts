// GET /api/auth/me — 현재 로그인된 유저, 월간 회차 한도 반환.
import { getSessionUser } from '@/server/auth';
import { countOwnerEpisodesSince } from '@/server/db';
import { loadEnv } from '@/server/env';
import { handle, json } from '@/server/http';
import { startOfCurrentMonthKstMs } from '@/shared/date';
import type { MeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const env = loadEnv();
    const user = await getSessionUser(request);
    if (!user) {
      return json<MeResponse>({
        user: null,
        quota: null,
        devLoginEnabled: env.devLogin.enabled,
      });
    }

    const sinceMs = startOfCurrentMonthKstMs();
    const usedThisMonth = await countOwnerEpisodesSince(user.id, sinceMs);

    return json<MeResponse>({
      user,
      quota: {
        usedThisMonth,
        monthlyLimit: env.beta.monthlyEpisodeLimit,
        maxParticipants: env.beta.maxParticipants,
      },
      devLoginEnabled: env.devLogin.enabled,
    });
  });
}
