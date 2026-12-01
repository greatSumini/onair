// take 하나의 요약 숫자(길이·최대 어긋남·용량). 결과 화면과 CLI가 같은 계산을 쓴다.
import { millisecondsInSecond, secondsInHour, secondsInMinute } from 'date-fns/constants';
import type { Take, TrackStatus } from './types';

export interface TakeSummary {
  /** stoppedAtMs − startAtMs. 아직 안 멈췄으면 null */
  durationMs: number | null;
  /** 마이크·카메라 트랙 중 각 사람의 첫 트랙(번호 01)의 |startedAtMs − take.startAtMs| 최댓값. meta가 없으면 null */
  maxSkewMs: number | null;
  totalBytes: number;
}

export function deriveTakeSummary(take: Take, tracks: TrackStatus[]): TakeSummary {
  const own = tracks.filter((t) => t.takeId === take.id);
  const skews = own
    .filter((t) => t.meta && t.meta.kind !== 'screen' && t.trackId.endsWith('-01'))
    .map((t) => Math.abs(t.meta!.startedAtMs - take.startAtMs));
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
