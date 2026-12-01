// GET /api/time — 서버 시각. 브라우저가 시계 차이를 재는 데 쓴다. 최대한 가볍게 답한다.
import { json } from '@/server/http';
import type { TimeResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/** { nowMs: Date.now() } */
export async function GET(): Promise<Response> {
  void json<TimeResponse>;
  throw new Error('미구현');
}
