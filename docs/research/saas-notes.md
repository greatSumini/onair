---
created_at: 2026-12-01T21:15:00+09:00
status: completed
project: podcast-room
project_docs_id: saas-research-notes
---

# SaaS 기술 스펙 조사 노트 — Next.js 16 · jose 6 · @aws-sdk/lib-storage · File System Access API · Cloudflare D1

허브와 잎 구현자가 그대로 복사해 사용할 수 있도록, 현재 워크스페이스에 설치된 패키지의 타입/소스와 로컬 Next.js 16 문서, 공식 외부 문서를 확인해 정리한 노트.

- **확인된 설치 버전**: `next@16.4.6` · `jose@6.2.18` · `@aws-sdk/lib-storage@3.1181.0` · `@aws-sdk/client-s3@3.1181.0` · `@aws-sdk/checksums@3.1002.7` · `typescript@7.0.2`
- **근거 표기**:
  - **[코드]**: 이 레포의 `node_modules` 내 `.d.ts` / `.js` 소스 또는 레포 소스를 직접 읽어 확인
  - **[문서]**: 로컬 `node_modules/next/dist/docs/` 또는 공식 외부 문서(MDN, Google OIDC, Cloudflare D1/R2, `cloudflare/workerd`)에서 확인
  - **[추정]**: 실측/로컬 타입 검증이 없거나 운영 환경별 편차가 있어 주의가 필요한 권장 사항

---

## 0. 한눈에 (구현자 핵심 체크리스트)

| 영역 | 반드시 지킬 규칙 / 함정 | 근거 |
|---|---|---|
| Next.js 16 `cookies()` / `headers()` | 동기 호환 완전 제거 → **무조건 `await cookies()` / `await headers()`** (`params`, `searchParams`도 `Promise`) | [문서] `upgrading/version-16.md` / [코드] `next/dist/server/request/{cookies,headers}.d.ts` |
| Next.js 16 `NextResponse.redirect` | **절대 URL 필수**(상대 경로 시 `Error` throw), 기본 **307** → POST/OAuth 콜백 후엔 **`303` 또는 `302`** 명시 | [코드] `next/dist/server/web/{response,utils}.js` |
| Next.js 16 Route Handler CSRF | Server Actions와 달리 **자동 Origin 검증 없음** → 쿠키 인증 변경 API에서 `Origin` 직접 검증(`'null'` 거부, `APP_URL` allowlist 비교) | [코드] `next/dist/server/app-render/action-handler.js` / [문서] `data-security.md` |
| `jose@6.2.18` Google OIDC | `createRemoteJWKSet(new URL(...))`는 **`URL` 인스턴스 필수**(모듈 최상단 싱글톤). `nonce`, `email_verified`, `sub`는 `jwtVerify` 후 **수동 검증 필수**, `requiredClaims: ['sub', 'exp']` 권장 | [코드] `jose/dist/webapi/jwks/remote.js`, `lib/jwt_claims_set.js` |
| `jose@6.2.18` HS256 세션 | `SignJWT` 인자 타입은 `JWTPayload`(인덱스 시그니처 필요 → `type` 별칭 또는 `extends JWTPayload`). 검증 시 `algorithms: ['HS256']` 고정 | [코드] `jose/dist/types/{types,jwt/sign,jwt/verify}.d.ts` |
| `@aws-sdk/lib-storage` → R2 | `S3Client`에 **`requestChecksumCalculation: 'WHEN_REQUIRED'`, `responseChecksumValidation: 'WHEN_REQUIRED'`** 설정 권장. `partSize >= 5 MiB`, `leavePartsOnError: false`. 파일 쓰기 완료 후 스트림 열기 | [코드] `@aws-sdk/lib-storage/dist-es/Upload.js`, `byteLength.js` / [문서] Cloudflare R2 |
| File System Access API | TS 7 `lib.dom.d.ts`에 `FileSystemDirectoryHandle`/`FileSystemFileHandle`/`FileSystemWritableFileStream` 내장. **`Window.showDirectoryPicker` 및 `queryPermission`/`requestPermission`만 보강**. `pipeTo()` 완료 시 자동 `close()`(중복 `close()` 금지) | [코드] TS 7 `lib.dom.d.ts`, `src/global.d.ts` / [문서] MDN |
| Cloudflare Worker D1 | `.bind()`에 **`undefined` 전달 금지(`D1_TYPE_ERROR` → `?? null` 필수)**. 실패 시 `{ success: false }` 대신 **예외 throw**. `batch()`는 단일 왕복 원자적 트랜잭션 | [문서] Cloudflare D1 Worker API, `cloudflare/workerd` |

---

## 1. Next.js 16 (`next@16.4.6`) — Route Handler · 쿠키 · 리다이렉트 · Origin 검증 · Server Component

### 1.1 Route Handler(GET/POST) 쿠키 읽기·쓰기

- **`cookies()` (`next/headers`)**: [문서] `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/cookies.md`, `upgrading/version-16.md` / [코드] `node_modules/next/dist/server/request/cookies.d.ts`
  - 시그니처: `export declare function cookies(): Promise<ReadonlyRequestCookies>`
  - Next.js 15의 임시 동기 호환이 **Next.js 16에서 완전 제거**됨. 반드시 `const cookieStore = await cookies()`.
  - Route Handler에서는 읽기(`get`, `getAll`, `has`)와 쓰기(`set`, `delete`) 모두 가능.
  - 내부 동작([코드] `node_modules/next/dist/server/route-modules/app-route/module.js:249,285`, `adapters/request-cookies.js:93-114`): `(await cookies()).set(...)`으로 기록한 쿠키는 `finalizeResponse()`(일반 응답)와 `handleHandlerError()`(`redirect()` throw 시)에서 `appendMutableCookies()`로 응답 `Set-Cookie` 헤더에 자동 병합된다. 단, **같은 이름의 쿠키를 `NextResponse.cookies`에도 설정하면 `NextResponse` 쪽 값이 우선**한다.
- **`NextRequest.cookies` / `NextResponse.cookies`**: [문서] `next-request.md`, `next-response.md` / [코드] `next/dist/server/web/spec-extension/response.d.ts`, `compiled/@edge-runtime/cookies/index.d.ts`
  - 둘 다 **동기 API**(Promise 아님).
  - `request.cookies`: `RequestCookies` (`get(name)`, `getAll()`, `has(name)`).
  - `response.cookies`: `ResponseCookies` (`set(name, value, options?)`, `delete(name | options)`, `get`, `getAll`, `has`).
  - 쿠키 옵션 타입(`ResponseCookie`): `httpOnly?: boolean`, `secure?: boolean`, `sameSite?: true | false | 'lax' | 'strict' | 'none'`, `path?: string` (기본 `'/'`), `maxAge?: number` (초), `expires?: Date | number`, `domain?: string`, `priority?: 'low' | 'medium' | 'high'`, `partitioned?: boolean`.
  - OAuth 콜백 리다이렉트 시 쿠키(state/nonce 또는 세션)가 브라우저에서 전달되려면 **`sameSite: 'lax'`** 필수(`'strict'`는 외부 도메인→자사 리다이렉트 첫 요청에서 쿠키가 빠짐) [문서] `authentication.md:648-654` / [추정] 브라우저 SameSite 사양.
  - 로컬 HTTP(`http://localhost:3210`) 개발과 프로덕션 HTTPS를 모두 지원하려면 `secure: process.env.NODE_ENV === 'production'` 사용 [문서] `authentication.md:840` (단, 프로덕션에서는 반드시 `true`).

### 1.2 Route Handler 리다이렉트 주의점

- **`NextResponse.redirect(url, init?)`**: [코드] `node_modules/next/dist/server/web/spec-extension/response.js:17-23,94-107`, `web/utils.js:125-133`
  - `validateURL(url)`이 `new URL(String(url))`을 호출하므로 **절대 URL만 허용**. `NextResponse.redirect('/login')`처럼 상대 경로를 넘기면 런타임 `Error: URL is malformed "/login". Please use only absolute URLs` 발생.
  - 허용 상태코드: `301 | 302 | 303 | 307 | 308`. **기본값은 `307`**(HTTP 메서드 유지).
  - **POST 핸들러나 OAuth 콜백 이후 GET 페이지로 이동할 때는 `303` 또는 `302`를 명시**해야 브라우저가 POST를 재전송하지 않음 (`NextResponse.redirect(target, 303)` 또는 `302`).
  - **프록시 뒤 `request.url` 함정**: 리버스 프록시/터널 뒤에서는 `request.url`이 내부 주소(`http://localhost:3210/...`)일 수 있어 `new URL('/app', request.url)`이 localhost로 리다이렉트될 수 있음. 프로덕션에서는 신뢰된 설정값(`process.env.APP_URL`)을 base로 사용 [추정].
- **`redirect(path)` (`next/navigation`)**: [문서] `redirect.md`, `route.md:294-310` / [코드] `app-route/module.js:235-258`
  - Route Handler에서도 호출 가능하며 내부적으로 `NEXT_REDIRECT` 에러를 **throw**(`never` 반환). 따라서 **`try/catch` 바깥**에서 호출해야 함.
  - `(await cookies()).set(...)`으로 미리 기록한 쿠키는 `handleHandlerError`가 리다이렉트 응답에 병합함. 기본 상태코드는 `307`.
  - 쿠키 설정과 상태코드(`302`/`303`)를 한 곳에서 명시적으로 제어해야 하는 OAuth 로그인/콜백/로그아웃 Route Handler에서는 `NextResponse.redirect(url, 302)` + `res.cookies.set(...)` 패턴이 가장 안전함.

### 1.3 Request Headers로 Origin 검증 시 주의점 (CSRF 방어)

- **Route Handler는 자동 CSRF 검증이 없음**: [문서] `data-security.md:544-563` / [코드] `next/dist/server/app-render/action-handler.js:423-483`
  - Next.js의 자동 `Origin` vs `Host`/`X-Forwarded-Host` 비교는 **Server Actions 전용**(`action-handler.js`). 쿠키로 인증하는 상태 변경(`POST`, `PUT`, `PATCH`, `DELETE`) Route Handler는 직접 검증해야 함.
- **실전 주의점**:
  1. **`Origin: null` 방어**: 샌드박스 iframe, `data:`, `file:`, 교차 출처 리다이렉트에서 브라우저는 문자열 `'null'`을 보낼 수 있음. `new URL('null')`은 `TypeError`를 던지므로 명시적으로 거부하고 `try/catch`로 파싱([코드] `action-handler.js:426`).
  2. **`Origin` 헤더 누락 처리**: 브라우저는 cross-origin 요청과 same-origin `POST`/`PUT`/`PATCH`/`DELETE`에 `Origin`을 보내지만, 일부 프록시/구형 클라이언트나 비브라우저(CLI, `curl`) 요청에는 없을 수 있음.
     - 쿠키 세션 기반 변경 요청에서 `Origin`이 없으면 **`Referer` 헤더의 origin으로 폴백하거나 즉시 403 거부** [추정].
     - CLI가 `Authorization: Bearer ...`로 호출하는 엔드포인트는 쿠키 인증 경로와 분리해, 쿠키 인증일 때만 Origin을 강제.
  3. **리버스 프록시(`x-forwarded-host`) 스푸핑 주의**:
     - `x-forwarded-host`는 쉼표로 여러 호스트가 올 수 있어 첫 번째 값만 trim해서 써야 함([코드] `action-handler.js:348`).
     - 그러나 신뢰할 수 있는 프록시(Vercel/Cloudflare 등)가 `X-Forwarded-Host`를 덮어쓰지 않는 환경(직접 노출된 Node 서버 등)에서는 공격자가 `Origin`과 `X-Forwarded-Host`를 동시에 위조할 수 있음 [추정].
     - **가장 안전한 방법**: 서버 환경변수 `APP_URL`(예: `https://podcast.example.com`)에서 파싱한 **명시적 허용 Origin 집합(`Set<string>`)과 정확히 일치 비교**.
  4. **문자열 `startsWith` 비교 금지**: `https://app.com.evil.com`에 우회됨. 반드시 `new URL(origin).origin`으로 프로토콜+호스트+포트를 정규화(소문자화 포함)한 뒤 `===` 비교.
  5. **`Sec-Fetch-Site` 보조 활용**: 모던 브라우저는 `Sec-Fetch-Site: same-origin`을 보냄. `Sec-Fetch-Site === 'cross-site'`이면 즉시 차단 가능(단, 비브라우저/구형 브라우저는 미전송하므로 `Origin` 검증의 보조 수단) [추정].

### 1.4 Route Handler 복붙 예시 (Origin 검증 + 쿠키 + 리다이렉트)

```ts
// src/server/http-origin.ts
export function getAppOrigin(request?: Request): string {
  const configured = process.env.APP_URL; // 예: "https://podcast.example.com" 또는 "http://localhost:3210"
  if (configured) return new URL(configured).origin;
  if (request) {
    const xfHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const xfProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (xfHost) return `${xfProto || 'https'}://${xfHost}`;
    const host = request.headers.get('host');
    if (host) return `${new URL(request.url).protocol}//${host}`;
    return new URL(request.url).origin;
  }
  throw new Error('APP_URL is not configured');
}

/** 쿠키 인증 상태 변경(POST/PUT/PATCH/DELETE) Route Handler용 Origin 검증 */
export function verifySameOrigin(request: Request, allowedOrigins: readonly string[]): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') return false;

  const allowed = new Set(allowedOrigins.map((o) => new URL(o).origin));
  const rawOrigin = request.headers.get('origin');

  if (rawOrigin) {
    if (rawOrigin === 'null') return false;
    try {
      return allowed.has(new URL(rawOrigin).origin);
    } catch {
      return false;
    }
  }

  // Origin 누락 시 Referer로 폴백(둘 다 없으면 쿠키 기반 변경 요청은 거부)
  const rawReferer = request.headers.get('referer');
  if (!rawReferer) return false;
  try {
    return allowed.has(new URL(rawReferer).origin);
  } catch {
    return false;
  }
}
```

```ts
// src/app/api/auth/logout/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { getAppOrigin, verifySameOrigin } from '@/server/http-origin';

export async function POST(request: NextRequest) {
  const appOrigin = getAppOrigin(request);
  if (!verifySameOrigin(request, [appOrigin])) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  // POST → GET 전환은 303(또는 302) 명시. 반드시 절대 URL 전달.
  const res = NextResponse.redirect(new URL('/login', appOrigin), 303);
  res.cookies.delete({
    name: 'session',
    path: '/',
  });
  return res;
}
```

```ts
// src/app/api/auth/callback/route.ts (GET 콜백에서 쿠키 읽기 + 세션 설정 + 리다이렉트)
import { NextResponse, type NextRequest } from 'next/server';
import { getAppOrigin } from '@/server/http-origin';

export async function GET(request: NextRequest) {
  const appOrigin = getAppOrigin(request);
  const stateCookie = request.cookies.get('oauth_state')?.value;
  const nonceCookie = request.cookies.get('oauth_nonce')?.value;
  const stateParam = request.nextUrl.searchParams.get('state');

  if (!stateCookie || !nonceCookie || stateCookie !== stateParam) {
    return NextResponse.redirect(new URL('/login?error=state', appOrigin), 302);
  }

  // ... 토큰 교환 및 ID Token 검증 후 sessionJwt 발급 ...
  const sessionJwt = '...';

  const res = NextResponse.redirect(new URL('/', appOrigin), 302);
  res.cookies.set('session', sessionJwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7일 (초)
  });
  res.cookies.delete({ name: 'oauth_state', path: '/' });
  res.cookies.delete({ name: 'oauth_nonce', path: '/' });
  return res;
}
```

### 1.5 App Router Server Component에서 `cookies()` / `headers()` async await 패턴

- **필수 규칙**: [문서] `cookies.md`, `headers.md`, `authentication.md:1131-1465`, `upgrading/version-16.md:259-290` / [코드] `adapters/request-cookies.js:11-44`
  - `cookies()`와 `headers()`는 **async 함수**이므로 `async function` Server Component 또는 서버 유틸 안에서 반드시 `await`해야 함.
  - Server Component 렌더링 중 `cookieStore.set()` / `cookieStore.delete()` 호출 시 **`ReadonlyRequestCookiesError` throw** — 쿠키 변경은 Route Handler 또는 Server Action에서만 가능.
  - `cookies()` / `headers()` 호출은 해당 라우트를 **동적 렌더링**으로 전환함(Cache Components 활성화 시 `<Suspense>` 경계 아래 컴포넌트로 밀어 넣어야 전체 페이지 스트리밍이 막히지 않음).
  - **인증 체크 위치**: Layout은 클라이언트 내비게이션 시 부분 렌더링으로 재실행되지 않으므로, 인증 가드를 Layout에만 두지 말고 **DAL(`verifySession`) + 각 Page / Route Handler / Server Action**에서 수행.
  - React `cache()`로 감싼 `verifySession()`은 **단일 Server Component 렌더 패스 내 중복 호출을 메모이제이션**함(단, Route Handler/Server Action은 렌더 패스가 아니므로 매 호출마다 실행됨 — [문서] `authentication.md:1181`).

```ts
// src/server/dal.ts
import 'server-only'; // 설치돼 있지 않다면 서버 전용 디렉터리 규약으로 대체
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySessionJwt } from './session';

export const getOptionalSession = cache(async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get('session')?.value;
  if (!token) return null;
  return verifySessionJwt(token);
});

export const requireSession = cache(async () => {
  const session = await getOptionalSession();
  if (!session) redirect('/login');
  return session;
});

export async function getRequestMeta() {
  const h = await headers();
  return {
    userAgent: h.get('user-agent') ?? '',
    host: h.get('x-forwarded-host')?.split(',')[0]?.trim() ?? h.get('host') ?? '',
  };
}
```

```tsx
// src/app/episodes/[id]/page.tsx (Next.js 16 async params + async cookies/DAL)
import { requireSession } from '@/server/dal';

export default async function EpisodePage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }, session] = await Promise.all([
    props.params,
    props.searchParams,
    requireSession(),
  ]);

  return <div>{session.sub} / {id} / {tab ?? 'default'}</div>;
}
```

---

## 2. `jose@6.2.18` — Google OIDC ID Token 검증 · HS256 세션 JWT

설치 버전 `jose@6.2.18`은 WebCrypto 단일 빌드(`dist/webapi/index.js`)로 Node.js, Next.js, Cloudflare Workers에서 동일하게 동작한다([코드] `node_modules/jose/package.json`, `dist/types/index.d.ts:55`).

### 2.1 핵심 타입 시그니처 ([코드] `node_modules/jose/dist/types/`)

```ts
// jwks/remote.d.ts
export declare function createRemoteJWKSet(
  url: URL, // 반드시 URL 인스턴스 (string 전달 시 런타임 TypeError)
  options?: RemoteJWKSetOptions, // timeoutDuration(5000ms), cooldownDuration(30000ms), cacheMaxAge(600000ms)
): RemoteJWKSet;

// jwt/verify.d.ts
export declare function jwtVerify<PayloadType = JWTPayload>(
  jwt: string | Uint8Array,
  key: KeyInput, // CryptoKey | KeyObject | JWK | Uint8Array
  options?: JWTVerifyOptions,
): Promise<JWTVerifyResult<PayloadType>>;

export declare function jwtVerify<
  PayloadType = JWTPayload,
  KeyType extends CryptoKey | Uint8Array = CryptoKey | Uint8Array,
>(
  jwt: string | Uint8Array,
  getKey: JWTVerifyGetKey<KeyType>, // RemoteJWKSet 전달 시 이 오버로드 선택
  options?: JWTVerifyOptions,
): Promise<JWTVerifyResult<PayloadType> & ResolvedKey<KeyType>>;

// jwt/sign.d.ts & types.d.ts
export declare class SignJWT {
  constructor(payload?: JWTPayload); // JWTPayload는 [propName: string]: unknown 인덱스 시그니처 포함
  setProtectedHeader(protectedHeader: JWTHeaderParameters): this;
  setIssuer(issuer: string): this;
  setSubject(subject: string): this;
  setAudience(audience: string | string[]): this;
  setJti(jwtId: string): this;
  setNotBefore(input: number | string | Date): this;
  setExpirationTime(input: number | string | Date): this; // 예: '7d', '15m', Unix 초, Date
  setIssuedAt(input?: number | string | Date): this;
  sign(key: KeyInput, options?: SignOptions): Promise<string>;
}
```

### 2.2 Google OIDC ID Token 검증 (`createRemoteJWKSet` + `jwtVerify`)

- **확인된 스펙**:
  - JWKS URL: `https://www.googleapis.com/oauth2/v3/certs` [문서] Google OIDC Discovery
  - 허용 `issuer`: `['https://accounts.google.com', 'accounts.google.com']` [문서] Google OIDC
  - `createRemoteJWKSet`는 **모듈 최상단 싱글톤**으로 생성해 내장 캐시(기본 10분, 키 로테이션 시 30초 cooldown 후 자동 재조회)를 재사용한다([코드] `jose/dist/webapi/jwks/remote.js:44-76`).
  - **중요 함정 1 (`exp` 누락)**: `jwt_claims_set.js:85-87`에서 `exp`는 존재할 때만 만료를 검사한다. **`requiredClaims: ['sub', 'exp', 'iat']`**를 명시해야 `exp`/`sub`가 없는 토큰을 차단한다([코드] `jose/dist/webapi/lib/jwt_claims_set.js:65-87`).
  - **중요 함정 2 (`nonce` / `email_verified` / `sub`)**: `JWTClaimVerificationOptions`에는 `nonce`, `email_verified` 옵션이 없다([코드] `jose/dist/types/types.d.ts:538-573`). `jwtVerify()` 성공 후 **반드시 수동으로 검증**해야 한다.
  - **중요 함정 3 (서명 알고리즘)**: Google OIDC ID Token은 `RS256` 서명을 사용한다([문서] Google OIDC). `algorithms: ['RS256']`을 명시해 알고리즘 혼동 차단.
  - **`sub`를 불변 사용자 키로 사용**: Google 계정의 `email`은 바뀔 수 있으므로 DB의 Google 식별자는 `sub`를 기본 키로 사용 [문서] Google OIDC.

```ts
// src/server/google-oidc.ts
import { createRemoteJWKSet, jwtVerify, errors, type JWTPayload } from 'jose';

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs'),
  {
    timeoutDuration: 5_000,
    cooldownDuration: 30_000,
    cacheMaxAge: 600_000, // 10분
  },
);

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

// JWTPayload를 확장하거나 type 별칭으로 정의 (jwtVerify<T>는 PayloadType & JWTPayload 반환)
export interface GoogleIdTokenPayload extends JWTPayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
  nonce?: string;
  name?: string;
  picture?: string;
  azp?: string;
}

export interface VerifiedGoogleUser {
  sub: string;
  email: string;
  name: string | null;
  picture: string | null;
}

export async function verifyGoogleIdToken(params: {
  idToken: string;
  clientId: string;
  expectedNonce: string;
}): Promise<VerifiedGoogleUser> {
  const { idToken, clientId, expectedNonce } = params;
  if (!expectedNonce) {
    throw new Error('Missing expected OIDC nonce');
  }

  const { payload } = await jwtVerify<GoogleIdTokenPayload>(idToken, GOOGLE_JWKS, {
    issuer: GOOGLE_ISSUERS,
    audience: clientId,
    algorithms: ['RS256'],
    clockTolerance: 5, // 5초 시계 오차 허용
    requiredClaims: ['sub', 'exp', 'iat'],
  });

  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('Google ID token missing valid sub');
  }
  if (typeof payload.nonce !== 'string' || payload.nonce !== expectedNonce) {
    throw new Error('Google ID token nonce mismatch');
  }
  if (payload.email_verified !== true) {
    throw new Error('Google account email is not verified');
  }
  if (typeof payload.email !== 'string' || payload.email.length === 0) {
    throw new Error('Google ID token missing email');
  }
  // 다중 aud(배열)인 경우 OIDC Core §3.1.3.7에 따라 azp 일치 검증
  if (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== clientId) {
    throw new Error('Google ID token azp mismatch');
  }

  return {
    sub: payload.sub,
    email: payload.email,
    name: typeof payload.name === 'string' ? payload.name : null,
    picture: typeof payload.picture === 'string' ? payload.picture : null,
  };
}

/** jose 에러 분류 헬퍼 (선택) */
export function isJoseVerificationError(err: unknown): boolean {
  return (
    err instanceof errors.JWTExpired ||
    err instanceof errors.JWTClaimValidationFailed ||
    err instanceof errors.JWSSignatureVerificationFailed ||
    err instanceof errors.JWSInvalid ||
    err instanceof errors.JWTInvalid ||
    err instanceof errors.JOSEAlgNotAllowed
  );
}
```

### 2.3 HS256 세션 쿠키 JWT 서명 / 검증 (`SignJWT` + `jwtVerify`)

- **확인된 주의점**:
  - **키 형식**: `new TextEncoder().encode(secret)` (`Uint8Array`). `jose`는 대칭 알고리즘(`HS256`)에서 `Uint8Array`를 내부적으로 `crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, ...)`로 변환한다([코드] `jose/dist/webapi/lib/key.js:23-24,139-140`). 32바이트 이상 랜덤 시크릿(`openssl rand -base64 32`) 사용 권장([문서] `authentication.md:548-556`).
  - **TypeScript `JWTPayload` 호환**: `SignJWT` 생성자는 `JWTPayload`(`[propName: string]: unknown`)를 받는다([코드] `jose/dist/types/jwt/sign.d.ts:3`, `types.d.ts:588-612`). 커스텀 페이로드를 `interface SessionClaims { userId: string }`로 선언하면 TS에서 인덱스 시그니처 누락(TS2345) 오류가 나므로 **`type` 별칭**을 쓰거나 **`{ ... }` 리터럴**을 넘긴다.
  - **검증 시 `algorithms: ['HS256']` 고정 + `requiredClaims: ['sub', 'exp']` + `issuer`/`audience` 명시**: 서명 없는 토큰(`alg: 'none'`)은 `jose`가 기본 차단하지만([코드] `types.d.ts:579`), `algorithms: ['HS256']`을 명시해 타 알고리즘 혼동을 막는다.

```ts
// src/server/session.ts
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';

const SESSION_ISSUER = 'podcast-room';
const SESSION_AUDIENCE = 'podcast-room-web';

export type SessionClaims = {
  sub: string;     // 내부 user_id
  email: string;
  role?: 'user' | 'admin';
};

function getSessionSecret(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be set and at least 32 characters long');
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionJwt(
  claims: SessionClaims,
  expiresIn: string | number = '7d',
): Promise<string> {
  return new SignJWT({ email: claims.email, role: claims.role ?? 'user' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(claims.sub)
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSessionSecret());
}

export async function verifySessionJwt(
  token: string | undefined,
): Promise<(SessionClaims & JWTPayload) | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify<SessionClaims>(token, getSessionSecret(), {
      algorithms: ['HS256'],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      requiredClaims: ['sub', 'exp'],
    });
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
```

---

## 3. `@aws-sdk/lib-storage@3.1181.0` — Node.js `createReadStream` → Cloudflare R2 멀티파트 업로드

### 3.1 설치 패키지 내부 동작 및 R2 호환성 주의점

1. **체크섬 호환성 (`WHEN_REQUIRED` 필수 권장)** ([코드] `@aws-sdk/lib-storage/dist-es/Upload.js:133-139`, `@aws-sdk/checksums/dist-types/submodules/flexible-checksums/constants.d.ts:28,56` / [문서] Cloudflare R2 AWS SDK v3):
   - `@aws-sdk/client-s3@3.1181.0`의 기본 `requestChecksumCalculation` 및 `responseChecksumValidation`은 **`"WHEN_SUPPORTED"`**.
   - `Upload.__createMultipartUpload()`는 `requestChecksumCalculation === "WHEN_SUPPORTED"`일 때 `CreateMultipartUploadCommand`에 `ChecksumAlgorithm: "CRC32"`를 자동 주입한다.
   - Cloudflare R2는 일부 flexible checksum 헤더(`x-amz-checksum-crc32` 등)에서 `501 NotImplemented` 등 호환성 오류가 발생할 수 있으므로, R2용 `S3Client` 생성 시 **`requestChecksumCalculation: 'WHEN_REQUIRED'` 및 `responseChecksumValidation: 'WHEN_REQUIRED'`**를 명시한다.
   - 참고: 현재 레포의 `src/server/storage.ts:91-95`에는 이 두 옵션이 아직 설정돼 있지 않다([코드]). 멀티파트 업로드를 붙일 때 함께 추가 권장.

2. **`Upload` 생성자 옵션 (`Options` in `dist-types/types.d.ts`, `dist-es/Upload.js`)** ([코드]):
   - `client: S3Client` (필수)
   - `params: PutObjectCommandInput & Partial<CreateMultipartUploadCommandInput & UploadPartCommandInput & CompleteMultipartUploadCommandInput>` — `{ Bucket, Key, Body, ContentType, ... }`
   - `partSize?: number` — 기본 `5 * 1024 * 1024` (5 MiB = `Upload.MIN_PART_SIZE`). **5 MiB 미만 전달 시 생성자에서 `EntityTooSmall` 즉시 throw**(`Upload.js:338-340`).
     - Cloudflare R2 제약([문서]): 파트당 **5 MiB ~ 5 GiB**, 마지막 파트 제외 **모든 파트의 크기가 정확히 같아야 함**, 최대 **10,000 파트**(최대 ~5 TiB).
     - `lib-storage`의 `getChunkStream()`은 마지막 파트를 제외한 모든 파트를 정확히 `partSize`로 분할·검증하므로 R2의 균일 파트 크기 제약과 일치한다([코드] `chunks/getChunkStream.js`, `Upload.js:330-332`).
     - 5 MiB 이하 파일은 자동으로 단일 `PutObjectCommand`로 업로드된다([코드] `Upload.js:161-163`).
     - 수 GB MP4 영상 업로드는 `partSize: 10 * 1024 * 1024`(10 MiB) 또는 `16 * 1024 * 1024`(16 MiB) 권장(예: 10 MiB × 10,000 = 100 GiB 지원).
   - `queueSize?: number` — 기본 `4`. 동시 업로드 파트 수. **최대 메모리 버퍼량 ≈ `queueSize * partSize`**(`types.d.ts:17`). `10 MiB × 4 = ~40 MiB`.
   - `leavePartsOnError?: boolean` — 기본 `false`(명시 권장). 파트 업로드 실패 또는 `CompleteMultipartUpload` 실패 시 `markUploadAsAborted()`가 `AbortMultipartUploadCommand`를 자동 실행해 미완료 파트를 정리한다([코드] `Upload.js:244-283,302-307`).
   - `abortController?: AbortController` — 외부 타임아웃·취소 제어용.

3. **`fs.createReadStream` 사용 시 두 가지 중요 함정** ([코드] `byteLength.js:22-28`, `Upload.js:56-62,254-263`):
   - **함정 A (쓰기 중인 파일 금지)**: `Upload` 생성자는 `fs.ReadStream`을 감지하면 `statSync(stream.path).size`로 `totalBytes`와 `expectedPartsCount`를 자동 계산한다. 업로드 중 파일 크기가 변하면 완료 직전 `Expected X part(s) but uploaded Y part(s)` 에러로 중단되므로 **반드시 파일 쓰기(ffmpeg 출력 등)가 완전히 끝난 파일만** 넘겨야 한다.
   - **함정 B (`upload.abort()`와 `Promise.race`)**: `upload.done()`은 `Promise.race([__doMultipartUpload(), __abortTimeout(signal)])`로 구현돼 있다. 외부에서 `abortController.abort()` / `upload.abort()`를 호출하면 `done()`이 `AbortError`로 **즉시 reject**되며, 백그라운드의 `AbortMultipartUploadCommand` 완료를 기다리지 않는다. CLI/워커에서 프로세스가 즉시 종료되면 R2에 미완료 파트가 남을 수 있으므로, `catch`에서 `upload.uploadId`가 남아 있으면 명시적으로 `AbortMultipartUploadCommand`를 한 번 더 정리하거나(이미 abort된 경우 `NoSuchUpload` 무시), R2 버킷에 미완료 멀티파트 자동 삭제 Lifecycle Rule을 함께 두는 것이 안전하다([추정]).
   - **함정 C (스트림 리소스 정리)**: 실패 시 `finally`에서 `stream.destroy()`를 호출해 파일 디스크립터 누수 방지.

### 3.2 복붙 가능한 R2 멀티파트 업로드 코드 예시

```ts
// src/server/r2-upload.ts
import { createReadStream } from 'node:fs';
import {
  AbortMultipartUploadCommand,
  S3Client,
  type CompleteMultipartUploadCommandOutput,
} from '@aws-sdk/client-s3';
import { Upload, type Progress } from '@aws-sdk/lib-storage';

export function createR2Client(config: {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
}): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // @aws-sdk/client-s3 >= 3.729 (현재 3.1181.0)에서 R2 멀티파트 호환성 확보
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

export interface MultipartUploadOptions {
  client: S3Client;
  bucket: string;
  key: string;
  filePath: string;
  contentType: string; // 예: 'video/mp4', 'audio/wav'
  partSize?: number;   // 최소 5 MiB (5 * 1024 * 1024)
  queueSize?: number;  // 기본 4 (메모리 버퍼 ≈ partSize * queueSize)
  signal?: AbortSignal;
  onProgress?: (progress: Progress) => void;
}

export async function uploadFileMultipartToR2(
  opts: MultipartUploadOptions,
): Promise<CompleteMultipartUploadCommandOutput> {
  const abortController = new AbortController();
  const onExternalAbort = () => abortController.abort(opts.signal?.reason);
  if (opts.signal) {
    if (opts.signal.aborted) abortController.abort(opts.signal.reason);
    else opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const stream = createReadStream(opts.filePath);

  const upload = new Upload({
    client: opts.client,
    params: {
      Bucket: opts.bucket,
      Key: opts.key,
      Body: stream,
      ContentType: opts.contentType,
    },
    partSize: opts.partSize ?? 10 * 1024 * 1024, // 10 MiB (5 MiB 이상 필수)
    queueSize: opts.queueSize ?? 4,
    leavePartsOnError: false, // 실패 시 AbortMultipartUpload 자동 수행
    abortController,
  });

  if (opts.onProgress) {
    upload.on('httpUploadProgress', opts.onProgress);
  }

  try {
    return await upload.done();
  } catch (err) {
    // 외부 abort 시 Promise.race가 먼저 reject될 수 있으므로 미완료 업로드 안전 정리
    const isAbort = err instanceof Error && err.name === 'AbortError';
    if (isAbort && upload.uploadId) {
      await opts.client
        .send(
          new AbortMultipartUploadCommand({
            Bucket: opts.bucket,
            Key: opts.key,
            UploadId: upload.uploadId,
          }),
        )
        .catch(() => {
          // 이미 lib-storage가 abort를 완료했으면 NoSuchUpload가 오므로 무시
        });
    }
    throw err;
  } finally {
    opts.signal?.removeEventListener('abort', onExternalAbort);
    if (!stream.destroyed) stream.destroy();
  }
}
```

---

## 4. Chrome File System Access API + Cloudflare Worker D1 Binding

### 4.1 Chrome File System Access API

#### A. TypeScript 7.0.2 `lib.dom.d.ts` 내장 여부 및 글로벌 선언 ([코드])

설치된 `typescript@7.0.2` (`@typescript/typescript-darwin-arm64@7.0.2/lib/lib.dom.d.ts`) 확인 결과:
- **이미 `lib.dom.d.ts`에 내장됨**:
  - `FileSystemHandle` (`kind`, `name`, `isSameEntry`)
  - `FileSystemDirectoryHandle extends FileSystemHandle` (`getDirectoryHandle(name, options?)`, `getFileHandle(name, options?)`, `removeEntry`, `resolve`, `entries`/`keys`/`values`/`[Symbol.asyncIterator]`)
  - `FileSystemFileHandle extends FileSystemHandle` (`createWritable(options?)`, `getFile()`)
  - `FileSystemWritableFileStream extends WritableStream` (`write(data)`, `seek(pos)`, `truncate(size)`)
  - `FileSystemGetDirectoryOptions`, `FileSystemGetFileOptions`, `FileSystemCreateWritableOptions`, `PermissionState`, `StreamPipeOptions`
  - `Body.body`: `ReadableStream<Uint8Array<ArrayBuffer>> | null`
  - `ReadableStream.pipeTo(destination: WritableStream<R>, options?: StreamPipeOptions): Promise<void>` (`FileSystemWritableFileStream extends WritableStream<any>`이므로 캐스팅 없이 `res.body.pipeTo(writable)` 타입 통과)
- **`lib.dom.d.ts`에 미내장 (보강 필요)**:
  - `Window.showDirectoryPicker` (`DirectoryPickerOptions`, `WellKnownDirectory`)
  - `FileSystemHandle.queryPermission` / `FileSystemHandle.requestPermission` (`FileSystemHandlePermissionDescriptor`, `FileSystemPermissionMode`)
- **현재 레포 상태**([코드] `src/global.d.ts:1-28`): script-style ambient 선언 파일(`export` 없음)로 `Window.showDirectoryPicker`와 일부 인터페이스가 이미 선언돼 있다. 기존 선언과 충돌하지 않으면서 권한 메서드와 `startIn: FileSystemHandle`까지 보강하려면 아래처럼 선언한다.

```ts
// 전역 .d.ts (파일 최상단에 import/export가 있으면 `declare global { ... }`로 감싸고,
// src/global.d.ts처럼 ambient 파일이면 `declare global` 없이 최상위에 선언)
export {};

declare global {
  type WellKnownDirectory =
    | 'desktop'
    | 'documents'
    | 'downloads'
    | 'music'
    | 'pictures'
    | 'videos';

  type FileSystemPermissionMode = 'read' | 'readwrite';

  interface FileSystemHandlePermissionDescriptor {
    mode?: FileSystemPermissionMode;
  }

  interface DirectoryPickerOptions {
    id?: string;
    mode?: FileSystemPermissionMode;
    startIn?: WellKnownDirectory | FileSystemHandle;
  }

  interface FileSystemHandle {
    queryPermission?(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
    requestPermission?(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
  }

  interface Window {
    showDirectoryPicker?: (options?: DirectoryPickerOptions) => Promise<FileSystemDirectoryHandle>;
  }
}
```

#### B. `fetch(url).body.pipeTo(writable)` 및 에러·권한 처리 패턴 ([문서] MDN)

- **지원 범위 & 보안 컨텍스트**: `showDirectoryPicker`는 Chromium 데스크톱 전용(Safari/Firefox 미지원)이며 HTTPS 또는 `localhost` 보안 컨텍스트 + **사용자 제스처(클릭 이벤트)** 안에서만 호출 가능.
- **`pipeTo()` 자동 종료/폐기 규칙**([문서] MDN `ReadableStream.pipeTo`, `FileSystemFileHandle.createWritable`):
  - `createWritable()`은 임시 스왑 파일에 쓰고, **`close()` 시점에 원본 파일로 원자적 교체**한다.
  - `await res.body.pipeTo(writable)`는 기본 옵션(`preventClose: false`, `preventAbort: false`)으로 동작하므로:
    - 정상 완료 시 `writable.close()`를 **자동 호출**한다 → **완료 후 `writable.close()`를 다시 호출하지 말 것**.
    - 스트림 오류/중단 시 `writable.abort()`를 **자동 호출**해 임시 스왑 파일을 폐기한다.
  - **`res.ok`와 `res.body` 검사를 반드시 `createWritable()` 호출 전에 수행**해야 HTTP 4xx/5xx 응답으로 빈 파일이 덮어써지는 일을 막는다.
  - R2 presigned GET URL에서 브라우저가 직접 `fetch()`하려면 R2 버킷 CORS에 프론트엔드 Origin + `GET` 메서드가 허용돼 있어야 한다([추정]).
- **예외 분류**([문서] MDN):
  - `AbortError` (`DOMException`): 사용자가 폴더 선택창에서 취소를 누른 정상 흐름(또는 `AbortSignal` 취소) → 에러 토스트 대신 조용히 중단.
  - `NotAllowedError` (`DOMException`): 권한 거부, 읽기 전용 핸들에 쓰기 시도, 브라우저가 보호하는 시스템 폴더 선택 거부.
  - `SecurityError` (`DOMException`): 비보안 컨텍스트(non-HTTPS), 사용자 제스처(user activation) 없이 호출, cross-origin iframe.
  - `QuotaExceededError` / `TypeError` / `InvalidModificationError`: 디스크 공간 부족, 파일명에 `/` 등 금지 문자 포함.

```ts
// 브라우저 전용: 선택한 폴더 아래에 여러 파일을 스트리밍 저장
export type SaveFolderErrorKind = 'unsupported' | 'aborted' | 'permission' | 'security' | 'io';

export class SaveFolderError extends Error {
  constructor(
    public readonly kind: SaveFolderErrorKind,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'SaveFolderError';
  }
}

export function classifyFsError(err: unknown): SaveFolderError {
  if (err instanceof SaveFolderError) return err;
  if (err instanceof DOMException) {
    if (err.name === 'AbortError') return new SaveFolderError('aborted', '사용자가 폴더 선택을 취소했습니다.', { cause: err });
    if (err.name === 'NotAllowedError') return new SaveFolderError('permission', '폴더 쓰기 권한이 거부되었습니다.', { cause: err });
    if (err.name === 'SecurityError') return new SaveFolderError('security', '보안 컨텍스트(HTTPS)와 클릭 동작 안에서만 폴더를 열 수 있습니다.', { cause: err });
  }
  return new SaveFolderError('io', err instanceof Error ? err.message : '파일 저장 중 오류가 발생했습니다.', { cause: err });
}

/** 클릭 핸들러(사용자 제스처) 안에서 바로 호출할 것 */
export async function pickWritableDirectory(id = 'podcast-room-export'): Promise<FileSystemDirectoryHandle> {
  if (typeof window === 'undefined' || typeof window.showDirectoryPicker !== 'function') {
    throw new SaveFolderError('unsupported', '이 브라우저는 폴더 저장을 지원하지 않습니다. Chrome 또는 Edge를 사용해 주세요.');
  }
  try {
    const dir = await window.showDirectoryPicker({ id, mode: 'readwrite', startIn: 'downloads' });
    // IndexedDB 등에서 재사용한 핸들 포함, 쓰기 권한 확인
    if (dir.queryPermission && dir.requestPermission) {
      let state = await dir.queryPermission({ mode: 'readwrite' });
      if (state !== 'granted') state = await dir.requestPermission({ mode: 'readwrite' });
      if (state !== 'granted') {
        throw new SaveFolderError('permission', '선택한 폴더의 쓰기 권한을 얻지 못했습니다.');
      }
    }
    return dir;
  } catch (err) {
    throw classifyFsError(err);
  }
}

/** 하위 디렉터리(예: episodeSlug) 안에 URL 응답을 스트리밍으로 저장 */
export async function streamUrlToFile(params: {
  rootDir: FileSystemDirectoryHandle;
  subDirName?: string;
  fileName: string; // '/'·'\\'·'..' 금지
  url: string;
  signal?: AbortSignal;
}): Promise<void> {
  const { rootDir, subDirName, fileName, url, signal } = params;
  // 1) fetch 응답과 body를 먼저 검증(실패 시 빈 파일 생성 방지)
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new SaveFolderError('io', `다운로드 실패 (${res.status}): ${fileName}`);
  }
  if (!res.body) {
    throw new SaveFolderError('io', `응답 스트림이 비어 있습니다: ${fileName}`);
  }

  let writable: FileSystemWritableFileStream | null = null;
  try {
    const targetDir = subDirName
      ? await rootDir.getDirectoryHandle(subDirName, { create: true })
      : rootDir;
    const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
    writable = await fileHandle.createWritable();

    // pipeTo()는 완료 시 writable을 자동 close(), 오류/signal 중단 시 자동 abort()
    await res.body.pipeTo(writable, { signal });
    writable = null;
  } catch (err) {
    // pipeTo 진입 전 에러만 수동 abort (pipeTo 내부 에러는 이미 aborted/errored일 수 있음)
    if (writable) {
      await writable.abort().catch(() => {});
    }
    throw classifyFsError(err);
  }
}
```

---

### 4.2 Cloudflare Worker D1 Binding (`env.DB`)

> 현재 레포 `node_modules`에는 `@cloudflare/workers-types`가 설치되어 있지 않다. 아래 시그니처는 **Cloudflare 공식 D1 Worker API 문서** 및 **`cloudflare/workerd` (`src/cloudflare/internal/d1-api.ts`)** 기준이다([문서]). 실제 Worker 패키지에서는 `npx wrangler types`로 `worker-configuration.d.ts`를 생성하거나 `@cloudflare/workers-types`를 devDependency로 설치해 사용한다.

#### A. TypeScript 시그니처 요약 ([문서] Cloudflare D1 / `cloudflare/workerd`)

```ts
export interface D1Meta {
  duration: number;            // 총 실행 시간 (ms)
  size_after: number;          // 실행 후 DB 크기 (bytes)
  rows_read: number;
  rows_written: number;
  last_row_id: number;         // 마지막 INSERT의 ROWID
  changed_db: boolean;
  changes: number;             // 영향받은 행 수
  served_by_primary?: boolean;
  served_by_region?: string;
  served_by_colo?: string;
  total_attempts?: number;
  timings?: { sql_duration_ms: number };
}

export interface D1Response {
  success: true; // 에러 시 반환이 아니라 Error throw
  meta: D1Meta & Record<string, unknown>;
  error?: never;
}

export interface D1Result<T = Record<string, unknown>> extends D1Response {
  results: T[];
}

export interface D1ExecResult {
  count: number;
  duration: number;
}

export interface D1PreparedStatement {
  /** 새 D1PreparedStatement 인스턴스를 반환(원본 불변). undefined 전달 시 D1_TYPE_ERROR! */
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName: string): Promise<T | null>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  /** 현대 D1에서 all()과 동일한 반환 형태(관례상 INSERT/UPDATE/DELETE에 사용) */
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>;
  raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  /** 단일 네트워크 왕복 + 순차 실행 + 원자적 트랜잭션(하나 실패 시 전체 롤백) */
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  /** 비파라미터화 DDL/마이그레이션 전용. 사용자 입력 금지 */
  exec(query: string): Promise<D1ExecResult>;
  dump(): Promise<ArrayBuffer>;
}
```

#### B. 필수 주의점 ([문서])

1. **`undefined` 바인딩 금지 (`D1_TYPE_ERROR`)**: `.bind(optionalVal)`에 `undefined`가 들어가면 런타임 `D1_TYPE_ERROR`가 throw된다. **선택 필드는 반드시 `val ?? null`**로 변환해 바인딩.
2. **예외 기반 에러 처리**: SQL 문법 오류(`D1_EXEC_ERROR`), 타입 오류(`D1_TYPE_ERROR`), UNIQUE 제약 위반 등(`D1_ERROR`)은 `{ success: false }`로 반환되지 않고 **Promise reject(throw)** 된다. `try/catch`로 잡아야 함.
3. **`all()` vs `run()`**: 현대 D1 런타임에서 둘 다 `Promise<D1Result<T>>`를 반환한다(`run()`은 `all()`의 별칭). SELECT 목록은 `.all<Row>()`, 단건 조회는 `.first<Row>()`, 쓰기(`INSERT`/`UPDATE`/`DELETE`)는 `.run()` 후 `result.meta.changes` / `result.meta.last_row_id` 확인이 관례.
4. **`batch()` 원자적 트랜잭션**: `prepare()`한 문장에 `.bind(...)`를 여러 번 호출해 배열로 넘기면 단일 왕복으로 순차 실행되며, **어느 하나라도 실패하면 앞선 모든 변경이 롤백**된다.
5. **SQLite boolean/날짜**: SQLite에는 네이티브 boolean/timestamp가 없으므로 `INTEGER`(0/1, Unix ms) 또는 `TEXT`(ISO-8601)로 저장 [추정].

#### C. 복붙 가능한 Worker D1 사용 예시

```ts
// worker/src/db.ts
export interface Env {
  DB: D1Database;
}

export interface EpisodeRow {
  id: string;
  user_id: string;
  title: string;
  status: 'recording' | 'processing' | 'ready' | 'failed';
  output_key: string | null;
  created_at: number;
}

// 1) 단건 조회: first<T>() -> T | null
export async function getEpisodeById(
  env: Env,
  episodeId: string,
  userId: string,
): Promise<EpisodeRow | null> {
  return env.DB.prepare(
    'SELECT id, user_id, title, status, output_key, created_at FROM episodes WHERE id = ? AND user_id = ?',
  )
    .bind(episodeId, userId)
    .first<EpisodeRow>();
}

// 2) 목록 조회: all<T>() -> { results: T[], meta }
export async function listEpisodesByUser(env: Env, userId: string): Promise<EpisodeRow[]> {
  const { results } = await env.DB.prepare(
    'SELECT id, user_id, title, status, output_key, created_at FROM episodes WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
  )
    .bind(userId, 50)
    .all<EpisodeRow>();
  return results;
}

// 3) 쓰기: run() -> meta.changes 확인 (undefined 금지 -> ?? null)
export async function markEpisodeReady(
  env: Env,
  episodeId: string,
  outputKey?: string,
): Promise<boolean> {
  const res = await env.DB.prepare(
    "UPDATE episodes SET status = 'ready', output_key = ? WHERE id = ?",
  )
    .bind(outputKey ?? null, episodeId)
    .run();
  return res.meta.changes > 0;
}

// 4) 원자적 배치 트랜잭션: batch([...]) — 하나라도 실패하면 전체 롤백
export async function createEpisodeWithTracks(
  env: Env,
  episode: { id: string; userId: string; title: string; createdAt: number },
  tracks: Array<{ id: string; speaker: string; key: string }>,
): Promise<void> {
  const insertEpisode = env.DB.prepare(
    'INSERT INTO episodes (id, user_id, title, status, output_key, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(episode.id, episode.userId, episode.title, 'recording', null, episode.createdAt);

  const insertTrackStmt = env.DB.prepare(
    'INSERT INTO tracks (id, episode_id, speaker, r2_key) VALUES (?, ?, ?, ?)',
  );

  try {
    await env.DB.batch([
      insertEpisode,
      ...tracks.map((t) => insertTrackStmt.bind(t.id, episode.id, t.speaker, t.key)),
    ]);
  } catch (err) {
    // UNIQUE 제약 위반, D1_TYPE_ERROR, D1_ERROR 등이 여기서 잡힘 (전체 롤백 완료 상태)
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`D1 batch failed: ${msg}`, { cause: err });
  }
}
```
