// POST/GET /api/episodes/[id]/assemble — 회차 소유자의 합치기 작업 등록(멱등) · 상태 및 완성본 Presigned GET URL 조회.
import { getEpisode } from '@/server/episodes';
import { loadEnv } from '@/server/env';
import { HttpError, assertSameOrigin, handle, json, readJson, requireEpisodeOwner } from '@/server/http';
import { enqueueAssembleJob, getLatestAssembleJob, getQueuePosition } from '@/server/jobs';
import { getStorage } from '@/server/storage';
import { isSafeId } from '@/shared/keys';
import type { AssembleRequest, AssembleStatusResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  _context: { params: Promise<{ id: string }> },
): Promise<Response> {
  void getEpisode;
  void loadEnv;
  void HttpError;
  void json;
  void requireEpisodeOwner;
  void getLatestAssembleJob;
  void getQueuePosition;
  void getStorage;
  void isSafeId;
  return handle(async () => {
    const _res: AssembleStatusResponse | null = null;
    void _res;
    throw new Error('미구현');
  });
}

export async function POST(
  _request: Request,
  _context: { params: Promise<{ id: string }> },
): Promise<Response> {
  void assertSameOrigin;
  void readJson;
  void enqueueAssembleJob;
  return handle(async () => {
    const _req: AssembleRequest | null = null;
    void _req;
    throw new Error('미구현');
  });
}
