// GET /api/dev-download?key=…&sig=… — 로컬 폴더 저장소 전용 스트리밍 다운로드. R2에서는 Presigned GET URL로 직접 받으므로 404.
import { timingSafeEqual } from 'node:crypto';
import { HttpError, handle } from '@/server/http';
import { getStorage } from '@/server/storage';
import { signDevDownload } from '@/server/token';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request): Promise<Response> {
  void timingSafeEqual;
  void HttpError;
  void getStorage;
  void signDevDownload;
  return handle(async () => {
    throw new Error('미구현');
  });
}
