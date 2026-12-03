// POST /api/episodes/[id]/join — 입장. 서버가 participantId·업로드 토큰·LiveKit 입장권을 발급한다.
import { randomBytes } from 'node:crypto';
import { millisecondsInHour } from 'date-fns/constants';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { loadEnv } from '@/server/env';
import { getEpisode, listParticipants, registerParticipant } from '@/server/episodes';
import { HttpError, assertSameOrigin, handle, json, readJson, resolveEpisodeRole } from '@/server/http';
import { guestOriginCookie } from '@/server/guest-origin';
import { getStorage } from '@/server/storage';
import {
  signParticipantToken,
  verifyParticipantToken,
  verifyParticipantTokenForRecovery,
} from '@/server/token';
import { isSafeId } from '@/shared/keys';
import type { JoinRequest, JoinResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

const PARTICIPANT_TOKEN_TTL_MS = 6 * millisecondsInHour;

function isRoomNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { status?: unknown; code?: unknown; message?: unknown };
  if (err.status === 404 || err.code === 'not_found') return true;
  if (typeof err.message === 'string' && /not_found|room.*not.*found|does not exist/i.test(err.message)) {
    return true;
  }
  return false;
}

/** LiveKit 현재 접속자 목록에서 자기 자신을 제외한 인원 수를 조회한다. 방이 없으면 0, API 실패 시 null(저장소 폴백) */
async function countOtherActiveLiveKitParticipants(
  livekit: { url: string; apiKey: string; apiSecret: string },
  roomId: string,
  selfParticipantId: string,
): Promise<number | null> {
  const httpHost = livekit.url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  // requestTimeout: 3초로 LiveKit Cloud 지역 failover 재시도를 차단해 입장 지연을 막는다
  const roomService = new RoomServiceClient(httpHost, livekit.apiKey, livekit.apiSecret, { requestTimeout: 3 });
  try {
    const active = await roomService.listParticipants(roomId);
    const others = active.filter((p) => p.identity !== selfParticipantId);
    return others.length;
  } catch (error) {
    if (isRoomNotFoundError(error)) return 0;
    console.warn(
      '[join] LiveKit 현재 접속자 조회 실패, 저장소 참가자 목록 기준으로 폴백합니다:',
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

/**
 * - 권한 확인(resolveEpisodeRole) → role·access. host 입장 시 assertSameOrigin 검사.
 * - displayName은 1~40자가 아니면 400. 회차가 없으면 404.
 * - 서버 발급 participantId: 유효한 participantToken(또는 만료 후 7일 이내 서명 유효 토큰)이 있으면 기존 seat 복구, 아니면 서버 생성.
 * - LiveKit 현재 접속자 수(실패 시 저장소 목록 폴백) 기반 정원 검사 후 registerParticipant, LiveKit AccessToken과 새 6h participantToken 발급.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    const body = await readJson<JoinRequest>(request);
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
    if (!displayName || displayName.length > 40) throw new HttpError(400, '이름은 1~40자로 적어 주세요');

    const { role, access } = await resolveEpisodeRole(request, id, body?.token);
    if (role === 'host') assertSameOrigin(request);

    const storage = getStorage();
    const episode = await getEpisode(storage, id);
    if (!episode) throw new HttpError(404, '회차가 없습니다');

    const existingClaims =
      verifyParticipantToken(body?.participantToken) ?? verifyParticipantTokenForRecovery(body?.participantToken);
    const participantId =
      existingClaims &&
      existingClaims.episodeId === id &&
      existingClaims.role === role &&
      isSafeId(existingClaims.participantId)
        ? existingClaims.participantId
        : `${role === 'host' ? 'h' : 'g'}_${randomBytes(6).toString('hex')}`;

    const env = loadEnv();
    const maxParticipants = access?.maxParticipants ?? env.beta.maxParticipants;
    const otherActiveCount = await countOtherActiveLiveKitParticipants(env.livekit, id, participantId);
    if (otherActiveCount !== null) {
      if (otherActiveCount >= maxParticipants) {
        throw new HttpError(403, '참가자 정원이 가득 찼습니다');
      }
    } else {
      const existing = await listParticipants(storage, id);
      const alreadySeated = existing.some((p) => p.id === participantId);
      if (!alreadySeated && existing.length >= maxParticipants) {
        throw new HttpError(403, '참가자 정원이 가득 찼습니다');
      }
    }

    await registerParticipant(storage, id, { id: participantId, displayName, role });

    const accessToken = new AccessToken(env.livekit.apiKey, env.livekit.apiSecret, {
      identity: participantId,
      name: displayName,
      ttl: env.beta.livekitTokenTtl,
      metadata: JSON.stringify({ role }),
    });
    accessToken.addGrant({ roomJoin: true, room: id, canPublish: true, canSubscribe: true, canPublishData: true });

    const participantToken = signParticipantToken({
      episodeId: id,
      participantId,
      role,
      expMs: Date.now() + PARTICIPANT_TOKEN_TTL_MS,
    });

    // 게스트 첫 참여를 쿠키에 남긴다 — 같은 브라우저로 가입하면 콜백이 계정에 잇는다(OKR O2, guest-origin.ts)
    const originCookie =
      role === 'guest' ? guestOriginCookie(request, { episodeId: id, participantId, joinedAtMs: Date.now() }) : null;

    return json<JoinResponse>(
      {
        role,
        episode,
        participantId,
        participantToken,
        livekitUrl: env.livekit.url,
        livekitToken: await accessToken.toJwt(),
      },
      200,
      originCookie ? { 'set-cookie': originCookie } : undefined,
    );
  });
}
