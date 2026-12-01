// take 하나의 요약 숫자(길이·최대 어긋남·용량)·참가자×트랙 표·표시 포맷. 결과 화면·대시보드·CLI가 같은 계산을 쓴다.
import { millisecondsInSecond, secondsInHour, secondsInMinute } from 'date-fns/constants';
import { formatFullDateTime } from './date';
import type { EpisodeStatus, Take, TrackKind, TrackMeta, TrackStatus } from './types';

export interface TakeSummary {
  /** stoppedAtMs − startAtMs. 아직 안 멈췄으면 null */
  durationMs: number | null;
  /** 각 사람·종류(mic/cam)의 가장 이른 유효 meta 기준 |startedAtMs − take.startAtMs| 최댓값. meta가 없으면 null */
  maxSkewMs: number | null;
  totalBytes: number;
}

/** 해당 take·participant·kind의 유효한 meta 중 startedAtMs가 가장 이른 meta(동점이면 trackId 사전순) */
export function earliestTrackMeta(
  tracks: TrackStatus[],
  takeId: string,
  participantId: string,
  kind: 'mic' | 'cam',
): TrackMeta | null {
  let best: TrackMeta | null = null;
  for (const track of tracks) {
    if (track.takeId !== takeId || track.participantId !== participantId) continue;
    const meta = track.meta;
    if (!meta || meta.kind !== kind || !Number.isFinite(meta.startedAtMs)) continue;
    if (
      !best ||
      meta.startedAtMs < best.startedAtMs ||
      (meta.startedAtMs === best.startedAtMs && meta.trackId < best.trackId)
    ) {
      best = meta;
    }
  }
  return best;
}

/** 참가자 1명의 녹화 시작 어긋남(ms). mic 우선, 없으면 cam의 가장 이른 유효 meta 기준 */
export function participantSkewMs(take: Take, tracks: TrackStatus[], participantId: string): number | null {
  const meta =
    earliestTrackMeta(tracks, take.id, participantId, 'mic') ??
    earliestTrackMeta(tracks, take.id, participantId, 'cam');
  return meta ? meta.startedAtMs - take.startAtMs : null;
}

export function deriveTakeSummary(take: Take, tracks: TrackStatus[]): TakeSummary {
  const own = tracks.filter((t) => t.takeId === take.id);
  const participantIds = new Set(own.map((t) => t.participantId));
  const skews: number[] = [];
  for (const participantId of participantIds) {
    for (const kind of ['mic', 'cam'] as const) {
      const meta = earliestTrackMeta(own, take.id, participantId, kind);
      if (meta) skews.push(Math.abs(meta.startedAtMs - take.startAtMs));
    }
  }
  return {
    durationMs: take.stoppedAtMs === null ? null : take.stoppedAtMs - take.startAtMs,
    maxSkewMs: skews.length ? Math.max(...skews) : null,
    totalBytes: own.reduce((sum, t) => sum + t.bytes, 0),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0KB';
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)}GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)}MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))}KB`;
}

/** 초 단위 길이를 `HH:MM:SS` 또는 `MM:SS` 타임코드로 포맷한다 */
export function formatTimecodeSeconds(totalSeconds: number, options?: { alwaysShowHours?: boolean }): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(total / secondsInHour);
  const m = Math.floor((total % secondsInHour) / secondsInMinute);
  const s = total % secondsInMinute;
  const pad = (n: number) => String(n).padStart(2, '0');
  return options?.alwaysShowHours || h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 01:02:03 (1시간 미만이면 02:03) */
export function formatDuration(ms: number): string {
  return formatTimecodeSeconds(ms / millisecondsInSecond);
}

/** `2026.12.01 23:05` 형식(로컬 시계) */
export function formatDateTime(ms: number): string {
  return formatFullDateTime(ms);
}

export type TrackCellState = 'done' | 'uploading' | 'broken';

export interface TakeRowCell {
  state: TrackCellState;
  pieces: number;
  chunks: number;
  bytes: number;
}

export interface TakeRow {
  participantId: string;
  name: string;
  skewMs: number | null;
  cells: Partial<Record<TrackKind, TakeRowCell>>;
}

/** 정지 직후에는 마지막 조각·meta가 아직 올라오는 중이다. 이 시간이 지나도 meta가 없으면 끊김으로 본다 */
export const STOP_GRACE_MS = 30_000;
const CELL_STATE_RANK: Record<TrackCellState, number> = { done: 0, uploading: 1, broken: 2 };

export function trackCellState(track: TrackStatus, take: Take, serverNowMs: number): TrackCellState {
  const chunkCount = track.meta?.chunkCount ?? null;
  if (chunkCount !== null && track.uploadedChunks >= chunkCount) return 'done';
  if (chunkCount === null && take.stoppedAtMs !== null && serverNowMs - take.stoppedAtMs > STOP_GRACE_MS) {
    return 'broken';
  }
  return 'uploading';
}

/** 결과 화면의 참가자 × 트랙 종류(mic/cam/screen) 요약 표를 계산한다 */
export function buildTakeRows(status: EpisodeStatus, take: Take): TakeRow[] {
  const names = new Map(status.participants.map((p) => [p.id, p.displayName]));
  const order = new Map(status.participants.map((p, i) => [p.id, i]));
  const rows = new Map<string, TakeRow>();

  for (const track of status.tracks) {
    if (track.takeId !== take.id) continue;
    let row = rows.get(track.participantId);
    if (!row) {
      row = {
        participantId: track.participantId,
        name: names.get(track.participantId) ?? track.participantId,
        skewMs: null,
        cells: {},
      };
      rows.set(track.participantId, row);
    }
    const kind: TrackKind = track.meta?.kind ?? (track.trackId.split('-')[0] as TrackKind);
    const state = trackCellState(track, take, status.serverNowMs);
    const prev = row.cells[kind];
    row.cells[kind] = prev
      ? {
          state: CELL_STATE_RANK[state] > CELL_STATE_RANK[prev.state] ? state : prev.state,
          pieces: prev.pieces + 1,
          chunks: prev.chunks + track.uploadedChunks,
          bytes: prev.bytes + track.bytes,
        }
      : { state, pieces: 1, chunks: track.uploadedChunks, bytes: track.bytes };
  }

  for (const row of rows.values()) {
    row.skewMs = participantSkewMs(take, status.tracks, row.participantId);
  }

  return [...rows.values()].sort(
    (a, b) => (order.get(a.participantId) ?? Infinity) - (order.get(b.participantId) ?? Infinity),
  );
}
