// GET /api/admin/users — 운영자 전용 유저 목록 및 최근 합치기 작업 조회.
import { listUsers } from '@/server/db';
import { handle, json, requireAdminUser } from '@/server/http';
import { listRecentAssembleJobs } from '@/server/jobs';
import type { AdminUsersResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    await requireAdminUser(request);
    const [users, recentJobs] = await Promise.all([listUsers(), listRecentAssembleJobs(30)]);
    return json<AdminUsersResponse>({ users, recentJobs });
  });
}
