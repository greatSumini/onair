// 날짜·시각 포맷 · 타임존(KST/UTC) 경계 계산 · 상대 시각 · 보관 만료/소요 시간 표시 공용 유틸.
import { tz } from '@date-fns/tz';
import {
  addDays,
  format,
  formatDistance,
  formatDistanceStrict,
  formatDuration as formatDateFnsDuration,
  intervalToDuration,
  isValid,
  startOfMonth,
} from 'date-fns';
import { millisecondsInMinute, millisecondsInSecond } from 'date-fns/constants';
import { ko } from 'date-fns/locale/ko';

export const KST_TIME_ZONE = 'Asia/Seoul';
export const UTC_TIME_ZONE = 'UTC';

const kst = tz(KST_TIME_ZONE);
const utc = tz(UTC_TIME_ZONE);

function safeDate(value: Date | number): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return isValid(d) ? d : null;
}

/** `<time dateTime={...}>`용 ISO-8601 문자열 */
export function toIsoString(ms: number): string {
  const d = safeDate(ms);
  return d ? d.toISOString() : '';
}

/** `yyyy.MM.dd` (예: `2026.12.01`) */
export function formatDate(ms: number): string {
  const d = safeDate(ms);
  return d ? format(d, 'yyyy.MM.dd') : '—';
}

/** `M/d` (예: `12/1`) */
export function formatShortDate(ms: number): string {
  const d = safeDate(ms);
  return d ? format(d, 'M/d') : '—';
}

/** `MM/dd HH:mm` 24시간제 (예: `12/01 23:15`) */
export function formatShortDateTime(ms: number): string {
  const d = safeDate(ms);
  return d ? format(d, 'MM/dd HH:mm') : '—';
}

/** `yyyy.MM.dd HH:mm` 24시간제 (예: `2026.12.01 23:15`) */
export function formatFullDateTime(ms: number): string {
  const d = safeDate(ms);
  return d ? format(d, 'yyyy.MM.dd HH:mm') : '—';
}

/** `yyyy.MM.dd HH:mm:ss` 24시간제 — 툴팁·로그용 */
export function formatFullDateTimeWithSeconds(ms: number): string {
  const d = safeDate(ms);
  return d ? format(d, 'yyyy.MM.dd HH:mm:ss') : '—';
}

/**
 * 한국어 상대 시각 (예: `방금 전`, `3분 전`, `2일 전`).
 * 클라이언트·서버 시계 오차(±1분 미만)로 `1분 미만 후`가 뜨는 일을 막기 위해 `방금 전`으로 보정한다.
 */
export function formatRelativeTime(ms: number, now: Date | number = Date.now()): string {
  const target = safeDate(ms);
  const base = safeDate(now);
  if (!target || !base) return '—';
  if (Math.abs(base.getTime() - target.getTime()) < millisecondsInMinute) {
    return '방금 전';
  }
  return formatDistance(target, base, { addSuffix: true, locale: ko });
}

/**
 * 한국어 소요 시간 (예: `1초 미만`, `42초`, `1분 18초`, `1시간 2분 5초`).
 * 합치기 작업 실행 시간 표시 등에 쓴다.
 */
export function formatElapsedKo(durationMs: number): string {
  if (!Number.isFinite(durationMs)) return '—';
  const clamped = Math.max(0, Math.round(durationMs));
  if (clamped < millisecondsInSecond) return '1초 미만';
  const duration = intervalToDuration({ start: 0, end: clamped });
  const text = formatDateFnsDuration(duration, {
    locale: ko,
    format: ['days', 'hours', 'minutes', 'seconds'],
  });
  return text || '1초 미만';
}

export interface RetentionInfo {
  expiresAtMs: number;
  /** `yyyy.MM.dd` 만료 예정일 */
  expiresDateLabel: string;
  /** `14일 남음`, `5시간 남음`, `보관 만료` */
  remainingLabel: string;
  expired: boolean;
}

/** 완성본 보관 만료 예정일 및 남은 기간 계산 */
export function getRetentionInfo(
  finishedAtMs: number,
  retentionDays: number,
  now: Date | number = Date.now(),
): RetentionInfo | null {
  const finished = safeDate(finishedAtMs);
  const base = safeDate(now);
  if (!finished || !base || !Number.isFinite(retentionDays) || retentionDays <= 0) return null;

  const expiresAt = addDays(finished, retentionDays);
  const expiresAtMs = expiresAt.getTime();
  const expiresDateLabel = format(expiresAt, 'yyyy.MM.dd');
  if (expiresAtMs <= base.getTime()) {
    return { expiresAtMs, expiresDateLabel, remainingLabel: '보관 만료', expired: true };
  }
  const remaining = formatDistanceStrict(expiresAt, base, { locale: ko });
  return {
    expiresAtMs,
    expiresDateLabel,
    remainingLabel: `${remaining} 남음`,
    expired: false,
  };
}

/** 회차 ID 접두사용 KST 날짜 (`yyMMdd`, 예: `261201`) */
export function formatEpisodeIdDate(date: Date | number = Date.now()): string {
  return format(date, 'yyMMdd', { in: kst });
}

/** 월간 회차 한도 집계 기준 시각 — 한국(KST) 기준 이번 달 1일 00:00:00.000의 epoch ms */
export function startOfCurrentMonthKstMs(now: Date | number = Date.now()): number {
  return startOfMonth(now, { in: kst }).getTime();
}

/** 파일·폴더명용 UTC ISO 타임스탬프 (`yyyy-MM-dd'T'HH-mm-ss`) */
export function formatIsoFileStamp(date: Date | number = Date.now()): string {
  return format(date, "yyyy-MM-dd'T'HH-mm-ss", { in: utc });
}
