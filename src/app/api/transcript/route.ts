// POST /api/transcript — 참가자가 확정된 자기 전사 문장을 올린다(시각은 take 0초 기준 ms).
import { HttpError, handle, json, readJson } from '@/server/http';
import { verifyParticipantToken } from '@/server/token';
import { saveTranscriptSegments } from '@/server/transcripts';
import { isSafeId } from '@/shared/keys';
import { parseSegmentInputs } from '@/shared/transcript';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = await readJson<{ participantToken?: string; takeId?: string; segments?: unknown }>(request);
    const claims = verifyParticipantToken(body?.participantToken);
    if (!claims || !isSafeId(claims.episodeId) || !isSafeId(claims.participantId)) {
      throw new HttpError(403, '참가자 인증이 유효하지 않습니다');
    }
    if (!isSafeId(body.takeId)) throw new HttpError(400, 'takeId 형식이 올바르지 않습니다');
    const segments = parseSegmentInputs(body.segments);
    if (!segments) throw new HttpError(400, '문장 형식이 올바르지 않습니다');
    return json({ saved: await saveTranscriptSegments(claims, body.takeId, segments) });
  });
}
