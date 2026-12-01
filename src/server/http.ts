// API 라우트 공통: JSON 응답, 오류 형식, Origin/CSRF · 세션 · 권한 · 초대 토큰 검사.
import type { ApiError, EpisodeAccess, LinkClaims, Role, User } from '@/shared/types';
import { getSessionUser } from './auth';
import { getEpisodeAccess } from './db';
import { loadEnv } from './env';
import { verifyGuestInviteToken, verifyLinkToken } from './token';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json<T>(value: T, status = 200): Response {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
}

/** 라우트 본문을 감싼다. HttpError는 그 상태로, 나머지는 500으로 `{error}`를 돌려준다 */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) return json<ApiError>({ error: error.message }, error.status);
    console.error(error);
    return json<ApiError>({ error: '서버 오류' }, 500);
  }
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, '요청 형식이 잘못됐습니다');
  }
}

/** 토큰이 이 회차의 것인지 확인하고 claims를 돌려준다. 아니면 403 */
export function requireLink(token: string | null | undefined, episodeId: string): LinkClaims {
  const claims = verifyLinkToken(token);
  if (!claims || claims.episodeId !== episodeId) throw new HttpError(403, '링크가 올바르지 않습니다');
  return claims;
}

export function requireHost(token: string | null | undefined, episodeId: string): LinkClaims {
  const claims = requireLink(token, episodeId);
  if (claims.role !== 'host') throw new HttpError(403, '진행자만 할 수 있습니다');
  return claims;
}

/** 헤더 x-admin-key 검사. 아니면 401 */
export function requireAdmin(request: Request): void {
  if (request.headers.get('x-admin-key') !== loadEnv().adminKey) throw new HttpError(401, '관리 키가 올바르지 않습니다');
}

/** 쿠키 기반 mutation CSRF 방어: Origin 헤더가 있으면 요청 호스트와 일치해야 한다 */
export function assertSameOrigin(_request: Request): void {
  throw new Error('미구현');
}

/** 로그인된 최신 DB 유저. 없으면 401 */
export async function requireSession(_request: Request): Promise<User> {
  void getSessionUser;
  throw new Error('미구현');
}

/** 로그인 + 최신 DB status === 'approved' 유저. 미승인이면 403 */
export async function requireApprovedUser(_request: Request): Promise<User> {
  throw new Error('미구현');
}

/** 로그인 + isAdmin 유저. 아니면 403 */
export async function requireAdminUser(_request: Request): Promise<User> {
  throw new Error('미구현');
}

/** 승인된 진행자 세션 + 해당 회차 소유권 검사. 실패 시 401/403/404 */
export async function requireEpisodeOwner(
  _request: Request,
  _episodeId: string,
): Promise<{ user: User; access: EpisodeAccess }> {
  void getEpisodeAccess;
  throw new Error('미구현');
}

/** 회차 접근 권한 해석: 소유자 진행자 세션 → 'host', 유효한 게스트 초대 토큰 → 'guest', 아니면 403 */
export async function resolveEpisodeRole(
  _request: Request,
  _episodeId: string,
  _inviteToken?: string | null,
): Promise<{ role: Role; user: User | null; access: EpisodeAccess | null }> {
  void verifyGuestInviteToken;
  throw new Error('미구현');
}
