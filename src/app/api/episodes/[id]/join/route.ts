// POST /api/episodes/[id]/join — 입장. 서버가 participantId·업로드 토큰·LiveKit 입장권을 발급한다.
import { randomBytes } from 'node:crypto';
import { millisecondsInHour } from 'date-fns/constants';
import { AccessToken } from 'livekit-server-sdk';
import { loadEnv } from '@/server/env';
import { getEpisode, listParticipants, registerParticipant } from '@/server/episodes';
import { HttpError, assertSameOrigin, handle, json, readJson, resolveEpisodeRole } from '@/server/http';
import { getStorage } from '@/server/storage';
import { signParticipantToken, verifyParticipantToken } from '@/server/token';
import { isSafeId } from '@/shared/keys';
import type { JoinRequest, JoinResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

const PARTICIPANT_TOKEN_TTL_MS = 6 * millisecondsInHour;

/**
 * - 권한 확인(resolveEpisodeRole) → role·access. host 입장 시 assertSameOrigin 검사.
 * - displayName은 1~40자가 아니면 400. 회차가 없으면 404.
 * - 서버 발급 participantId: 유효한 participantToken(episodeId·role 일치)이 있으면 기존 seat 복구, 아니면 서버 생성.
 * - 정원(maxParticipants) 검사 후 registerParticipant, LiveKit AccessToken(metadata에 role 포함)과 participantToken 발급.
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

    const existingClaims = verifyParticipantToken(body?.participantToken);
    const participantId =
      existingClaims &&
      existingClaims.episodeId === id &&
      existingClaims.role === role &&
      isSafeId(existingClaims.participantId)
        ? existingClaims.participantId
        : `${role === 'host' ? 'h' : 'g'}_${randomBytes(6).toString('hex')}`;

    const env = loadEnv();
    const existing = await listParticipants(storage, id);
    const alreadySeated = existing.some((p) => p.id === participantId);
    const maxParticipants = access?.maxParticipants ?? env.beta.maxParticipants;
    if (!alreadySeated && existing.length >= maxParticipants) {
      throw new HttpError(403, '참가자 정원이 가득 찼습니다');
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

    return json<JoinResponse>({
      role,
      episode,
      participantId,
      participantToken,
      livekitUrl: env.livekit.url,
      livekitToken: await accessToken.toJwt(),
    });
  });
}
