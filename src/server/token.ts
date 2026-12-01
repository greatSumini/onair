// 회차 링크에 붙는 서명 토큰. 링크가 곧 권한이다(진행자 링크는 녹화 시작·정지 가능). 서버에서만 만들고 검증한다.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { LinkClaims, Role } from '@/shared/types';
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
