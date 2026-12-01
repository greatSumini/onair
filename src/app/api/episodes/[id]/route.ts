// GET /api/episodes/[id]?t=토큰 — 회차 현황(take·참가자·트랙별 업로드 수). 녹화 중 늦게 들어온 사람과 결과 화면이 쓴다.
import { getEpisode, listParticipants, listTrackStatus } from '@/server/episodes';
import { HttpError, handle, json, requireLink } from '@/server/http';
import { getStorage } from '@/server/storage';
import type { EpisodeStatus } from '@/shared/types';

export const dynamic = 'force-dynamic';

/**
 * 토큰을 requireLink로 확인(진행자·게스트 모두 가능). 회차가 없으면 404.
 * 쿼리 `light=1`이면 tracks를 빈 배열로 돌려준다(목록 조회가 무거워 녹화실의 주기 조회는 이쪽을 쓴다).
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  void [getEpisode, listParticipants, listTrackStatus, HttpError, handle, json<EpisodeStatus>, requireLink, getStorage, request, context];
  throw new Error('미구현');
}
