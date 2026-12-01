// 회차 초대 링크 · 참가자 업로드 바인딩 · 로컬 업/다운로드 서명 토큰. 서버에서만 만들고 검증한다.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { millisecondsInDay } from 'date-fns/constants';
import type { GuestInviteClaims, LinkClaims, ParticipantClaims } from '@/shared/types';
import { loadEnv } from './env';

/** 타이밍 공격을 피하는 상수 시간 문자열 비교 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function sign(body: string): string {
  return createHmac('sha256', loadEnv().linkSecret).update(body).digest('base64url');
}

function verifySignedPayload<T>(token: string | null | undefined, prefix: string): T | null {
  if (!token) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  if (!safeEqual(sign(`${prefix}${body}`), mac)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString()) as T;
  } catch {
    return null;
  }
}

/** 서명이 틀리거나 형식이 다르면 null (레거시 링크 토큰 검증) */
export function verifyLinkToken(token: string | null | undefined): LinkClaims | null {
  const value = verifySignedPayload<{ e?: unknown; r?: unknown }>(token, '');
  if (!value || typeof value.e !== 'string' || (value.r !== 'host' && value.r !== 'guest')) return null;
  return { episodeId: value.e, role: value.r };
}

/** 로컬 폴더 저장소의 업로드 주소 서명 */
export const signDevUpload = (key: string) => sign(`dev-upload:${key}`);

/** 로컬 폴더 저장소의 다운로드 주소 서명 */
export const signDevDownload = (key: string) => sign(`dev-download:${key}`);

/** 게스트 전용 초대 토큰 서명(만료 시각 · 초대 버전 포함) */
export function signGuestInviteToken(claims: Omit<GuestInviteClaims, 'role'>): string {
  const body = Buffer.from(
    JSON.stringify({ e: claims.episodeId, v: claims.inviteVersion, x: claims.expMs }),
  ).toString('base64url');
  return `${body}.${sign(`guest:${body}`)}`;
}

/** 게스트 초대 토큰 검증(만료 포함). 실패 시 null */
export function verifyGuestInviteToken(
  token: string | null | undefined,
  nowMs = Date.now(),
): GuestInviteClaims | null {
  const value = verifySignedPayload<{ e?: unknown; v?: unknown; x?: unknown }>(token, 'guest:');
  if (
    !value ||
    typeof value.e !== 'string' ||
    typeof value.v !== 'number' ||
    !Number.isInteger(value.v) ||
    value.v < 1 ||
    typeof value.x !== 'number' ||
    !Number.isFinite(value.x) ||
    value.x <= nowMs
  ) {
    return null;
  }
  return { episodeId: value.e, role: 'guest', inviteVersion: value.v, expMs: value.x };
}

export const GUEST_INVITE_TTL_MS = 7 * millisecondsInDay;

export const guestInvitePath = (
  episodeId: string,
  inviteVersion: number,
  expMs = Date.now() + GUEST_INVITE_TTL_MS,
) => `/${episodeId}?t=${signGuestInviteToken({ episodeId, inviteVersion, expMs })}`;

/** join 성공 시 서버가 발급하는 참가자 업로드 바인딩 토큰 */
export function signParticipantToken(claims: ParticipantClaims): string {
  const body = Buffer.from(
    JSON.stringify({ e: claims.episodeId, p: claims.participantId, r: claims.role, x: claims.expMs }),
  ).toString('base64url');
  return `${body}.${sign(`part:${body}`)}`;
}

function parseParticipantClaims(token: string | null | undefined): ParticipantClaims | null {
  const value = verifySignedPayload<{ e?: unknown; p?: unknown; r?: unknown; x?: unknown }>(token, 'part:');
  if (
    !value ||
    typeof value.e !== 'string' ||
    typeof value.p !== 'string' ||
    (value.r !== 'host' && value.r !== 'guest') ||
    typeof value.x !== 'number' ||
    !Number.isFinite(value.x)
  ) {
    return null;
  }
  return { episodeId: value.e, participantId: value.p, role: value.r, expMs: value.x };
}

/** 참가자 토큰 검증(만료 포함). 실패 시 null */
export function verifyParticipantToken(
  token: string | null | undefined,
  nowMs = Date.now(),
): ParticipantClaims | null {
  const claims = parseParticipantClaims(token);
  if (!claims || claims.expMs <= nowMs) return null;
  return claims;
}

export const PARTICIPANT_RECOVERY_GRACE_MS = 7 * 24 * 3600_000;

/**
 * 만료된 참가자 토큰이라도 서명이 유효하고 만료 후 maxGraceMs(기본 7일) 이내이면 claims를 복구한다.
 * 재입장 시 기존 participantId를 이어 받아 OPFS 잔여 조각 업로드를 보존하는 용도다.
 */
export function verifyParticipantTokenForRecovery(
  token: string | null | undefined,
  maxGraceMs = PARTICIPANT_RECOVERY_GRACE_MS,
  nowMs = Date.now(),
): ParticipantClaims | null {
  const claims = parseParticipantClaims(token);
  if (!claims || claims.expMs + maxGraceMs < nowMs) return null;
  return claims;
}
