// GET /api/admin/applications — 운영자 전용 베타 신청 목록 및 최근 합치기 작업 조회.
import { listUsersWithApplications } from '@/server/db';
import { handle, json, requireAdminUser } from '@/server/http';
import { listRecentAssembleJobs } from '@/server/jobs';
import type { AdminApplicationsResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request): Promise<Response> {
  void listUsersWithApplications;
  void listRecentAssembleJobs;
  void json;
  void requireAdminUser;
  return handle(async () => {
    const _res: AdminApplicationsResponse | null = null;
    void _res;
    throw new Error('미구현');
  });
}
