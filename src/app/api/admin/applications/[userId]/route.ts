// POST /api/admin/applications/[userId] — 운영자 전용 베타 신청 승인/거절.
// 대기·거절 상태에서 승인으로 바뀌는 순간에만 승인 안내 메일을 보낸다(재승인 클릭으로 중복 발송하지 않는다).
import { findUserById, getBetaApplication, updateUserStatus } from '@/server/db';
import { sendApprovalEmail } from '@/server/mail';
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

    const before = await findUserById(targetUserId);
    const user = await updateUserStatus(targetUserId, action === 'approve' ? 'approved' : 'rejected');
    if (!user) {
      throw new HttpError(404, '사용자를 찾을 수 없습니다');
    }

    if (action === 'approve' && before && before.status !== 'approved') {
      const approvalEmail = await sendApprovalEmail(user, await getBetaApplication(user.id));
      return json<AdminDecisionResponse>({ user, approvalEmail });
    }
    return json<AdminDecisionResponse>({ user });
  });
}
