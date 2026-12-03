import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildIcs, calendarEventRequestSchema, googleCalendarUrl, toCalendarUtc, type CalendarEventInput } from './calendar';

const event: CalendarEventInput = {
  episodeId: '261206-k3f9',
  title: 'EP03 · AI 커닝페이퍼, 조명근; 녹화',
  guestUrl: 'https://onair.so/261206-k3f9?t=abc.def',
  startMs: Date.parse('2026-12-06T11:00:00Z'),
  endMs: Date.parse('2026-12-06T12:00:00Z'),
};

describe('calendar', () => {
  it('UTC 시각을 캘린더 형식으로 바꾼다', () => {
    assert.equal(toCalendarUtc(event.startMs), '20261206T110000Z');
  });

  it('Google Calendar 작성 주소에 제목·시간·게스트 링크를 넣는다', () => {
    const url = new URL(googleCalendarUrl(event));
    assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
    assert.equal(url.searchParams.get('action'), 'TEMPLATE');
    assert.equal(url.searchParams.get('text'), event.title);
    assert.equal(url.searchParams.get('dates'), '20261206T110000Z/20261206T120000Z');
    assert.ok(url.searchParams.get('details')?.includes(event.guestUrl));
  });

  it('.ics는 CRLF·이스케이프·75바이트 접기를 지킨다', () => {
    const ics = buildIcs(event, Date.parse('2026-12-03T00:00:00Z'));
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(ics.includes('SUMMARY:EP03 · AI 커닝페이퍼\\, 조명근\\; 녹화'));
    assert.ok(ics.includes('DTSTART:20261206T110000Z'));
    for (const line of ics.split('\r\n')) {
      assert.ok(new TextEncoder().encode(line).length <= 75, `75바이트 초과: ${line}`);
    }
    // 접은 줄을 다시 펴면 게스트 링크가 그대로 나온다
    assert.ok(ics.replace(/\r\n /g, '').includes(`URL:${event.guestUrl}`));
  });

  it('요청 검증: 길이 기본 60분, 시간대 없는 시각은 거부', () => {
    assert.equal(calendarEventRequestSchema.parse({ startAt: '2026-12-06T20:00:00+09:00' }).durationMinutes, 60);
    assert.equal(calendarEventRequestSchema.safeParse({ startAt: '2026-12-06T20:00:00' }).success, false);
    assert.equal(calendarEventRequestSchema.safeParse({ startAt: '2026-12-06T20:00:00Z', durationMinutes: 5 }).success, false);
  });
});
