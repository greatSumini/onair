// 실시간 전사(STT) 공용 규약: 한도 계산, 문장 형식, 결과 파일(md·srt) 변환. 서버·브라우저·워커가 같이 쓴다.

/** 무료 전사 한도(회의 시간 기준, 회차 소유자 1명당 월) */
export const TRANSCRIPT_MONTHLY_SEC = 5 * 3600;
/** 한도를 넘긴 첫 회의에 더 허용하는 시간 */
export const TRANSCRIPT_OVERFLOW_SEC = 2 * 3600;
/** STT 세션 하나의 길이. 이 단위로 임시 토큰을 발급하고 사용 시간을 센다 */
export const STT_SESSION_SEC = 300;
/** 남은 시간이 이 비율 이하이면 경고한다 */
export const TRANSCRIPT_LOW_RATIO = 0.2;

/** STT 세션 발급 기록 한 줄(사용 시간 계산 재료) */
export interface SttSessionRecord {
  episodeId: string;
  startedAtMs: number;
  grantedSec: number;
}

export interface TranscriptUsage {
  /** 이번 달 쓴 시간(회차마다 겹치는 구간은 한 번만 센 회의 시간) */
  usedSec: number;
  limitSec: number;
  /** 한도를 처음 넘긴 회차. 아직 안 넘겼으면 null */
  overflowEpisodeId: string | null;
  /** 한도를 넘긴 뒤 그 회차에서 더 쓴 시간 */
  overflowUsedSec: number;
}

/**
 * 회차별로 세션 구간의 합집합을 더해 이번 달 사용 시간을 구한다(여러 사람이 동시에 전사해도 회의 시간으로 한 번만 센다).
 * 누적이 한도를 처음 넘긴 회차와, 넘긴 뒤 그 회차에서 더 쓴 시간도 함께 돌려준다.
 */
export function computeTranscriptUsage(
  sessions: SttSessionRecord[],
  limitSec = TRANSCRIPT_MONTHLY_SEC,
): TranscriptUsage {
  const sorted = [...sessions].sort((a, b) => a.startedAtMs - b.startedAtMs);
  const coveredUntil = new Map<string, number>();
  let usedMs = 0;
  const limitMs = limitSec * 1000;
  let overflowEpisodeId: string | null = null;
  let overflowUsedMs = 0;

  for (const s of sorted) {
    const end = s.startedAtMs + s.grantedSec * 1000;
    const from = Math.max(s.startedAtMs, coveredUntil.get(s.episodeId) ?? -Infinity);
    const added = Math.max(0, end - from);
    coveredUntil.set(s.episodeId, Math.max(end, coveredUntil.get(s.episodeId) ?? -Infinity));
    if (added === 0) continue;

    if (overflowEpisodeId === null && usedMs + added > limitMs) {
      overflowEpisodeId = s.episodeId;
      overflowUsedMs += usedMs + added - limitMs;
    } else if (overflowEpisodeId !== null && s.episodeId === overflowEpisodeId) {
      overflowUsedMs += added;
    }
    usedMs += added;
  }

  return {
    usedSec: Math.round(usedMs / 1000),
    limitSec,
    overflowEpisodeId,
    overflowUsedSec: Math.round(overflowUsedMs / 1000),
  };
}

export interface TranscriptQuota extends TranscriptUsage {
  /** 남은 시간이 20% 이하 */
  low: boolean;
}

export type SttTokenResult =
  | {
      ok: true;
      url: string;
      token: string;
      sessionSec: number;
      overflow: boolean;
      quota: TranscriptQuota;
    }
  | { ok: false; reason: 'quota_exceeded' | 'disabled'; quota: TranscriptQuota | null };

export type SttGrantDecision =
  | { allow: true; overflow: boolean }
  | { allow: false; reason: 'quota_exceeded' };

/**
 * 새 STT 세션을 내줄지 정한다(소프트 한도).
 * - 한도 안이면 허용
 * - 한도를 넘겼어도, 처음 넘긴 그 회차(또는 지금 회차가 처음 넘기는 회차)는 넘긴 뒤 2시간까지 허용
 * - 그 밖의 회차는 거절
 */
export function decideSttGrant(
  usage: TranscriptUsage,
  episodeId: string,
  overflowLimitSec = TRANSCRIPT_OVERFLOW_SEC,
): SttGrantDecision {
  if (usage.usedSec < usage.limitSec) return { allow: true, overflow: false };
  const overflowEpisode = usage.overflowEpisodeId ?? episodeId;
  if (overflowEpisode === episodeId && usage.overflowUsedSec < overflowLimitSec) {
    return { allow: true, overflow: true };
  }
  return { allow: false, reason: 'quota_exceeded' };
}

/** 확정된 전사 한 문장. 시각은 take 시작(녹화 0초) 기준 ms */
export interface TranscriptSegmentInput {
  startMs: number;
  endMs: number;
  text: string;
}

export interface TranscriptSegment extends TranscriptSegmentInput {
  participantId: string;
  speaker: string;
}

export const MAX_SEGMENT_TEXT = 2000;
export const MAX_SEGMENTS_PER_POST = 50;

/** 브라우저가 올린 문장 목록을 검증한다. 형식이 틀린 항목이 하나라도 있으면 null */
export function parseSegmentInputs(raw: unknown): TranscriptSegmentInput[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_SEGMENTS_PER_POST) return null;
  const out: TranscriptSegmentInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const { startMs, endMs, text } = item as Record<string, unknown>;
    if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs)) return null;
    if ((startMs as number) < 0 || (endMs as number) < (startMs as number)) return null;
    if (typeof text !== 'string') return null;
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > MAX_SEGMENT_TEXT) return null;
    out.push({ startMs: startMs as number, endMs: endMs as number, text: trimmed });
  }
  return out;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function clockText(ms: number, withMs: boolean): string {
  const total = Math.max(0, Math.floor(ms));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  return withMs ? `${pad(h)}:${pad(m)}:${pad(s)},${pad(total % 1000, 3)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** 사람이 읽고 에이전트가 넣기 좋은 마크다운 대본 */
export function transcriptToMarkdown(title: string, segments: TranscriptSegment[]): string {
  const lines = [`# ${title} 대본`, ''];
  for (const s of segments) lines.push(`[${clockText(s.startMs, false)}] **${s.speaker}**: ${s.text}`, '');
  return lines.join('\n');
}

/** 편집 도구에 바로 올리는 자막 파일 */
export function transcriptToSrt(segments: TranscriptSegment[]): string {
  return segments
    .map((s, i) => `${i + 1}\n${clockText(s.startMs, true)} --> ${clockText(Math.max(s.endMs, s.startMs + 500), true)}\n${s.speaker}: ${s.text}\n`)
    .join('\n');
}

/**
 * take 대본의 상태.
 * recording: 녹화 중 · processing: 녹화가 끝나 마지막 문장·요약을 마무리하는 중 · ready: 끝 · none: 이 take에는 대본이 없다
 */
export type TranscriptState = 'recording' | 'processing' | 'ready' | 'none';

/** API·MCP·웹훅이 같이 쓰는 대본 한 벌 */
export interface TranscriptView {
  episodeId: string;
  takeId: string;
  state: TranscriptState;
  /** 회의 후 요약(마크다운). 아직 없거나 요약을 못 했으면 null */
  summary: string | null;
  speakers: string[];
  segments: TranscriptSegment[];
  /** 사람이 읽는 대본 마크다운 */
  markdown: string;
  resultPageUrl: string;
}
