// POST /api/episodes/[id]/calendar — 회차 일정을 캘린더에 넣을 Google Calendar 주소 · .ics · 일정 끝까지 유효한 게스트 링크.
import { assertSameOrigin, handle, json, readJson, requireApprovedUser } from '@/server/http';
import { getCalendarEventForUser } from '@/server/service';
import type { CalendarEventResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    const user = await requireApprovedUser(request);
    return json<CalendarEventResponse>(await getCalendarEventForUser(user, id, await readJson<unknown>(request)));
  });
}
