// POST /api/beta/apply — 로그인 유저의 오픈베타 신청서 제출(중복 멱등·honeypot·길이 검증) + Discord 비동기 알림.
import { saveBetaApplication } from '@/server/db';
import { notifyBetaApplication } from '@/server/discord';
import { HttpError, assertSameOrigin, handle, json, readJson, requireSession } from '@/server/http';
import type { BetaApplyRequest, BetaApplyResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(_request: Request): Promise<Response> {
  void saveBetaApplication;
  void notifyBetaApplication;
  void HttpError;
  void assertSameOrigin;
  void json;
  void readJson;
  void requireSession;
  return handle(async () => {
    const _req: BetaApplyRequest | null = null;
    const _res: BetaApplyResponse | null = null;
    void _req;
    void _res;
    throw new Error('미구현');
  });
}
