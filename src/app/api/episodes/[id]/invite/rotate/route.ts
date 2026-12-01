// POST /api/episodes/[id]/invite/rotate — 게스트 초대 링크 재발급(inviteVersion 증가로 이전 초대 링크 즉시 무효화).
// 한계: 이미 입장해 발급된 participantToken(6h)과 LiveKit 토큰(3h)은 만료 전까지 유효하며 강제 퇴장은 하지 않는다.
import { bumpEpisodeInviteVersion } from '@/server/db';
import { HttpError, assertSameOrigin, handle, json, requireEpisodeOwner } from '@/server/http';
import { guestInvitePath } from '@/server/token';
import { isSafeId } from '@/shared/keys';
import type { RotateInviteResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');

    const { access } = await requireEpisodeOwner(request, id);
    const updated = await bumpEpisodeInviteVersion(id, access.ownerId);
    if (!updated) throw new HttpError(404, '회차 소유권 정보가 없습니다');

    return json<RotateInviteResponse>({
      guestPath: guestInvitePath(id, updated.inviteVersion),
      inviteVersion: updated.inviteVersion,
    });
  });
}
