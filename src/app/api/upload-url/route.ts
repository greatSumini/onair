// POST /api/upload-url — 조각·meta를 올릴 서명된 주소 발급. 서버 발급 participantToken의 신원·회차 경로로만 허용한다.
import { getEpisode } from '@/server/episodes';
import { HttpError, handle, json, readJson } from '@/server/http';
import { getStorage } from '@/server/storage';
import { verifyParticipantToken } from '@/server/token';
import { isSafeId, itemKey } from '@/shared/keys';
import type { UploadItem, UploadUrlRequest, UploadUrlResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

const isUploadItem = (value: unknown): value is UploadItem =>
  value === 'meta' || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);

/**
 * - verifyParticipantToken(body.participantToken) 필수 검증(실패 시 403).
 * - body.participantId가 토큰의 participantId와 다르면 403. 경로에는 항상 claims.episodeId·claims.participantId만 사용한다.
 * - takeId·trackId는 isSafeId, items는 1~50개이고 각각 'meta' 또는 0 이상 정수가 아니면 400.
 * - episode와 takeId가 없으면 404.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const body = await readJson<UploadUrlRequest>(request);
    const claims = verifyParticipantToken(body?.participantToken);
    if (!claims || !isSafeId(claims.episodeId) || !isSafeId(claims.participantId)) {
      throw new HttpError(403, '참가자 업로드 인증이 유효하지 않습니다');
    }
    if (body.participantId !== undefined && body.participantId !== claims.participantId) {
      throw new HttpError(403, '다른 참가자의 트랙에는 업로드할 수 없습니다');
    }

    const { takeId, trackId, items } = body;
    if (!isSafeId(takeId) || !isSafeId(trackId)) {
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
        url: await storage.presignPut(itemKey(claims.episodeId, takeId, claims.participantId, trackId, item)),
      })),
    );
    return json<UploadUrlResponse>({ urls });
  });
}
