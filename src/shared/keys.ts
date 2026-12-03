// 저장소(R2·로컬 폴더) 안의 경로 규칙. 경로를 문자열로 직접 조립하지 말고 여기 함수만 쓴다.
import type { TrackId, TrackKind, UploadItem } from './types';

export const episodeKey = (episodeId: string) => `episodes/${episodeId}/episode.json`;
export const episodeIndexPrefix = 'index/';
export const episodeIndexKey = (episodeId: string) => `index/${episodeId}.json`;
export const episodePrefix = (episodeId: string) => `episodes/${episodeId}/`;

export const participantsPrefix = (episodeId: string) => `episodes/${episodeId}/participants/`;
export const participantKey = (episodeId: string, participantId: string) =>
  `${participantsPrefix(episodeId)}${participantId}.json`;

export const takePrefix = (episodeId: string, takeId: string) => `episodes/${episodeId}/takes/${takeId}/`;
export const trackPrefix = (episodeId: string, takeId: string, participantId: string, trackId: TrackId) =>
  `${takePrefix(episodeId, takeId)}${participantId}/${trackId}/`;

export const chunkName = (seq: number) => `${String(seq).padStart(6, '0')}.bin`;
export const META_NAME = 'meta.json';

export function itemKey(
  episodeId: string,
  takeId: string,
  participantId: string,
  trackId: TrackId,
  item: UploadItem,
): string {
  const prefix = trackPrefix(episodeId, takeId, participantId, trackId);
  return item === 'meta' ? `${prefix}${META_NAME}` : `${prefix}${chunkName(item)}`;
}

export interface ParsedTrackKey {
  takeId: string;
  participantId: string;
  trackId: TrackId;
  item: UploadItem;
}

/** `episodes/{ep}/takes/{take}/{pid}/{track}/{000001.bin|meta.json}` → 부품. 다른 경로면 null */
export function parseTrackKey(key: string): ParsedTrackKey | null {
  const m = /^episodes\/[^/]+\/takes\/([^/]+)\/([^/]+)\/([^/]+)\/(meta\.json|(\d{6})\.bin)$/.exec(key);
  if (!m) return null;
  return {
    takeId: m[1],
    participantId: m[2],
    trackId: m[3],
    item: m[4] === META_NAME ? 'meta' : Number(m[5]),
  };
}

export const trackIdOf = (kind: TrackKind, index: number): TrackId => `${kind}-${String(index).padStart(2, '0')}`;
export const kindOfTrackId = (trackId: TrackId): TrackKind => trackId.split('-')[0] as TrackKind;
export const takeIdOf = (index: number) => `t${String(index).padStart(2, '0')}`;

/** 합치기 완성본 저장 경로(raw 녹화 prefix `episodes/`와 완전 분리해 clean 오삭제와 lifecycle 충돌을 막는다) */
export const resultsPrefix = (episodeId: string, takeId: string, jobId: string) =>
  `results/${episodeId}/${takeId}/${jobId}/`;
export const resultFileKey = (episodeId: string, takeId: string, jobId: string, relPath: string) =>
  `${resultsPrefix(episodeId, takeId, jobId)}${relPath.replace(/^\/+/, '')}`;
export const isResultKey = (key: string) => key.startsWith('results/');

const EPISODE_ID = /^\d{6}-[0-9a-f]{4}$/;
/** 회차 id 형식(`261201-a3f9`, src/server/episodes.ts의 newEpisodeId). 회차 페이지가 아무 주소나 받아 200을 내지 않게 거른다 */
export const isEpisodeId = (value: unknown): value is string => typeof value === 'string' && EPISODE_ID.test(value);

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** 경로에 넣어도 되는 id인지. API가 받은 participantId·takeId·trackId를 이걸로 거른다 */
export const isSafeId = (value: unknown): value is string => typeof value === 'string' && SAFE_ID.test(value);

const TRACK_ID = /^(mic|cam|screen)-(0[1-9]|[1-9]\d)$/;
/** 유효한 트랙 id 형식(`mic-01` ~ `screen-99`). 임의 문자열 trackId 남용을 막는다 */
export const isTrackId = (value: unknown): value is TrackId => typeof value === 'string' && TRACK_ID.test(value);
