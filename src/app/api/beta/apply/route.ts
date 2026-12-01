// POST /api/beta/apply — 로그인 유저의 오픈베타 신청서 제출(중복 멱등·honeypot·길이 검증) + Discord 비동기 알림.
import { saveBetaApplication } from '@/server/db';
import { notifyBetaApplication } from '@/server/discord';
import { HttpError, assertSameOrigin, handle, json, readJson, requireSession } from '@/server/http';
import type { BetaApplyRequest, BetaApplyResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireSession(request);

    const body = await readJson<BetaApplyRequest>(request);
    if (!body || typeof body !== 'object') {
      throw new HttpError(400, '요청 형식이 잘못됐습니다');
    }

    if (body.website !== undefined && body.website !== null && body.website !== '') {
      throw new HttpError(400, '잘못된 요청입니다');
    }

    const channelName = typeof body.channelName === 'string' ? body.channelName.trim() : '';
    if (!channelName || channelName.length > 80) {
      throw new HttpError(400, '채널/프로그램 이름은 1~80자로 적어 주세요');
    }

    const peopleCount = typeof body.peopleCount === 'number' ? body.peopleCount : Number.NaN;
    if (!Number.isInteger(peopleCount) || peopleCount < 1 || peopleCount > 12) {
      throw new HttpError(400, '참여 인원은 1~12 사이의 정수로 입력해 주세요');
    }

    const frequency = typeof body.frequency === 'string' ? body.frequency.trim() : '';
    if (!frequency || frequency.length > 40) {
      throw new HttpError(400, '녹음 빈도는 1~40자로 적어 주세요');
    }

    if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
      throw new HttpError(400, '메모 형식이 올바르지 않습니다');
    }
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 500) {
      throw new HttpError(400, '메모는 500자 이하로 적어 주세요');
    }

    const { application, created } = await saveBetaApplication({
      userId: user.id,
      channelName,
      peopleCount,
      frequency,
      note,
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
