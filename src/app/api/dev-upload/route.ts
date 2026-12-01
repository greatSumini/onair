// PUT /api/dev-upload?key=…&sig=… — 로컬 폴더 저장소일 때만 쓰는 업로드 받이. R2에서는 브라우저가 R2로 직접 올리므로 쓰이지 않는다.
import { HttpError, handle, json } from '@/server/http';
import { getStorage } from '@/server/storage';
import { safeEqual, signDevUpload } from '@/server/token';

export const dynamic = 'force-dynamic';

const MAX_DEV_META_BYTES = 64 * 1024;
const MAX_DEV_CHUNK_BYTES = 32 * 1024 * 1024;

async function readBodyWithLimit(request: Request, maxBytes: number): Promise<Uint8Array> {
  const headerLen = request.headers.get('content-length');
  if (headerLen !== null) {
    const declared = Number(headerLen);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new HttpError(413, '업로드 파일 크기가 제한을 초과했습니다');
    }
  }
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new HttpError(413, '업로드 파일 크기가 제한을 초과했습니다');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * 저장소가 local이 아니면 404. sig가 signDevUpload(key)와 다르면 403(safeEqual).
 * 본문 스트림 크기가 제한(meta.json 64KiB · 그 외 32MiB)을 넘으면 즉시 413 반환.
 */
export async function PUT(request: Request): Promise<Response> {
  return handle(async () => {
    const storage = getStorage();
    if (storage.kind !== 'local') throw new HttpError(404, '없는 주소입니다');
    const query = new URL(request.url).searchParams;
    const key = query.get('key') ?? '';
    const sig = query.get('sig') ?? '';
    if (!key || !safeEqual(signDevUpload(key), sig)) {
      throw new HttpError(403, '업로드 서명이 올바르지 않습니다');
    }
    const maxBytes = key === 'meta.json' || key.endsWith('/meta.json') ? MAX_DEV_META_BYTES : MAX_DEV_CHUNK_BYTES;
    const bytes = await readBodyWithLimit(request, maxBytes);
    await storage.putBytes(key, bytes);
    return json({ ok: true });
  });
}
