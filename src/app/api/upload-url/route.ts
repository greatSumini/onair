// POST /api/upload-url — 조각·meta를 올릴 서명된 주소 발급. 서버 발급 participantToken의 신원·회차 경로로만 허용한다.
import { getEpisode } from '@/server/episodes';
import { HttpError, handle, json, readJson } from '@/server/http';
import { getStorage } from '@/server/storage';
import { verifyParticipantToken } from '@/server/token';
import { isSafeId, isTrackId, itemKey } from '@/shared/keys';
import type { UploadItem, UploadUrlRequest, UploadUrlResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export const MAX_CHUNK_BYTES = 32 * 1024 * 1024;
export const MAX_META_BYTES = 64 * 1024;
export const TAKE_UPLOAD_GRACE_MS = 24 * 3600_000;

const isUploadItem = (value: unknown): value is UploadItem =>
  value === 'meta' || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);

/**
 * - verifyParticipantToken(body.participantToken) 필수 검증(실패 시 403).
 * - body.participantId가 토큰의 participantId와 다르면 403. 경로에는 항상 claims.episodeId·claims.participantId만 사용한다.
 * - takeId는 isSafeId, trackId는 isTrackId(`mic-01`~`screen-99`), items는 1~50개이고 각각 'meta' 또는 0 이상 정수가 아니면 400.
 * - additive `sizes` 맵이 주어지면 각 항목 크기를 검증(비정수/음수 400, meta 64KiB·조각 32MiB 초과 413). 없으면 구 클라이언트 호환 허용.
 * - episode와 takeId가 없으면 404. take 종료 24시간 초과 또는 조각 번호 상한 초과 시 409.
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

    const { takeId, trackId, items, sizes } = body;
    if (!isSafeId(takeId) || !isTrackId(trackId)) {
      throw new HttpError(400, 'id 형식이 올바르지 않습니다');
    }
    if (!Array.isArray(items) || items.length < 1 || items.length > 50 || !items.every(isUploadItem)) {
      throw new HttpError(400, 'items는 1~50개의 조각 번호 또는 meta여야 합니다');
    }

    const validatedSizes = new Map<string, number>();
    if (sizes !== undefined) {
      if (typeof sizes !== 'object' || sizes === null || Array.isArray(sizes)) {
        throw new HttpError(400, 'sizes 형식이 올바르지 않습니다');
      }
      for (const item of items) {
        const sizeKey = String(item);
        if (!Object.prototype.hasOwnProperty.call(sizes, sizeKey)) continue;
        const size = sizes[sizeKey];
        if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
          throw new HttpError(400, '파일 크기 형식이 올바르지 않습니다');
        }
        const limit = item === 'meta' ? MAX_META_BYTES : MAX_CHUNK_BYTES;
        if (size > limit) {
          throw new HttpError(413, item === 'meta' ? '메타 파일 크기가 제한을 초과했습니다' : '조각 파일 크기가 제한을 초과했습니다');
        }
        validatedSizes.set(sizeKey, size);
      }
    }

    const storage = getStorage();
    const episode = await getEpisode(storage, claims.episodeId);
    const take = episode?.takes.find((t) => t.id === takeId);
    if (!take) throw new HttpError(404, 'take가 없습니다');

    const nowMs = Date.now();
    if (take.stoppedAtMs !== null && nowMs - take.stoppedAtMs > TAKE_UPLOAD_GRACE_MS) {
      throw new HttpError(409, '녹화 종료 후 업로드 가능 시간이 지났습니다');
    }

    const elapsedMs = Math.max(0, (take.stoppedAtMs ?? nowMs) - take.startAtMs);
    const maxSeq = Math.ceil(elapsedMs / 4000) + 15;
    for (const item of items) {
      if (typeof item === 'number' && item > maxSeq) {
        throw new HttpError(409, '허용 범위를 벗어난 조각 번호입니다');
      }
    }

    const urls = await Promise.all(
      items.map(async (item) => {
        const size = validatedSizes.get(String(item));
        return {
          item,
          url: await storage.presignPut(
            itemKey(claims.episodeId, takeId, claims.participantId, trackId, item),
            size !== undefined ? { contentLength: size } : undefined,
          ),
        };
      }),
    );
    return json<UploadUrlResponse>({ urls });
  });
}
