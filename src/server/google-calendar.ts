// Google Calendar 정식 연동 — refresh token 암호화 보관 · access token 갱신 · 회차 일정 만들기/고치기 · 연결 끊기.
// 권한은 로그인과 따로, 대시보드 '캘린더 연결'에서만 추가 동의로 받는다(범위 calendar.events.owned 하나).
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { loadEnv } from './env';

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const EVENTS_ENDPOINT = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

type Fetch = typeof fetch;

/** refresh token이 더는 안 통한다(사용자가 Google에서 권한을 끊음 등) — 연결을 지워야 한다 */
export class CalendarDisconnectedError extends Error {}

// ── refresh token 암호화 (AES-256-GCM, 키는 SESSION_SECRET에서 HKDF로 따로 뽑는다) ──

function tokenKey(): Buffer {
  return Buffer.from(hkdfSync('sha256', loadEnv().sessionSecret, 'onair', 'calendar-refresh-token', 32));
}

export function encryptRefreshToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

export function decryptRefreshToken(enc: string): string {
  const [version, iv, tag, body] = enc.split('.');
  if (version !== 'v1' || !iv || !tag || !body) throw new CalendarDisconnectedError('저장된 토큰 형식이 다릅니다');
  try {
    const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    // SESSION_SECRET이 바뀌면 복호화가 안 된다 → 다시 연결하게 한다
    throw new CalendarDisconnectedError('저장된 토큰을 풀 수 없습니다');
  }
}

/** 동의 화면에서 캘린더 항목 체크를 풀고 넘어오면 scope에 없다 */
export function hasCalendarScope(scope: string | null | undefined): boolean {
  return (scope ?? '').split(/\s+/).includes(CALENDAR_SCOPE);
}

// ── Google API 호출 ──

export async function refreshAccessToken(refreshToken: string, fetchImpl: Fetch = fetch): Promise<string> {
  const { google } = loadEnv();
  const res = await fetchImpl(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: google.clientId,
      client_secret: google.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string; scope?: string };
  if (res.status === 400 && (json.error === 'invalid_grant' || json.error === 'unauthorized_client')) {
    throw new CalendarDisconnectedError('Google 캘린더 권한이 취소됐습니다');
  }
  if (!res.ok || !json.access_token) throw new Error(`Google 토큰 갱신 실패 (${res.status})`);
  if (json.scope && !hasCalendarScope(json.scope)) throw new CalendarDisconnectedError('캘린더 권한이 빠져 있습니다');
  return json.access_token;
}

export interface GoogleEventInput {
  title: string;
  description: string;
  location: string;
  startMs: number;
  endMs: number;
  /** 비어 있으면 참석자를 건드리지 않는다(새 일정은 참석자 없음, 이미 있는 일정은 전에 초대한 게스트를 그대로 둔다) */
  guestEmails: string[];
  sourceUrl: string;
}

export interface GoogleEventResult {
  id: string;
  htmlLink: string;
}

function eventBody(input: GoogleEventInput) {
  return {
    summary: input.title,
    description: input.description,
    location: input.location,
    start: { dateTime: new Date(input.startMs).toISOString() },
    end: { dateTime: new Date(input.endMs).toISOString() },
    ...(input.guestEmails.length > 0 ? { attendees: input.guestEmails.map((email) => ({ email })) } : {}),
    source: { title: 'OnAir', url: input.sourceUrl },
  };
}

/**
 * 회차 일정을 만들거나(이미 있으면) 고친다. 게스트가 있으면 Google이 초대 메일(sendUpdates=all)을 보낸다.
 * 예전 일정이 지워졌으면(404·410) 새로 만든다.
 */
export async function upsertGoogleEvent(
  accessToken: string,
  input: GoogleEventInput,
  existingEventId: string | null,
  fetchImpl: Fetch = fetch,
): Promise<GoogleEventResult> {
  const sendUpdates = input.guestEmails.length > 0 ? 'all' : 'none';
  const headers = { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' };
  const body = JSON.stringify(eventBody(input));

  if (existingEventId) {
    const res = await fetchImpl(`${EVENTS_ENDPOINT}/${encodeURIComponent(existingEventId)}?sendUpdates=${sendUpdates}`, {
      method: 'PATCH',
      headers,
      body,
      cache: 'no-store',
    });
    if (res.ok) return pickEvent(await res.json());
    if (res.status === 401) throw new CalendarDisconnectedError('Google 캘린더 권한이 취소됐습니다');
    if (res.status !== 404 && res.status !== 410) throw new Error(`Google 일정 수정 실패 (${res.status})`);
  }

  const res = await fetchImpl(`${EVENTS_ENDPOINT}?sendUpdates=${sendUpdates}`, { method: 'POST', headers, body, cache: 'no-store' });
  if (res.status === 401) throw new CalendarDisconnectedError('Google 캘린더 권한이 취소됐습니다');
  if (!res.ok) throw new Error(`Google 일정 만들기 실패 (${res.status})`);
  return pickEvent(await res.json());
}

function pickEvent(json: unknown): GoogleEventResult {
  const value = json as { id?: unknown; htmlLink?: unknown };
  if (typeof value.id !== 'string' || typeof value.htmlLink !== 'string') throw new Error('Google 일정 응답 형식이 다릅니다');
  return { id: value.id, htmlLink: value.htmlLink };
}

/** 연결 끊기 — Google 쪽 권한도 같이 거둔다. 이미 무효면 무시한다 */
export async function revokeRefreshToken(refreshToken: string, fetchImpl: Fetch = fetch): Promise<void> {
  await fetchImpl(REVOKE_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: refreshToken }).toString(),
    cache: 'no-store',
  }).catch(() => undefined);
}
