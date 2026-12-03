import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CALENDAR_SCOPE,
  CalendarDisconnectedError,
  decryptRefreshToken,
  encryptRefreshToken,
  hasCalendarScope,
  refreshAccessToken,
  upsertGoogleEvent,
  type GoogleEventInput,
} from './google-calendar';

type Call = { url: string; method: string; body: string };

function fakeFetch(responses: { status: number; body: unknown }[]) {
  const calls: Call[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET', body: String(init?.body ?? '') });
    const next = responses.shift();
    assert.ok(next, `예상하지 않은 호출: ${String(url)}`);
    return new Response(JSON.stringify(next.body), { status: next.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { impl, calls };
}

const input: GoogleEventInput = {
  title: 'EP03 · AI 커닝페이퍼',
  description: '입장 링크',
  location: 'https://onair.so/261206-k3f9?t=x',
  startMs: Date.parse('2026-12-06T11:00:00Z'),
  endMs: Date.parse('2026-12-06T12:00:00Z'),
  guestEmails: [],
  sourceUrl: 'https://onair.so/dashboard',
};

describe('google-calendar', () => {
  it('refresh token을 암호화해 저장하고 그대로 푼다 · 변조되면 연결 끊김으로 본다', () => {
    const enc = encryptRefreshToken('1//refresh-token');
    assert.ok(enc.startsWith('v1.') && !enc.includes('refresh-token'));
    assert.equal(decryptRefreshToken(enc), '1//refresh-token');
    assert.notEqual(encryptRefreshToken('1//refresh-token'), enc, '매번 다른 IV');
    // 본문 첫 바이트를 뒤집는다(base64 끝 글자는 남는 비트만 바뀔 수 있어 쓰지 않는다)
    const parts = enc.split('.');
    const body = Buffer.from(parts[3], 'base64url');
    body[0] ^= 0xff;
    const tampered = [...parts.slice(0, 3), body.toString('base64url')].join('.');
    assert.throws(() => decryptRefreshToken(tampered), CalendarDisconnectedError);
  });

  it('동의 화면에서 캘린더 체크를 풀면 범위가 없다고 판단한다', () => {
    assert.equal(hasCalendarScope(`openid email ${CALENDAR_SCOPE}`), true);
    assert.equal(hasCalendarScope('openid email profile'), false);
    assert.equal(hasCalendarScope(`${CALENDAR_SCOPE}.readonly`), false);
  });

  it('invalid_grant면 연결 끊김 오류를 낸다', async () => {
    const { impl } = fakeFetch([{ status: 400, body: { error: 'invalid_grant' } }]);
    await assert.rejects(refreshAccessToken('r', impl), CalendarDisconnectedError);
    const ok = fakeFetch([{ status: 200, body: { access_token: 'ya29', scope: CALENDAR_SCOPE } }]);
    assert.equal(await refreshAccessToken('r', ok.impl), 'ya29');
  });

  it('처음엔 만들고(초대 메일 없음), 게스트가 있으면 sendUpdates=all', async () => {
    const created = fakeFetch([{ status: 200, body: { id: 'ev1', htmlLink: 'https://calendar.google.com/e/ev1' } }]);
    assert.deepEqual(await upsertGoogleEvent('tok', input, null, created.impl), { id: 'ev1', htmlLink: 'https://calendar.google.com/e/ev1' });
    assert.equal(created.calls[0].method, 'POST');
    assert.ok(created.calls[0].url.endsWith('/calendars/primary/events?sendUpdates=none'));
    assert.equal(JSON.parse(created.calls[0].body).attendees, undefined, '게스트가 없으면 참석자를 보내지 않는다(고칠 때 기존 게스트 유지)');

    const invited = fakeFetch([{ status: 200, body: { id: 'ev2', htmlLink: 'h' } }]);
    await upsertGoogleEvent('tok', { ...input, guestEmails: ['guest@example.com'] }, null, invited.impl);
    assert.ok(invited.calls[0].url.endsWith('sendUpdates=all'));
    assert.deepEqual(JSON.parse(invited.calls[0].body).attendees, [{ email: 'guest@example.com' }]);
  });

  it('이미 있는 일정은 고치고, Google에서 지워졌으면(410) 새로 만든다', async () => {
    const patched = fakeFetch([{ status: 200, body: { id: 'ev1', htmlLink: 'h' } }]);
    await upsertGoogleEvent('tok', input, 'ev1', patched.impl);
    assert.equal(patched.calls.length, 1);
    assert.equal(patched.calls[0].method, 'PATCH');

    const gone = fakeFetch([
      { status: 410, body: {} },
      { status: 200, body: { id: 'ev9', htmlLink: 'h' } },
    ]);
    assert.equal((await upsertGoogleEvent('tok', input, 'ev1', gone.impl)).id, 'ev9');
    assert.deepEqual(gone.calls.map((c) => c.method), ['PATCH', 'POST']);

    const revoked = fakeFetch([{ status: 401, body: {} }]);
    await assert.rejects(upsertGoogleEvent('tok', input, 'ev1', revoked.impl), CalendarDisconnectedError);
  });
});
