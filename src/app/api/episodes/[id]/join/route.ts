// POST /api/episodes/[id]/join — 입장. 참가자를 기록하고 LiveKit 입장권을 발급한다.
import { AccessToken } from 'livekit-server-sdk';
import { loadEnv } from '@/server/env';
import { getEpisode, registerParticipant } from '@/server/episodes';
import { HttpError, handle, json, readJson, requireLink } from '@/server/http';
import { getStorage } from '@/server/storage';
import { isSafeId } from '@/shared/keys';
import type { JoinRequest, JoinResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/**
 * - 토큰 확인(requireLink) → 역할. participantId는 isSafeId, displayName은 1~40자가 아니면 400. 회차가 없으면 404.
 * - registerParticipant로 기록.
 * - LiveKit AccessToken: identity=participantId, name=displayName, ttl 6시간,
 *   grant { roomJoin, room: 회차 id, canPublish, canSubscribe, canPublishData }.
 * - livekitUrl은 loadEnv().livekit.url.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    const body = await readJson<JoinRequest>(request);
    const { role } = requireLink(body?.token, id);
    if (!isSafeId(body.participantId)) throw new HttpError(400, '참가자 id가 올바르지 않습니다');
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!displayName || displayName.length > 40) throw new HttpError(400, '이름은 1~40자로 적어 주세요');

    const storage = getStorage();
    const episode = await getEpisode(storage, id);
    if (!episode) throw new HttpError(404, '회차가 없습니다');
    await registerParticipant(storage, id, { id: body.participantId, displayName, role });

    const { livekit } = loadEnv();
    const accessToken = new AccessToken(livekit.apiKey, livekit.apiSecret, {
      identity: body.participantId,
      name: displayName,
      ttl: '6h',
    });
    accessToken.addGrant({ roomJoin: true, room: id, canPublish: true, canSubscribe: true, canPublishData: true });

    return json<JoinResponse>({
      role,
      episode,
      participantId: body.participantId ?? '',
      participantToken: '',
      livekitUrl: livekit.url,
      livekitToken: await accessToken.toJwt(),
    });
  });
}
