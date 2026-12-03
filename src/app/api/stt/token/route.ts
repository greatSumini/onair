// POST /api/stt/token — 녹화 중인 참가자에게 실시간 전사용 임시 토큰(5분 세션 하나)을 준다. 서버 발급 participantToken으로만 허용.
import { HttpError, handle, json, readJson } from '@/server/http';
import { verifyParticipantToken } from '@/server/token';
import { issueSttSession } from '@/server/transcripts';
import type { SttTokenResult } from '@/shared/transcript';
import { isSafeId } from '@/shared/keys';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = await readJson<{ participantToken?: string; takeId?: string }>(request);
    const claims = verifyParticipantToken(body?.participantToken);
    if (!claims || !isSafeId(claims.episodeId) || !isSafeId(claims.participantId)) {
      throw new HttpError(403, '참가자 인증이 유효하지 않습니다');
    }
    if (!isSafeId(body.takeId)) throw new HttpError(400, 'takeId 형식이 올바르지 않습니다');
    return json<SttTokenResult>(await issueSttSession(claims, body.takeId));
  });
}
