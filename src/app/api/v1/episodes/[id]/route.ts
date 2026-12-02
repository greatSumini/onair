// GET /api/v1/episodes/[id] — 회차 현황(take · 참가자 · 트랙별 업로드 수 · 링크). `?light=1`이면 트랙 목록을 뺀다.
import { handle, json, requireApiUser } from '@/server/http';
import { getEpisodeStatusForOwner } from '@/server/service';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const light = new URL(request.url).searchParams.get('light') === '1';
    return json(await getEpisodeStatusForOwner(user, id, { light }));
  });
}
