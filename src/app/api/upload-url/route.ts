// POST /api/upload-url — 조각·meta를 올릴 서명된 주소 발급. 본문은 브라우저가 저장소로 직접 올린다(이 서버를 거치지 않는다).
import { getEpisode } from '@/server/episodes';
import { HttpError, handle, json, readJson, requireLink } from '@/server/http';
import { getStorage } from '@/server/storage';
import { verifyLinkToken } from '@/server/token';
import { isSafeId, itemKey } from '@/shared/keys';
import type { UploadUrlRequest, UploadUrlResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/**
 * - 토큰에서 회차 id를 얻는다(verifyLinkToken, 틀리면 403). 본문에 회차 id는 없다.
 * - participantId·takeId·trackId는 isSafeId, items는 1~50개이고 각각 'meta' 또는 0 이상 정수가 아니면 400.
 * - takeId가 그 회차의 takes에 없으면 404.
 * - 항목마다 itemKey로 경로를 만들고 storage.presignPut으로 주소를 받아 같은 순서로 돌려준다.
 */
export async function POST(request: Request): Promise<Response> {
  void [getEpisode, HttpError, handle, json<UploadUrlResponse>, readJson<UploadUrlRequest>, requireLink, getStorage, verifyLinkToken, isSafeId, itemKey, request];
  throw new Error('미구현');
}
