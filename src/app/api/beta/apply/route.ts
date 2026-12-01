// POST /api/beta/apply — 로그인 유저의 오픈베타 신청서 제출(중복 멱등·공유 Zod 검증·honeypot) + Discord 비동기 알림.
import { saveBetaApplication } from '@/server/db';
import { notifyBetaApplication } from '@/server/discord';
import { assertSameOrigin, handle, json, parseBody, readJson, requireSession } from '@/server/http';
import { betaApplyRequestSchema } from '@/shared/schemas/beta';
import type { BetaApplyResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireSession(request);

    const raw = await readJson<unknown>(request);
    const parsed = parseBody(betaApplyRequestSchema, raw);

    const { application, created } = await saveBetaApplication({
      userId: user.id,
      channelName: parsed.channelName,
      peopleCount: parsed.peopleCount,
      frequency: parsed.frequency,
      note: parsed.note,
    });

    if (created) {
      await notifyBetaApplication(user, application).catch((error) => {
        console.warn('[beta/apply] Discord 알림 예외:', error instanceof Error ? error.message : error);
      });
    }

    return json<BetaApplyResponse>({
      application,
      alreadySubmitted: !created,
    });
  });
}
