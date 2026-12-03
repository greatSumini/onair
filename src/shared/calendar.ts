// 회차 일정을 캘린더에 넣는 링크·파일 만들기 (Google Calendar 일정 작성 URL · .ics). OAuth 없이 사용자가 직접 저장한다.
// 대시보드 · API(/api/v1) · MCP가 서버 service의 calendar 함수를 거쳐 이 한 곳만 쓴다.
import { z } from 'zod';

/** 몇 분짜리 일정인지 (기본 60분) */
export const CALENDAR_DEFAULT_MINUTES = 60;
export const CALENDAR_MIN_MINUTES = 15;
export const CALENDAR_MAX_MINUTES = 8 * 60;
/** 이보다 먼 일정은 받지 않는다 — 게스트 링크를 일정 끝까지 살려 두므로 링크 수명의 상한 */
export const CALENDAR_MAX_DAYS_AHEAD = 60;

export const calendarEventRequestSchema = z.object({
  startAt: z.iso.datetime({ offset: true, error: '시작 시각은 ISO-8601 형식으로 적어 주세요 (예: 2026-12-06T20:00:00+09:00)' }),
  durationMinutes: z
    .number({ error: `길이는 ${CALENDAR_MIN_MINUTES}~${CALENDAR_MAX_MINUTES}분으로 적어 주세요` })
    .int()
    .min(CALENDAR_MIN_MINUTES, `길이는 ${CALENDAR_MIN_MINUTES}~${CALENDAR_MAX_MINUTES}분으로 적어 주세요`)
    .max(CALENDAR_MAX_MINUTES, `길이는 ${CALENDAR_MIN_MINUTES}~${CALENDAR_MAX_MINUTES}분으로 적어 주세요`)
    .default(CALENDAR_DEFAULT_MINUTES),
});

export type CalendarEventRequest = z.input<typeof calendarEventRequestSchema>;

export interface CalendarEventInput {
  episodeId: string;
  title: string;
  guestUrl: string;
  startMs: number;
  endMs: number;
}

/** 일정 본문 — 게스트가 누를 링크만 넣는다(진행자 입장은 로그인 세션이라 링크가 필요 없다) */
export function calendarEventDescription(guestUrl: string): string {
  return [
    'OnAir 녹화실 입장 링크 (Chrome · 로그인·설치 없음)',
    guestUrl,
    '',
    '진행자는 onair.so 대시보드에서 입장합니다.',
  ].join('\n');
}

/** UTC `yyyyMMddTHHmmssZ` (Google Calendar `dates` · iCalendar 공용) */
export function toCalendarUtc(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Google Calendar 일정 작성 화면 주소 — 열면 제목·시간·본문이 채워진 채로 저장 버튼만 누르면 된다 */
export function googleCalendarUrl(event: CalendarEventInput): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${toCalendarUtc(event.startMs)}/${toCalendarUtc(event.endMs)}`,
    details: calendarEventDescription(event.guestUrl),
    location: event.guestUrl,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** iCalendar TEXT 값 이스케이프 (RFC 5545 3.3.11) */
function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** 한 줄이 75바이트를 넘으면 접는다 (RFC 5545 3.1, 한글 등 멀티바이트 글자를 자르지 않는다) */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // 이어지는 줄은 앞의 공백 1바이트를 뺀다
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** Apple 캘린더 · Outlook 등에서 여는 .ics 파일 본문 */
export function buildIcs(event: CalendarEventInput, nowMs = Date.now()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OnAir//onair.so//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.episodeId}-${event.startMs}@onair.so`,
    `DTSTAMP:${toCalendarUtc(nowMs)}`,
    `DTSTART:${toCalendarUtc(event.startMs)}`,
    `DTEND:${toCalendarUtc(event.endMs)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(calendarEventDescription(event.guestUrl))}`,
    `LOCATION:${escapeIcsText(event.guestUrl)}`,
    `URL:${event.guestUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
