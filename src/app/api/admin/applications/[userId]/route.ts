// POST /api/admin/applications/[userId] — 운영자 전용 베타 신청 승인/거절.
import { updateUserStatus } from '@/server/db';
import { HttpError, assertSameOrigin, handle, json, readJson, requireAdminUser } from '@/server/http';
import type { AdminDecisionRequest, AdminDecisionResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  _context: { params: Promise<{ userId: string }> },
): Promise<Response> {
  void updateUserStatus;
  void HttpError;
  void assertSameOrigin;
  void json;
  void readJson;
  void requireAdminUser;
  return handle(async () => {
    const _req: AdminDecisionRequest | null = null;
    const _res: AdminDecisionResponse | null = null;
    void _req;
    void _res;
    throw new Error('미구현');
  });
}
