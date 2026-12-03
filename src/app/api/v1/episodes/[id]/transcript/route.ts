// GET /api/v1/episodes/[id]/transcript — take 대본(실시간 전사)과 회의 후 요약. `?takeId=t01`(빼면 마지막 take), `?format=json|md|srt`.
import { handle, json, requireApiUser } from '@/server/http';
import { getTranscriptForUser } from '@/server/transcripts';
import { transcriptToSrt } from '@/shared/transcript';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    const view = await getTranscriptForUser(user, id, params.get('takeId'));
    const format = params.get('format') ?? 'json';
    if (format === 'md') {
      const body = view.summary ? `${view.markdown}\n---\n\n## 요약\n\n${view.summary}\n` : view.markdown;
      return new Response(body, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'x-onair-transcript-state': view.state } });
    }
    if (format === 'srt') {
      return new Response(transcriptToSrt(view.segments), {
        headers: { 'content-type': 'application/x-subrip; charset=utf-8', 'x-onair-transcript-state': view.state },
      });
    }
    return json(view);
  });
}
