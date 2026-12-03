// GET /api/calendar — Google Calendar 연결 상태 · DELETE — 연결 끊기(Google 권한도 거둔다).
import { assertSameOrigin, handle, json, requireApprovedUser } from '@/server/http';
import { disconnectCalendarForUser, getCalendarConnectionForUser } from '@/server/service';
import type { CalendarConnectionResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => json<CalendarConnectionResponse>(await getCalendarConnectionForUser(await requireApprovedUser(request))));
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    return json<CalendarConnectionResponse>(await disconnectCalendarForUser(await requireApprovedUser(request)));
  });
}
