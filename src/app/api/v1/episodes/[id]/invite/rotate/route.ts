// POST /api/v1/episodes/[id]/invite/rotate — 게스트 초대 링크 재발급(이전 링크 즉시 무효).
import { handle, json, requireApiUser } from '@/server/http';
import { rotateInviteForUser } from '@/server/service';
import type { RotateInviteResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    const { id } = await context.params;
    return json<RotateInviteResponse>(await rotateInviteForUser(user, id));
  });
}
