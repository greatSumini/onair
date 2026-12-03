// POST /api/v1/episodes/[id]/calendar — { startAt, durationMinutes? }로 캘린더 일정 링크 · .ics · 일정 끝까지 유효한 게스트 링크를 받는다.
import { handle, json, readJson, requireApiUser } from '@/server/http';
import { getCalendarEventForUser } from '@/server/service';
import type { CalendarEventResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    return json<CalendarEventResponse>(await getCalendarEventForUser(user, id, await readJson<unknown>(request)));
  });
}
