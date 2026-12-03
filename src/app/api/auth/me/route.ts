// GET /api/auth/me — 현재 로그인된 유저, 월간 회차 한도, 답한 설문 종류 반환.
import { getSessionUser } from '@/server/auth';
import { countOwnerEpisodesSince, listAnsweredSurveyKinds } from '@/server/db';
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
        answeredSurveys: [],
        devLoginEnabled: env.devLogin.enabled,
      });
    }

    const sinceMs = startOfCurrentMonthKstMs();
    const [usedThisMonth, answeredSurveys] = await Promise.all([
      countOwnerEpisodesSince(user.id, sinceMs),
      listAnsweredSurveyKinds(user.id),
    ]);

    return json<MeResponse>({
      user,
      quota: {
        usedThisMonth,
        monthlyLimit: env.beta.monthlyEpisodeLimit,
        maxParticipants: env.beta.maxParticipants,
      },
      answeredSurveys,
      devLoginEnabled: env.devLogin.enabled,
    });
  });
}
