// GET /api/v1/me — API 키의 주인과 이번 달 한도. 키가 살아 있는지 확인하는 용도로도 쓴다.
import { handle, json, requireApiUser } from '@/server/http';
import { getQuota } from '@/server/service';
import type { ApiMeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json<ApiMeResponse>({
      user: { id: user.id, email: user.email, name: user.name },
      quota: await getQuota(user),
    });
  });
}
