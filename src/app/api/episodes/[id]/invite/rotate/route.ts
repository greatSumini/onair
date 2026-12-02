// POST /api/episodes/[id]/invite/rotate — 게스트 초대 링크 재발급(inviteVersion 증가로 이전 초대 링크 즉시 무효화).
// 한계: 이미 입장해 발급된 participantToken(6h)과 LiveKit 토큰(3h)은 만료 전까지 유효하며 강제 퇴장은 하지 않는다.
import { assertSameOrigin, handle, json, requireApprovedUser } from '@/server/http';
import { rotateInviteForUser } from '@/server/service';
import type { RotateInviteResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    const user = await requireApprovedUser(request);
    return json<RotateInviteResponse>(await rotateInviteForUser(user, id));
  });
}
