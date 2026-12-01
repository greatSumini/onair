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
  void [AccessToken, loadEnv, getEpisode, registerParticipant, HttpError, handle, json<JoinResponse>, readJson<JoinRequest>, requireLink, getStorage, isSafeId, request, context];
  throw new Error('미구현');
}
