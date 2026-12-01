# 구현 계획 v2 — Codex 적대적 검증 반영판 (임시 — 구현이 끝나면 지운다)

인프라 기준: [`docs/infra-map.json`](infra-map.json). 기본 녹화/통화 기획: [`docs/PLAN.md`](PLAN.md).
기존 v1 계획에 대한 Codex CLI 적대적 검증(`/tmp/codex-adversarial-review.md`)의 P0~P2 결함을 반영해 **트랙 분리 · 보안 계약 우선 · R2/D1 경계 분리 · 워커 내결함성 계약 · Negative 테스트 게이트**로 재설계했다.

---

## 핵심 변경점 (v1 → v2)

1. **12/6 실전 녹화 경로와 SaaS 전환을 트랙으로 분리**: 한꺼번에 갈아엎지 않고 **Track 0(실전 보호) → Track 1(보안 계약 + SaaS 가입/베타/랜딩) → Track 2(Mac mini 워커 + 스트리밍 다운로드)** 순으로 나눈다. 기존 `pnpm cli pull/assemble/clean`은 삭제하지 않고 운영 fallback으로 영구 유지한다.
2. **R2 JSON과 D1의 역할 분리 (이중 원본 방지)**:
   - **D1(또는 선택 DB)**: `users`, `beta_applications`, `episode_access`(회차 소유자·초대 버전·한도), `assemble_jobs`만 담당한다.
   - **R2 JSON**: 기존 `episode.json`, `participants/`, `takes/`를 단일 원본으로 유지해 녹화실·`cli/pull.ts` 호환성을 깨지 않는다.
3. **공개 베타 전 필수 보안 계약(P0-2, P0-3) 선반영**:
   - `join` 시 서버가 `participantId`와 서명된 `participantToken`을 발급하고, `/api/upload-url`은 클라이언트 입력 대신 토큰의 `participantId`만 신뢰한다(타인 트랙 덮어쓰기 차단).
   - 진행자 권한은 무기한 `host` 링크에서 **로그인 세션 + 최신 `users.status === 'approved'` + 회차 소유권**으로 전환하고, 초대 링크는 **guest 전용 + 만료(`exp`)**로 축소한다.
   - LiveKit `take-start/stop` 신호는 서버가 내려준 `hostIdentity` 발신만 수락한다.
   - 프로덕션 `STORAGE` 미설정 시 `.data`로 떨어지는 fail-open 차단, `dev-login`은 `VERCEL=1` 무조건 404 + 전용 시크릿 요구.
4. **D1 직접 REST 호출 제거 (결정 필요)**: Cloudflare 공식 권장대로 D1을 유지하면 **내부 Cloudflare Worker(`D1 Gateway`, D1 binding)**를 두거나, 외부 앱용 DB(**Neon Postgres / Turso**)로 교체한다.
5. **워커 큐 & 대용량 스트리밍 계약 명시(P0-5, P0-6)**:
   - Job state machine: `(episode_id, take_id, generation)` unique, `lease_owner`, `lease_expires_at`, `heartbeat_at`, `attempt`, 조건부 원자적 claim, SIGTERM 시 ffmpeg 정리.
   - 결과 저장: `results/{episodeId}/{takeId}/{jobId}/` 네임스페이스 분리(`clean` 충돌 방지), **`Storage.uploadFile()` S3 Multipart 스트리밍 업로드**(메모리 `putBytes` 금지), 모든 파일 검증 후 **`manifest.json` 마지막 업로드 → `succeeded` 전환**.
   - 브라우저 다운로드: Presigned GET → `response.body` 스트리밍(`arrayBuffer()` 금지).
   - Mac mini 전용이므로 `cli/assemble.ts`의 Linux `libx264` 분기는 범위에서 제거.
6. **검증 게이트 확장**: happy-path 1개뿐 아니라 보안 negative test + 워커 동시성/장애 복구 test + 실제 환경 smoke test를 완료 조건에 포함한다.

---

## 끝 상태 (트랙별 게이트)

- **Track 0 (12/6 실전 보호)**: 현재 녹화 경로가 태그로 동결되고, 프로덕션 `STORAGE` fail-open이 차단되며, 운영 R2에서 3인 녹화 → `pnpm cli pull` fallback이 통과한다.
- **Track 1 (SaaS 베타 · 보안 · 랜딩)**: 로컬 E2E에서 `랜딩(/) → 로그인 → 베타 신청(Discord 페이로드·allowed_mentions 차단·중복 멱등) → /admin 승인 → /dashboard 회차 생성 → 진행자(세션) + 게스트(무로그인 링크, 서버 발급 participantToken) 3인 녹화`가 통과하고, **보안 negative test**(타인 `participantId` 업로드 403 · guest의 take 시작 403 · 승인 취소 세션 거부 · OAuth `state`/`nonce` 위조 거부 · `dev-login` 차단)가 전부 통과한다.
- **Track 2 (Mac mini 워커 · 웹 다운로드)**: `결과 화면 [결과 만들기] → pnpm worker --once (lease/heartbeat/multipart/manifest-last) → 웹 스트리밍 다운로드 200 OK`가 통과하고, **워커 장애 test**(동시 claim 1개만 성공 · 강제 종료 후 lease 만료 재회수 · 중복 요청 멱등 · 부분 업로드 비노출)가 전부 통과한다.

---

## 미룬 것 (나중에 할 순서)

1. **R2 Lifecycle Rule 자동 만료 적용** — `takes/` 원본과 `results/` 완성본의 보존 기간을 분리해 버킷 대시보드에서 적용(워커 재시도 중 원본 조기 삭제 방지)
2. **Discord outbox 재시도 워커 & 워커 장애 알림** — Track 1에서는 DB 커밋 후 비동기 fire-and-forget + 실패 로깅까지
3. **1시간 실제 장비 녹화 · 반향 제거 · 싱크 40ms 정밀 실측 · 탭 강제 종료 복구** — Track 0/별도 실기기 리허설 트랙
4. **이메일 승인 알림 · 유료 결제 · 고급 사용량 대시보드** — `users.status`와 월 회차/참가자 상수 한도 구조만 지금 반영
5. **회차 메타데이터(`episode.json`)의 R2 → DB 완전 이관** — 녹화 안정화 후 별도 마이그레이션
6. **맥미니 `launchd` 실제 상시 등록** — plist 템플릿만 생성, 배포 시 등록

---

## 내가 준비할 것 (착수 전 결정 + 배포 시 준비)

### 착수 전 아키텍처 결정 (2건)
1. **실행 우선순위**: Track 0(12/6 실전 보호·R2 배포)부터 끝낼지, 새 브랜치에서 Track 1(SaaS 기반) 코드를 먼저 진행할지
2. **DB 경로(P0-4)**:
   - (A) **Cloudflare D1 + 얇은 `D1 Gateway` Cloudflare Worker** 추가 (인프라 맵에 서버 노드 1개 추가)
   - (B) **외부 앱용 DB로 교체** (Neon Postgres 또는 Turso — 추가 Worker 없이 Vercel + Mac mini에서 직접 연결)

### 운영(`podroom.now`) 배포 시 필요한 키·설정 (로컬은 우회로 검증)
1. **Google OAuth 2.0 클라이언트** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, 콜백 `https://podroom.now/api/auth/google/callback`, 프로덕션 게시)
2. **Cloudflare R2** (버킷 `podcast-room`, CORS `PUT`/`GET`, `R2_*`) + **선택한 DB**(`D1 Gateway URL + Token` 또는 `DATABASE_URL`)
3. **Discord Webhook URL** (`DISCORD_WEBHOOK_URL`)
4. **운영자 식별자 & 세션 비밀키** (`ADMIN_GOOGLE_SUBS` 또는 초기 부트스트랩 이메일, `SESSION_SECRET`)
5. **Vercel 도메인 연결** (`podroom.now`)

---

## Graph WBS (트랙 분리 + 얇은 계약 허브)

```mermaid
flowchart TD
  T0["Track 0 · 12/6 실전 보호<br/>태그 동결 · STORAGE fail-open 차단 · R2/CLI 검증"]

  R["R 독립 조사<br/>Next 16 Auth · OIDC 검증 · S3 Multipart · FS API<br/>(docs/research/saas-notes.md)"]

  subgraph T1["Track 1 · 보안 계약 + SaaS 베타 (기존 R2 JSON·CLI 호환 유지)"]
    S1["1-S1 스캐폴딩·스텁 + DB migration SQL<br/>typecheck 통과 · 커밋"]
    S2["1-S2 import 그래프 분류"]
    C1["1-H 얇은 계약 허브<br/>DB 스키마 · Auth/권한 · Participant 토큰"]
    LA["잎 A · OAuth(OIDC) · 세션 · dev-login(fail-closed)"]
    LB["잎 B · Beta 신청(rate limit·Discord) · Admin API"]
    LC["잎 C · 참여자 업로드 바인딩 · Host 세션 전환<br/>(token·join·take·upload-url·session.ts)"]
    LD["잎 D · 랜딩 · 법적 페이지(필수 고지 포함)"]
    LE["잎 E · 대시보드 · 베타 신청 · 어드민 화면"]
    V1["1-V Track 1 검증<br/>typecheck + build + Happy & Security Negative Tests"]

    S1 --> S2 --> C1
    R -.스펙.-> C1
    C1 --> LA & LB & LC & LD & LE
    LA & LB & LC & LD & LE --> V1
  end

  subgraph T2["Track 2 · Mac mini Media Worker + 스트리밍 결과 전달"]
    C2["2-H 워커·스토리지 계약 허브<br/>Job State Machine(lease/heartbeat) · Storage.uploadFile(Multipart) · results/ 키"]
    LF["잎 F · Assemble API · dev-download · clean 네임스페이스 보호"]
    LG["잎 G · 워커 멀티파트 업로드(manifest-last) · 폴더 스트리밍 저장"]
    AS2["2-AS 조립 · worker/index.ts(claim/heartbeat/SIGTERM) · ResultScreen"]
    V2["2-V Track 2 검증<br/>Happy + 동시 claim · kill/lease 회수 · partial 비노출 테스트"]

    C2 --> LF & LG & AS2
    LF & LG & AS2 --> V2
  end

  T0 --> S1
  V1 -->|실패| FX1["담당 에이전트 이어서 수정"] --> V1
  V1 -->|통과| C2
  V2 -->|실패| FX2["담당 에이전트 이어서 수정"] --> V2
  V2 -->|통과| LIVE["실환경 Smoke<br/>R2 · DB · Google OAuth · Mac mini 상시 확인"]
```

---

## 작업 표

### Track 0 — 12/6 실전 녹화 보호
| ID | 작업 | 대상 파일 | 담당 | 완료 기준 |
|---|---|---|---|---|
| T0 | 녹화 경로 동결 · fail-open 차단 | `src/server/env.ts` · git tag | 메인 | 프로덕션 `STORAGE !== 'r2'` 시 즉시 throw, 기존 `pnpm cli selftest` 통과 |

### Track 1 — 보안 계약 + SaaS 오픈베타 기반
| ID | 작업 | 대상 파일 | 담당 | 완료 기준 |
|---|---|---|---|---|
| R | 외부 스펙 조사 (OIDC ID token 검증/`jose`, S3 Multipart `@aws-sdk/lib-storage`, Next 16 쿠키·Origin, FS API 스트리밍) | `docs/research/saas-notes.md` | 조사 에이전트 | 계약 허브·잎이 참조할 검증 스펙 정리 |
| 1-S1 | Track 1 스텁 + DB migration SQL | 신규 파일 + `db/migrations/0001_saas.sql` | 메인 | `pnpm typecheck` 0 오류, 커밋 |
| 1-S2 | import 그래프 분류 | `scripts/import-graph.mjs` | 메인 | 허브·조립·잎 표 보고 |
| 1-H | 얇은 계약 허브 구현 | `src/shared/{types,keys}.ts` · `src/server/{env,db,auth,token,http,discord}.ts` · `src/client/api.ts` | 메인 | `pnpm typecheck` 0 오류, 계약 고정 커밋 |
| A | Google OAuth(PKCE+state+nonce+ID token 검증) · 세션 · dev-login(fail-closed) | `src/app/api/auth/{google,google/callback,me,logout,dev-login}/route.ts` | 잎 A | 맡은 파일 `typecheck` 0 + `VERCEL=1` 404 보장 |
| B | 베타 신청(중복 멱등·길이/rate limit·Discord `allowed_mentions:[]`) · 어드민 API | `src/app/api/beta/apply/route.ts` · `src/app/api/admin/applications{,/[userId]}/route.ts` | 잎 B | 맡은 파일 `typecheck` 0 + Origin/세션 검증 |
| C | 보안 권한 전환(서버 발급 `participantId`+토큰 바인딩, host 세션 권한, guest 초대 만료, LiveKit hostIdentity 검증) | `src/app/api/episodes/route.ts` · `src/app/api/episodes/[id]/{route,join/route,take/route}.ts` · `src/app/api/upload-url/route.ts` · `src/client/session.ts` · `src/screens/EpisodeFlow.tsx` | 잎 C | 맡은 파일 `typecheck` 0 + 기존 녹화실 동작 유지 |
| D | 랜딩 · 개인정보처리방침 · 이용약관 (수집항목·외부제공처·보관기간·삭제절차·녹화동의·연락처·버전 포함) | `src/screens/LandingScreen.tsx` · `src/app/{page,privacy/page,terms/page}.tsx` | 잎 D | 맡은 파일 `typecheck` 0 + 법적 필수 항목 체크 |
| E | 대시보드 · 베타 신청서 · 어드민 화면 | `src/screens/{BetaApplyScreen,DashboardScreen,AdminScreen}.tsx` · `src/app/{dashboard,admin}/page.tsx` | 잎 E | 맡은 파일 `typecheck` 0 + 모노크롬 스튜디오 스타일 |
| 1-V | Track 1 검증 (Happy + Security Negative Tests) | `cli/selftest.ts` + 보안 테스트 스크립트 | 메인 | 타인 upload 403 · guest take 403 · 승인취소 거부 · state/nonce 거부 · 전체 E2E 통과 |

### Track 2 — Mac mini Media Worker + 웹 스트리밍 다운로드
| ID | 작업 | 대상 파일 | 담당 | 완료 기준 |
|---|---|---|---|---|
| 2-H | Job State Machine(lease/heartbeat/idempotency) · `Storage.uploadFile`(S3 Multipart) · `results/` 키 | `src/shared/keys.ts` · `src/server/{storage,jobs}.ts` · `db/migrations/0002_jobs.sql` | 메인 | `pnpm typecheck` 0 오류, 계약 고정 커밋 |
| F | Assemble API(readiness·멱등·presigned GET) · dev-download · `clean` 결과 경로 보호 | `src/app/api/episodes/[id]/assemble/route.ts` · `src/app/api/dev-download/route.ts` · `cli/clean.ts` | 잎 F | 맡은 파일 `typecheck` 0 + `clean`이 `results/` 오삭제 안 함 |
| G | 워커 멀티파트 업로드(manifest-last) · 브라우저 스트리밍 폴더 저장 · launchd 예시 | `worker/upload-result.ts` · `src/client/folder-download.ts` · `scripts/com.podroom.worker.plist.example` | 잎 G | 맡은 파일 `typecheck` 0 + `arrayBuffer()`/`putBytes()` 미사용 |
| 2-AS | 조립: `worker/index.ts`(원자적 claim·heartbeat·SIGTERM·캐시 정리) · `ResultScreen` · E2E | `worker/index.ts` · `src/screens/ResultScreen.tsx` · `src/app/[episode]/result/page.tsx` · `package.json` · `cli/selftest.ts` | 메인 | `typecheck` 0 + `build` 통과 |
| 2-V | Track 2 검증 (Happy + 장애/동시성 테스트) | 워커 장애 테스트 + 전체 E2E | 메인 | 동시 claim 1개만 성공 · kill 후 lease 재회수 · 중복 retry 1건 · partial 비노출 · 200 다운로드 통과 |

---

## 실패 시 경로

- **잎 실패**: 담당 표의 기존 에이전트에게 실패 로그·원인 추정·확인 명령을 보내 이어서 수정(새 에이전트 금지).
- **같은 파일 2회 실패**: 오케스트레이터가 계약 허브(`1-H` 또는 `2-H`) 문제부터 재점검.
- **실환경 미검증 명시**: 로컬 우회 테스트 통과로 배포 완료를 선언하지 않고, 실제 R2 · DB · Google OAuth · Mac mini 상시 워커 smoke test를 별도 최종 게이트로 분리한다.
