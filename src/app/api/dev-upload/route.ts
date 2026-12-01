// PUT /api/dev-upload?key=…&sig=… — 로컬 폴더 저장소일 때만 쓰는 업로드 받이. R2에서는 브라우저가 R2로 직접 올리므로 쓰이지 않는다.
import { timingSafeEqual } from 'node:crypto';
import { HttpError, handle, json } from '@/server/http';
import { getStorage } from '@/server/storage';
import { signDevUpload } from '@/server/token';

export const dynamic = 'force-dynamic';

/**
 * 저장소가 local이 아니면 404. sig가 signDevUpload(key)와 다르면 403(timingSafeEqual).
 * 본문 전체를 storage.putBytes(key, …)로 쓰고 { ok: true }.
 */
export async function PUT(request: Request): Promise<Response> {
  return handle(async () => {
    const storage = getStorage();
    if (storage.kind !== 'local') throw new HttpError(404, '없는 주소입니다');
    const query = new URL(request.url).searchParams;
    const key = query.get('key') ?? '';
    const expected = Buffer.from(signDevUpload(key));
    const given = Buffer.from(query.get('sig') ?? '');
    if (!key || expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new HttpError(403, '업로드 서명이 올바르지 않습니다');
    }
    await storage.putBytes(key, new Uint8Array(await request.arrayBuffer()));
    return json({ ok: true });
  });
}
