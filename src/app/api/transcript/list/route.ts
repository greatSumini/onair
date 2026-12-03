// POST /api/transcript/list — 방 안의 참가자가 지금 take의 지난 자막을 받는다(늦게 들어왔거나 새로고침했을 때).
import { HttpError, handle, json, readJson } from '@/server/http';
import { verifyParticipantToken } from '@/server/token';
import { isTranscriptEnabled, listTranscript } from '@/server/transcripts';
import { isSafeId } from '@/shared/keys';
import type { TranscriptSegment } from '@/shared/transcript';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = await readJson<{ participantToken?: string; takeId?: string }>(request);
    const claims = verifyParticipantToken(body?.participantToken);
    if (!claims || !isSafeId(claims.episodeId)) throw new HttpError(403, '참가자 인증이 유효하지 않습니다');
    if (!isSafeId(body.takeId)) throw new HttpError(400, 'takeId 형식이 올바르지 않습니다');
    const enabled = await isTranscriptEnabled(claims.episodeId);
    const segments = enabled ? await listTranscript(claims.episodeId, body.takeId) : [];
    return json<{ enabled: boolean; segments: TranscriptSegment[] }>({ enabled, segments });
  });
}
