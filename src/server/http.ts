// API 라우트 공통: JSON 응답, 오류 형식, Zod 본문 검증, Origin/CSRF · 세션 · 권한 · 초대 토큰 검사.
import type { z } from 'zod';
import type { ApiError, EpisodeAccess, LinkClaims, Role, User } from '@/shared/types';
import { apiChannel, trackServerEvent } from './analytics';
import { authenticateApiKey } from './api-keys';
import { getSessionUser } from './auth';
import { findUserById, getEpisodeAccess } from './db';
import { verifyGuestInviteToken, verifyLinkToken } from './token';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    /** 오류 본문에 함께 실을 값(code · incompleteTracks) */
    public extra?: Omit<ApiError, 'error'>,
  ) {
    super(message);
  }
}

export function json<T>(value: T, status = 200, headers?: Record<string, string | string[]>): Response {
  const resHeaders = new Headers({ 'cache-control': 'no-store' });
  if (headers) {
    for (const [k, v] of Object.entries(headers)) {
      if (Array.isArray(v)) for (const item of v) resHeaders.append(k, item);
      else resHeaders.set(k, v);
    }
  }
  return Response.json(value, { status, headers: resHeaders });
}

/** 라우트 본문을 감싼다. HttpError는 그 상태로, 나머지는 500으로 `{error}`를 돌려준다 */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) return json<ApiError>({ error: error.message, ...error.extra }, error.status);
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

/** 요청 본문을 공유 Zod 스키마로 검증하고 첫 오류 메시지로 HttpError(400)를 던진다 */
export function parseBody<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, '요청 형식이 잘못됐습니다');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? '요청 형식이 잘못됐습니다');
  }
  return result.data;
}

/** 토큰이 이 회차의 것인지 확인하고 claims를 돌려준다. 아니면 403 (레거시 회차 호환용) */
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

/** 쿠키 기반 mutation CSRF 방어: Origin 헤더가 있으면 요청 호스트와 일치해야 한다 */
export function assertSameOrigin(request: Request): void {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    throw new HttpError(403, '허용되지 않은 교차 출처 요청입니다');
  }
  const origin = request.headers.get('origin');
  if (!origin) return;
  if (origin === 'null') {
    throw new HttpError(403, '허용되지 않은 Origin(null)입니다');
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw new HttpError(403, 'Origin 헤더가 올바르지 않습니다');
  }
  const expectedHost = (
    request.headers.get('x-forwarded-host') ??
    request.headers.get('host') ??
    new URL(request.url).host
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (originHost !== expectedHost) {
    throw new HttpError(403, '허용되지 않은 출처입니다');
  }
}

/** 로그인된 최신 DB 유저. 없으면 401 */
export async function requireSession(request: Request): Promise<User> {
  const user = await getSessionUser(request);
  if (!user) throw new HttpError(401, '로그인이 필요합니다');
  return user;
}

/** 로그인 + 최신 DB status === 'approved' 유저. 미승인이면 403 */
export async function requireApprovedUser(request: Request): Promise<User> {
  const user = await requireSession(request);
  if (user.status !== 'approved') {
    throw new HttpError(403, '오픈베타 승인된 계정만 사용할 수 있습니다');
  }
  return user;
}

/** 로그인 + isAdmin 유저. 아니면 403 */
export async function requireAdminUser(request: Request): Promise<User> {
  const user = await requireSession(request);
  if (!user.isAdmin) throw new HttpError(403, '운영자만 접근할 수 있습니다');
  return user;
}

/**
 * `Authorization: Bearer oak_…` 개인 API 키로 승인된 유저를 찾는다(/api/v1 · MCP 전용, 쿠키는 보지 않는다).
 * 키가 없거나 폐기됐으면 401, 분당 호출 상한을 넘으면 429, 승인이 취소된 계정이면 403.
 * 키가 새도 남의 회차·한도 우회로 번지지 않게 운영자 권한은 키에 싣지 않는다(isAdmin=false).
 */
export async function requireApiUser(request: Request): Promise<User> {
  const header = request.headers.get('authorization') ?? '';
  const rawKey = /^Bearer\s+/i.test(header) ? header.replace(/^Bearer\s+/i, '').trim() : '';
  if (!rawKey) throw new HttpError(401, 'API 키가 필요합니다. Authorization: Bearer <키> 헤더를 보내 주세요', { code: 'API_KEY_REQUIRED' });
  const auth = await authenticateApiKey(rawKey);
  if (!auth.ok) {
    if (auth.reason === 'rate-limited') {
      throw new HttpError(429, '호출이 너무 잦습니다. 1분 뒤에 다시 시도해 주세요', { code: 'RATE_LIMITED' });
    }
    throw new HttpError(401, 'API 키가 올바르지 않거나 폐기되었습니다', { code: 'API_KEY_INVALID' });
  }
  const user = await findUserById(auth.userId);
  if (!user) throw new HttpError(401, 'API 키가 올바르지 않거나 폐기되었습니다', { code: 'API_KEY_INVALID' });
  if (user.status !== 'approved') throw new HttpError(403, '오픈베타 승인된 계정만 사용할 수 있습니다');
  trackServerEvent(user.id, 'api_request', {
    channel: apiChannel(request),
    method: request.method,
    path: new URL(request.url).pathname,
  });
  return { ...user, isAdmin: false };
}

/** 이미 확인된 유저가 이 회차의 소유자(또는 운영자)인지 검사한다. 실패 시 403/404 */
export async function assertEpisodeOwner(user: User, episodeId: string): Promise<EpisodeAccess> {
  const access = await getEpisodeAccess(episodeId);
  if (!access) throw new HttpError(404, '회차 소유권 정보가 없습니다');
  if (access.ownerId !== user.id && !user.isAdmin) {
    throw new HttpError(403, '이 회차의 진행자만 할 수 있습니다');
  }
  return access;
}

/** 승인된 진행자 세션 + 해당 회차 소유권 검사. 실패 시 401/403/404 */
export async function requireEpisodeOwner(
  request: Request,
  episodeId: string,
): Promise<{ user: User; access: EpisodeAccess }> {
  const user = await requireApprovedUser(request);
  return { user, access: await assertEpisodeOwner(user, episodeId) };
}

/**
 * 회차 접근 권한 해석:
 * 1) 승인된 로그인 세션이 회차 소유자(또는 운영자)이면 'host'
 * 2) 유효한 게스트 초대 토큰(만료 + inviteVersion 일치)이면 'guest'
 * 3) 소유권 레코드(episode_access)가 없는 레거시 R2 회차에 한해 기존 링크 토큰 fallback 허용
 */
export async function resolveEpisodeRole(
  request: Request,
  episodeId: string,
  inviteToken?: string | null,
): Promise<{ role: Role; user: User | null; access: EpisodeAccess | null }> {
  const access = await getEpisodeAccess(episodeId);
  const user = await getSessionUser(request);

  if (access) {
    // 게스트 초대 토큰이 명시적으로 붙어 있고 소유자가 아닌 경우, 또는 소유자라도 테스트상 초대 토큰으로 들어올 수 있음
    // 단, 소유자가 토큰 없이 들어오면 host
    if (!inviteToken && user && user.status === 'approved' && (access.ownerId === user.id || user.isAdmin)) {
      return { role: 'host', user, access };
    }
    const guestClaims = verifyGuestInviteToken(inviteToken);
    if (guestClaims && guestClaims.episodeId === episodeId && guestClaims.inviteVersion === access.inviteVersion) {
      return { role: 'guest', user: null, access };
    }
    // 소유자가 만료되지 않은 페이지/토큰으로 접근했을 때 세션으로 host 허용
    if (user && user.status === 'approved' && (access.ownerId === user.id || user.isAdmin)) {
      return { role: 'host', user, access };
    }
    throw new HttpError(403, '초대 링크가 올바르지 않거나 만료되었습니다');
  }

  // 레거시 회차(episode_access 없음): 기존 서명 링크 토큰만 허용
  const legacy = requireLink(inviteToken, episodeId);
  return { role: legacy.role, user, access: null };
}
