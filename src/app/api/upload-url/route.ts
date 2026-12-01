// POST /api/upload-url — 조각·meta를 올릴 서명된 주소 발급. 본문은 브라우저가 저장소로 직접 올린다(이 서버를 거치지 않는다).
import { getEpisode } from '@/server/episodes';
import { HttpError, handle, json, readJson } from '@/server/http';
import { getStorage } from '@/server/storage';
import { verifyLinkToken } from '@/server/token';
import { isSafeId, itemKey } from '@/shared/keys';
import type { UploadItem, UploadUrlRequest, UploadUrlResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

const isUploadItem = (value: unknown): value is UploadItem =>
  value === 'meta' || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);

/**
 * - 토큰에서 회차 id를 얻는다(verifyLinkToken, 틀리면 403). 본문에 회차 id는 없다.
 * - participantId·takeId·trackId는 isSafeId, items는 1~50개이고 각각 'meta' 또는 0 이상 정수가 아니면 400.
 * - takeId가 그 회차의 takes에 없으면 404.
 * - 항목마다 itemKey로 경로를 만들고 storage.presignPut으로 주소를 받아 같은 순서로 돌려준다.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = await readJson<UploadUrlRequest>(request);
    const claims = verifyLinkToken(body?.token);
    if (!claims) throw new HttpError(403, '링크가 올바르지 않습니다');
    const { participantId, takeId, trackId, items } = body;
    if (!isSafeId(participantId) || !isSafeId(takeId) || !isSafeId(trackId)) {
      throw new HttpError(400, 'id 형식이 올바르지 않습니다');
    }
    if (!Array.isArray(items) || items.length < 1 || items.length > 50 || !items.every(isUploadItem)) {
      throw new HttpError(400, 'items는 1~50개의 조각 번호 또는 meta여야 합니다');
    }

    const storage = getStorage();
    const episode = await getEpisode(storage, claims.episodeId);
    if (!episode || !episode.takes.some((t) => t.id === takeId)) throw new HttpError(404, 'take가 없습니다');

    const urls = await Promise.all(
      items.map(async (item) => ({
        item,
        url: await storage.presignPut(itemKey(claims.episodeId, takeId, participantId, trackId, item)),
      })),
    );
    return json<UploadUrlResponse>({ urls });
  });
}
