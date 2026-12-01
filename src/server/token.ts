// 회차 초대 링크 · 참가자 업로드 바인딩 · 로컬 업/다운로드 서명 토큰. 서버에서만 만들고 검증한다.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { GuestInviteClaims, LinkClaims, ParticipantClaims, Role } from '@/shared/types';
import { loadEnv } from './env';

function sign(body: string): string {
  return createHmac('sha256', loadEnv().linkSecret).update(body).digest('base64url');
}

export function signLinkToken(claims: LinkClaims): string {
  const body = Buffer.from(JSON.stringify({ e: claims.episodeId, r: claims.role })).toString('base64url');
  return `${body}.${sign(body)}`;
}

/** 서명이 틀리거나 형식이 다르면 null */
export function verifyLinkToken(token: string | null | undefined): LinkClaims | null {
  if (!token) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const value = JSON.parse(Buffer.from(body, 'base64url').toString()) as { e: string; r: Role };
    if (typeof value.e !== 'string' || (value.r !== 'host' && value.r !== 'guest')) return null;
    return { episodeId: value.e, role: value.r };
  } catch {
    return null;
  }
}

export const episodePath = (episodeId: string, role: Role) =>
  `/${episodeId}?t=${signLinkToken({ episodeId, role })}`;

/** 로컬 폴더 저장소의 업로드 주소 서명 */
export const signDevUpload = (key: string) => sign(`dev-upload:${key}`);

/** 로컬 폴더 저장소의 다운로드 주소 서명 */
export const signDevDownload = (key: string) => sign(`dev-download:${key}`);

/** 게스트 전용 초대 토큰 서명(만료 시각 · 초대 버전 포함) */
export function signGuestInviteToken(_claims: Omit<GuestInviteClaims, 'role'>): string {
  throw new Error('미구현');
}

/** 게스트 초대 토큰 검증(만료 포함). 실패 시 null */
export function verifyGuestInviteToken(_token: string | null | undefined, _nowMs?: number): GuestInviteClaims | null {
  throw new Error('미구현');
}

export const guestInvitePath = (episodeId: string, inviteVersion: number, expMs: number) =>
  `/${episodeId}?t=${signGuestInviteToken({ episodeId, inviteVersion, expMs })}`;

/** join 성공 시 서버가 발급하는 참가자 업로드 바인딩 토큰 */
export function signParticipantToken(_claims: ParticipantClaims): string {
  throw new Error('미구현');
}

/** 참가자 토큰 검증(만료 포함). 실패 시 null */
export function verifyParticipantToken(_token: string | null | undefined, _nowMs?: number): ParticipantClaims | null {
  throw new Error('미구현');
}
