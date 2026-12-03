// GET /api/episodes/[id]/transcript?takeId= — 결과 페이지(진행자 세션)에서 take 대본과 회의 요약을 본다.
import { HttpError, handle, json, requireApprovedUser } from '@/server/http';
import { getTranscriptForUser } from '@/server/transcripts';
import { isSafeId } from '@/shared/keys';
import type { TranscriptView } from '@/shared/transcript';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const { id } = await context.params;
    const user = await requireApprovedUser(request);
    const takeId = new URL(request.url).searchParams.get('takeId');
    if (!isSafeId(takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');
    return json<TranscriptView>(await getTranscriptForUser(user, id, takeId));
  });
}
