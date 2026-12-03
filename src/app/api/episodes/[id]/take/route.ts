// POST /api/episodes/[id]/take — 녹화 시작·정지(정지하면 자동 합치기 예약). 승인된 회차 소유자 세션만 허용(레거시 회차는 기존 host 토큰 fallback).
import { after } from 'next/server';
import { trackServerEvent } from '@/server/analytics';
import { scheduleAutoAssemble } from '@/server/auto-assemble';
import { getEpisodeAccess } from '@/server/db';
import { notifyOps } from '@/server/ops-alert';
import { getEpisode, startTake, stopTake } from '@/server/episodes';
import { HttpError, assertSameOrigin, handle, json, readJson, requireEpisodeOwner, requireHost } from '@/server/http';
import { getStorage } from '@/server/storage';
import { finalizeTranscriptAfterStop } from '@/server/transcripts';
import { isSafeId } from '@/shared/keys';
import type { TakeRequest, TakeResponse, User } from '@/shared/types';

export const dynamic = 'force-dynamic';
// 녹화를 멈춘 뒤 대본 마무리(마지막 문장 대기 20초 + 요약 + 웹훅·메일)를 응답 뒤에 돌린다
export const maxDuration = 180;

/** action 'start' → startTake, 'stop' → stopTake(멈출 take가 없으면 409). 회차가 없으면 404, action이 다르면 400 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    const body = await readJson<TakeRequest>(request);

    const access = await getEpisodeAccess(id);
    let owner: User | null = null;
    if (access) {
      owner = (await requireEpisodeOwner(request, id)).user;
    } else {
      requireHost(body?.token, id);
    }

    if (body?.action !== 'start' && body?.action !== 'stop') {
      throw new HttpError(400, 'action은 start 또는 stop이어야 합니다');
    }

    const storage = getStorage();
    const result = body.action === 'start' ? await startTake(storage, id) : await stopTake(storage, id);
    if (!result) {
      // startTake는 회차가 없을 때만 null. stopTake는 회차가 없거나 take가 하나도 없을 때 null
      if (body.action === 'start' || !(await getEpisode(storage, id))) throw new HttpError(404, '회차가 없습니다');
      throw new HttpError(409, '멈출 녹화가 없습니다');
    }
    const { changed, ...response } = result;
    if (owner) {
      const ownerId = owner.id;
      const { episode, take } = response;
      if (body.action === 'start') {
        trackServerEvent(ownerId, 'recording_started', { episode_id: id });
        if (changed) notifyOps({ kind: 'recording_started', user: owner, episodeId: id, episodeName: episode.name, takeId: take.id });
      } else {
        if (take.stoppedAtMs !== null) {
          // 업로드가 끝나면 워커가 자동으로 합친다. 예약 실패가 녹화 정지를 막지 않게 한다
          await scheduleAutoAssemble({ episodeId: id, takeId: take.id, ownerId, stoppedAtMs: take.stoppedAtMs }).catch(
            (error: unknown) => console.warn('[auto-assemble] 예약 실패:', error instanceof Error ? error.message : error),
          );
        }
        const durationMs = take.stoppedAtMs === null ? null : Math.max(0, take.stoppedAtMs - take.startAtMs);
        trackServerEvent(ownerId, 'recording_stopped', { episode_id: id, take_id: take.id, duration_ms: durationMs });
        if (changed) {
          notifyOps({ kind: 'recording_stopped', user: owner, episodeId: id, episodeName: episode.name, takeId: take.id, durationMs });
        }
        after(() => finalizeTranscriptAfterStop(id, take.id).catch((error) => console.error('[transcript] 마무리 실패', error)));
      }
    }
    return json<TakeResponse>(response);
  });
}
