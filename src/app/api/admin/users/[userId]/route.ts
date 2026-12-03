// POST /api/admin/users/[userId] — 운영자 전용 계정 차단(reject) · 차단 해제(approve).
import { updateUserStatus } from '@/server/db';
import { HttpError, assertSameOrigin, handle, json, readJson, requireAdminUser } from '@/server/http';
import type { AdminDecisionRequest, AdminDecisionResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> },
): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    await requireAdminUser(request);

    const { userId } = await context.params;
    const targetUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!targetUserId) {
      throw new HttpError(400, '대상 사용자 ID가 필요합니다');
    }

    const body = await readJson<AdminDecisionRequest>(request);
    const action = body?.action;
    if (action !== 'approve' && action !== 'reject') {
      throw new HttpError(400, "action은 'approve' 또는 'reject'여야 합니다");
    }

    const user = await updateUserStatus(targetUserId, action === 'approve' ? 'approved' : 'rejected');
    if (!user) {
      throw new HttpError(404, '사용자를 찾을 수 없습니다');
    }

    return json<AdminDecisionResponse>({ user });
  });
}
