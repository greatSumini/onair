// 게스트 → 가입 연결(OKR O2). 게스트가 회차에 처음 들어올 때 쿠키에 그 참여를 남기고,
// 같은 브라우저로 새로 가입하면 D1 user_guest_origins에 한 번 옮겨 적은 뒤 쿠키를 지운다.
// 지표 계산은 scripts/okr-briefing/metrics.ts. 녹화실 성능에 영향이 없게 입장 때는 DB에 쓰지 않는다.
import { buildClearCookieHeader, buildSetCookieHeader, readCookie } from './auth';
import { getDb } from './db';
import { isSafeId } from '@/shared/keys';
import type { User } from '@/shared/types';

export const GUEST_ORIGIN_COOKIE = 'onair_guest';
/** 게스트 참여 후 이 기간 안에 가입해야 게스트 출신으로 센다(O2-KR1 판정 기간과 같다) */
export const GUEST_ORIGIN_TTL_SEC = 30 * 24 * 3600;
/** 콜백에서 '방금 만든 계정'으로 보는 범위 */
const NEW_USER_WINDOW_MS = 60_000;

export interface GuestOrigin {
  episodeId: string;
  participantId: string;
  joinedAtMs: number;
}

export function encodeGuestOrigin(o: GuestOrigin): string {
  return `${o.episodeId}.${o.participantId}.${o.joinedAtMs}`;
}

export function parseGuestOrigin(raw: string | undefined): GuestOrigin | null {
  const m = /^([^.]+)\.([^.]+)\.(\d{10,16})$/.exec(raw ?? '');
  if (!m || !isSafeId(m[1]) || !isSafeId(m[2])) return null;
  return { episodeId: m[1], participantId: m[2], joinedAtMs: Number(m[3]) };
}

/** 게스트 입장 응답에 붙일 쿠키. 이미 첫 참여 기록이 있으면 덮어쓰지 않는다(첫 경험 기준) */
export function guestOriginCookie(request: Request, origin: GuestOrigin): string | null {
  if (parseGuestOrigin(readCookie(request, GUEST_ORIGIN_COOKIE))) return null;
  return buildSetCookieHeader(GUEST_ORIGIN_COOKIE, encodeGuestOrigin(origin), GUEST_ORIGIN_TTL_SEC);
}

/** 새로 가입한 계정이면 게스트 참여 기록을 옮겨 적고 쿠키를 지우는 헤더를 돌려준다. 실패해도 로그인은 막지 않는다 */
export async function linkGuestOrigin(request: Request, user: User): Promise<string | null> {
  const origin = parseGuestOrigin(readCookie(request, GUEST_ORIGIN_COOKIE));
  if (!origin) return null;
  if (Date.now() - user.createdAtMs > NEW_USER_WINDOW_MS) return null;
  try {
    await getDb().execute(
      `INSERT OR IGNORE INTO user_guest_origins (user_id, episode_id, participant_id, joined_at_ms, created_at_ms)
       VALUES (?, ?, ?, ?, ?)`,
      [user.id, origin.episodeId, origin.participantId, origin.joinedAtMs, Date.now()],
    );
    return buildClearCookieHeader(GUEST_ORIGIN_COOKIE);
  } catch (error) {
    console.warn('[guest-origin] 기록 실패:', error instanceof Error ? error.message : error);
    return null;
  }
}
