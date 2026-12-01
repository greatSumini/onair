// GET /api/dev-download?key=…&sig=… — 로컬 폴더 저장소 전용 스트리밍 다운로드. R2에서는 Presigned GET URL로 직접 받으므로 404.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { loadEnv } from '@/server/env';
import { HttpError, handle } from '@/server/http';
import { contentDisposition, contentTypeOf, getStorage, resolveLocalStoragePath } from '@/server/storage';
import { safeEqual, signDevDownload } from '@/server/token';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const storage = getStorage();
    const env = loadEnv();
    if (storage.kind !== 'local' || env.storage.kind !== 'local') {
      throw new HttpError(404, '없는 주소입니다');
    }

    const query = new URL(request.url).searchParams;
    const key = query.get('key') ?? '';
    const sig = query.get('sig') ?? '';
    const name = query.get('name');

    if (!key || !safeEqual(signDevDownload(key), sig)) {
      throw new HttpError(403, '다운로드 서명이 올바르지 않습니다');
    }

    let fullPath: string;
    try {
      fullPath = resolveLocalStoragePath(env.storage.dir, key);
    } catch {
      throw new HttpError(403, '잘못된 파일 경로입니다');
    }

    const info = await stat(fullPath).catch(() => null);
    if (!info || !info.isFile()) {
      throw new HttpError(404, '파일이 없습니다');
    }

    const stream = createReadStream(fullPath);
    const webStream = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;

    const headers = new Headers({
      'content-type': contentTypeOf(fullPath),
      'content-length': String(info.size),
      'cache-control': 'no-store',
    });
    const cleanName = name?.trim();
    if (cleanName) {
      headers.set('content-disposition', contentDisposition(cleanName));
    }

    return new Response(webStream, { status: 200, headers });
  });
}
