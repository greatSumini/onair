// API 라우트 공통: JSON 응답, 오류 형식, 링크 토큰·관리 키 검사.
import type { ApiError, LinkClaims } from '@/shared/types';
import { loadEnv } from './env';
import { verifyLinkToken } from './token';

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
