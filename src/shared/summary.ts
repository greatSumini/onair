// take 하나의 요약 숫자(길이·최대 어긋남·용량). 결과 화면과 CLI가 같은 계산을 쓴다.
import type { Take, TrackMeta, TrackStatus } from './types';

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
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)}GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)}MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))}KB`;
}

/** 01:02:03 (1시간 미만이면 02:03) */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
