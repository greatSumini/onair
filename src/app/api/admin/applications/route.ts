// GET /api/admin/applications — 운영자 전용 베타 신청 목록 및 최근 합치기 작업 조회.
import { listUsersWithApplications } from '@/server/db';
import { handle, json, requireAdminUser } from '@/server/http';
import { listRecentAssembleJobs } from '@/server/jobs';
import type { AdminApplicationsResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    await requireAdminUser(request);
    const [applications, recentJobs] = await Promise.all([
      listUsersWithApplications(),
      listRecentAssembleJobs(30),
    ]);
    return json<AdminApplicationsResponse>({ applications, recentJobs });
  });
}
