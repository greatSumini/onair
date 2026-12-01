# 점검 후속 개선 작업 계획 (임시 — 끝나면 지운다)

2026-12-01 마피아MCP 점검 결과 중 "B #1(보관 기간 자동 파기) 외 전부"를 처리하는 진행 기준. 대화가 요약돼도 이 파일로 이어 간다.
3차 수정: Codex CLI 적대적 검토(2026-12-01 22:38)와 랜딩 커밋 완료(`ac8e7f0`)를 반영했다. 반영·반려 내역은 맨 아래에 있다.

## 전제 · 범위

- **B #1 제외**: 자동 파기는 R2 Lifecycle Rule로 처리한다(`docs/PLAN.md` 남은 할 일). 코드로 만들지 않는다.
- **문서·랜딩 작업은 다른 세션이 이미 커밋·푸시함** (`326f74e` · `1e259af` · `8493d27` · `ac8e7f0`).
  - `main`은 현재 깨끗하고 `package.json`과 `pnpm-lock.yaml`도 동기화돼 있다.
  - 문서는 README·PLAN·infra-map 3개만 유지하고, 새 문서나 AGENTS.md 프로젝트 절은 만들지 않는다.
- **범위 밖**
  - 2절(Dashboard·Admin·Check 분리, 레이트 리밋, D1 게이트웨이 토큰 분리, CI, 마이그레이션 일반화)
  - lint 도입: `strict` typecheck와 유닛 테스트로 대신한다.
- **일정 제약**: 12/3·12/5 실기기 리허설, **12/6 EP03 실사용(3인)**.
  - **M1(리허설 전)**: 실제 녹화·합치기에서 데이터가 사라지거나 잘못 확정되는 경로 + **S1(큐 재시도 상한·만료 작업 자동 `failed` 정리 · `JobConflictError` 분리)**까지 처리한다. 카메라는 현행대로 필수(오디오 전용 게스트 미허용). `upload-url` 요청 스키마와 `worker/*`는 건드리지 않는다. (단 M1 머지 시 운영 워커는 quiesce 후 재시작한다.)
  - **M2(EP03 이후)**: 나머지 서버 안전장치(S2~S11), 구조 정리(`src/media`·화면 분리·중복/죽은 코드 제거)를 진행한다.

## 실행 환경

- **운영 워커가 이 작업 트리에서 돈다.**
  - `~/Library/LaunchAgents/com.podroom.worker.plist`의 WorkingDirectory가 이 레포이고 KeepAlive·`NODE_ENV=production`·`.env.worker`(운영 D1·R2)로 실행 중이다.
  - 메인 체크아웃이 바뀌면 워커 재시작 시 운영에 반영된다.
- **포트 3210에는 다른 `next dev`가 떠 있다.** Next 16 dev는 같은 폴더에서 두 개를 띄울 수 없다.
- **`.env.local`의 LiveKit은 Cloud**, `cli`는 `.env.cli`를 읽는다.

**작업 격리 규칙**
- 모든 구현과 검증은 **git worktree** `../podcast-room-improve`(브랜치 `improve/m1`, 이후 `improve/m2`)에서 한다.
  - worktree에는 `.env.*`가 없어 기본값(local 저장소·sqlite·로컬 LiveKit)으로 돈다. `.env.*`는 복사하지 않는다.
  - 이 파일(`docs/ORCHESTRATION.md`)은 untracked이므로, worktree를 만들 때 `improve/m1` 첫 커밋으로 복사해 에이전트가 worktree 안에서 읽게 하고 M2 끝에 지운다.
- **되돌리기 태그**: 착수할 때 `ac8e7f0`에 `v1-saas-beta`를 붙인다(로컬 태그). `v0-recording-stable`(c91878f)은 SaaS 이전이라 쓰지 않는다.
- **머지·워커 재시작·Vercel 푸시는 사용자가 정한다.** 특히 M2 워커 변경 배포는 **워커 quiesce(running job 0 확인) → 머지·재시작 → 웹 배포** 순서를 따른다.

## 끝 상태

- **M1 (12/3 리허설 전)**: `improve/m1`에서 아래가 끝나고, worktree(포트 3310)에서 `pnpm check` · `verify:saas` · 3인 selftest · 장치 끊김 시나리오 · `pnpm build`가 통과한다.
  - 업로드 미완료 상태 합치기 차단(+ 강제 탈출구)과 완료된 take 재합치기 버튼
  - 녹화 중 장치 끊김 감지·복구, `skew` 계산 `-01` 하드코딩 수정
  - 나가기 후 재입장(전체 페이지 이동), unmount·시작 실패 정리, OPFS 실패/폴백 경고, 녹화실 `beforeunload`·경고·실제 트랙 사양 표기, 결과 화면 take 전환 혼선 수정, meta `timesliceMs` 수정
- **M2 (12/6 EP03 이후)**: 서버 안전장치(S1~S11)와 구조 정리(`src/media` · 화면 분리 · 중복/죽은 코드)가 끝나고 같은 검증 + R2/D1 확인을 통과한다. worktree와 이 파일을 지운다.

## 미룬 것

1. R2 Lifecycle Rule(사용자 운영)
2. 워커 전용 체크아웃 분리(개발 트리와 운영 워커 분리 — M2 끝에 제안)
3. 2절 항목, `episode.json` 원자성, 월간 한도 경쟁 상태

## 사용자가 준비할 것

| 시점 | 항목 | 기본값 / 비고 |
|---|---|---|
| M1 착수 전 | M1 축소 범위 승인 + 선택 후보(S1 큐 상한) 포함 여부 | S1 제외(M2로) |
| M1 착수 전 | 오디오 전용 게스트 허용 여부 | 허용 안 함(현행) |
| M1 완료 후 | `improve/m1` 메인 머지 및 배포 결정 → 12/3·12/5 실기기 1시간 리허설 | 자동 머지·배포 안 함 |
| M2 착수 전 | R2 스모크 테스트 허락(ContentLength 서명 검증용 `_smoke/` 1건) | 허락 없으면 서명 강제 보류 |
| M2 착수 전 | Vercel 환경변수(`ALLOW_DEV_DEFAULTS` 포함 필수값) 및 운영 SaaS 이전 회차 유무 확인 | 확인 전까지 레거시 분기 삭제 보류 |

## Graph WBS

```mermaid
flowchart TD
  P0["P0: 태그 v1-saas-beta(ac8e7f0) · worktree · 계획 파일 복사 · pnpm install"] --> H1["H1 check 스크립트(0건 실패 가드) · M1 기준 계약"]
  H1 --> A["트랙 A(직접 또는 에이전트 1): 합치기 업로드 완료 가드 + 재합치기"]
  H1 --> C["트랙 C(에이전트 2): 녹화 손실 경로 + 결과/녹화실 버그"]
  A --> O["직접: selftest 장치 끊김 시나리오"]
  C --> O
  O --> V1["V1 검증 (worktree 포트 3310, readiness·trap, 종료 후 build)"]
  V1 -->|"실패"| BACK["담당자에게 로그·원인과 함께 되돌림"]
  BACK --> V1
  V1 --> ASK["사용자 머지·배포 → 12/3·12/5 실기기 리허설"]
  ASK --> GATE{"EP03(12/6) 끝?"}
  GATE -->|"예"| M2["M2: S1~S11 서버 안전장치 · H2 src/media · 화면 분리 · 정리"]
  M2 --> V2["V2 검증 (V1 + R2 스모크 + D1 확인)"]
  V2 --> END["README check 1줄 · infra-map · worktree·이 파일 삭제"]
```

## 공통 규칙

- 작업 위치는 `../podcast-room-improve`뿐이다. 메인 체크아웃은 읽지도 쓰지도 않는다.
- 서브에이전트는 `git add`·`git commit`·dev 서버 실행을 금지한다.
- 한 파일의 담당자는 하나다. `src/shared/types.ts`는 H1 계약 확정 후 동결이며 변경 필요 시 "변경 요청"으로 보고한다.
- 위험 항목은 테스트를 먼저 쓴다.

## M1 — 12/3 리허설 전 (녹화·합치기 무손실에 집중)

> M1은 서버 운영 워커(`worker/*`, `src/server/jobs.ts`)와 `upload-url` 요청 스키마를 건드리지 않는다(단, 사용자가 S1을 M1에 넣기로 고르면 S1만 추가).

### H1 검사 · 계약 고정 (직접)

| ID | 작업 | 완료 기준 |
|---|---|---|
| H1-a | `package.json`에 `check` 스크립트 추가: `tsc --noEmit && tsc -p cf-d1-gateway --noEmit && node scripts/run-tests.mjs`. `tsconfig.json` include에 `scripts/**/*.ts` 추가. `scripts/run-tests.mjs`는 매치된 `*.test.ts`가 0개면 non-zero로 실패한 뒤 `node --import tsx --test`를 실행한다 | 0개 파일일 때 실패, 정상 실행 시간 기록 |
| H1-b | M1 계약 고정: `shared/types.ts`에 `AssembleRequest.force?: boolean`·`IncompleteTrackSummary` 추가; `client/devices.ts`로 `CheckResult` 이동; `client/session.ts` 상태에 `lostTracks: TrackId[]` · `storageDegraded: boolean` 추가 | typecheck 통과, 커밋 |

### 트랙 A — 합치기 무손실 가드 (직접 또는 에이전트 1)

**담당 파일:** `src/app/api/episodes/[id]/assemble/route.ts`, `src/shared/summary.ts`, `src/shared/summary.test.ts`, `src/app/api/episodes/[id]/assemble/route.test.ts`, `src/client/api.ts`(assemble `force` 옵션만)

| ID | 작업 | 테스트 / 완료 기준 |
|---|---|---|
| A1 | **업로드 미완료 시 합치기 차단.** `POST /api/episodes/[id]/assemble`에서 take의 참가자 트랙 목록을 검사해 미완료 트랙(`meta.endedAtMs === null` 또는 `uploadedChunks < meta.chunkCount`)이 있고 `body.force !== true`면 `409`와 미완료 요약을 돌려준다. `force: true`일 때만 큐에 넣는다 | `route.test.ts`: 미완료 트랙 있으면 409, `force: true`면 200, 모두 완료면 200 |
| A2 | **`skew` 계산 `-01` 하드코딩 수정.** `shared/summary.ts:15`의 `deriveTakeSummary`가 `-01` 대신 각 참가자·kind(mic/cam)의 유효한 meta 중 `startedAtMs`가 가장 이른 트랙을 쓰도록 고친다 | `summary.test.ts`: `-01` 없고 `-02`만 있거나 다중 구간(`mic-01`+`mic-02`)일 때 정확한 skew 산출 |

### 트랙 C — 녹화 손실 경로 + 화면 버그 (에이전트 2)

**담당 파일:** `src/client/{session,recorder,chunk-store,devices}.ts`, `src/screens/{EpisodeFlow,DoneScreen,CheckScreen,RoomScreen,ResultScreen}.tsx`, `src/components/room/*`

| ID | 작업 | 테스트 / 완료 기준 |
|---|---|---|
| C1 | **녹화 중 마이크·카메라 끊김 감지·복구.** `recorder.ts`에 `onEnded` 추가, `session.ts`는 `lostTracks`에 추가. `switchDevice`(`session.ts:338`)는 `current.readyState === 'ended'`면 같은 `deviceId` 조기 반환을 건너뛰어 재연결 허용. 개발 환경 전용 훅 `window.__podroomTest.endTrack(kind)`는 **`track.stop()`(실제 `readyState='ended'`) 후 `track.dispatchEvent(new Event('ended'))`** 호출(production 번들 제외) | 장치 끊김 시나리오: 실제 `readyState==='ended'` → 같은 deviceId 재선택 → `mic-02` 생성·업로드·합치기 통과 |
| C2 | **나가기 후 재입장.** `leave()` 뒤 DoneScreen의 "돌아가기"를 "다시 입장하기"로 바꾸고, 누르면 in-page 상태 전환 대신 **전체 페이지 이동(`window.location.assign(...)`)**으로 새 세션(check 단계)을 시작한다. 기존 uploader와 경합하지 않는다 | 끊긴 방으로 돌아가는 경로 0 |
| C3 | **unmount 정리.** `EpisodeFlow`가 unmount되면 `session.leave()` 호출. `enter` 진행 중 unmount면 취소 플래그로 생성된 session을 즉시 정리 | 리뷰 확인 |
| C4 | **세션 시작 부분 실패 정리.** `startSession`에서 `connectCall`·`publishMic`·`publishCam` 중 어디서든 실패하면 `call.disconnect()`와 `uploader.dispose()`(`online` 리스너 해제 포함) 호출 | 유닛(가짜 call): 실패 시 disconnect·dispose 호출 검증 |
| C6 | **OPFS 보호.** 세션 시작 시 `navigator.storage.persist()` 호출. `openChunkStore`가 메모리 저장소로 폴백할 때와 쓰기 실패할 때 모두 `storageDegraded = true` | 유닛: 폴백·쓰기 실패 모두 `storageDegraded` 반영 |
| C7 | **RoomScreen 경고·안전장치.** 끊긴 트랙 경고 + 장치 다시 고르기 버튼, 저장 공간(`storageDegraded`) 경고, notice 닫기 버튼, 녹화 중이거나 업로드 미완료 시 `beforeunload` 경고, 녹화 사양 문구를 실제 트랙 `getSettings()`에서 생성 | 시나리오 캡처 |
| C8 | **ResultScreen 3건.** (a) take 전환 시 `assemble` 상태 초기화 및 응답 `takeId` 검증(타 take 파일 저장 방지) (b) A1 UI: 미완료 트랙이 있으면 기본 합치기 대신 사유 표시 + 확인 모달 거친 "불완전한 상태로 강제 합치기", 그리고 `job.state === 'succeeded'`여도 **"다시 합치기"** 버튼 노출 (c) `ResultScreen.tsx:115` skew 계산도 가장 이른 유효 meta 사용 + `pnpm cli pull` 문구 제거 | take 혼선 불가, 완료 후 재합치기 가능, 캡처 확인 |
| C9 | **잔손질.** `CheckResult` import를 `@/client/devices`로 이동. meta의 `timesliceMs`에 실제 값(4000) 기록 | `src/client` → `src/screens` import 0 |

### 직접 — selftest 시나리오 (오케스트레이터 단독 소유)

| ID | 작업 |
|---|---|
| O1 | `cli/selftest.ts`에 `--scenario device-loss` 추가. 2인, 녹화 중 `__podroomTest.endTrack('mic')` → `readyState==='ended'` 확인 → 경고 UI 확인 → 같은 마이크 재선택 → `mic-02` 조각 업로드 및 합치기 manifest(`sourceTrackIds`에 `mic-01`, `mic-02` 포함) 확인 |
| O2 | `cli/selftest.ts`에 미완료 업로드 상태에서 assemble 409 → 업로드 완료 후 200 확인 추가. 조각 최대 크기도 로그에 기록 |

### V1 검증 (직접, worktree, 포트 3310)

```sh
# worktree 루트(../podcast-room-improve). trap으로 백그라운드 PID를 반드시 정리한다.
set -euo pipefail
export STORAGE=local DB=sqlite LOCAL_STORAGE_DIR=.selftest/data LOCAL_DB_FILE=.selftest/db.sqlite \
       LIVEKIT_URL=ws://127.0.0.1:7880 LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret APP_ORIGIN=http://localhost:3310

pnpm check

PIDS=()
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT

pnpm livekit >/tmp/pr-v1-livekit.log 2>&1 & PIDS+=($!)
pnpm exec next dev -p 3310 >/tmp/pr-v1-dev.log 2>&1 & PIDS+=($!)

# readiness 대기 (/api/time 200)
for i in $(seq 1 60); do
  curl -fsS http://localhost:3310/api/time >/dev/null 2>&1 && break
  sleep 0.5
done

pnpm verify:saas --url http://localhost:3310
pnpm cli selftest --url http://localhost:3310 --people 3 --seconds 20
pnpm cli selftest --url http://localhost:3310 --scenario device-loss

# dev/LiveKit을 종료한 뒤 build 실행 (자원·로그 분리)
cleanup
trap - EXIT
pnpm build
```

- 증거는 worktree `.selftest/<stamp>/`에 남긴다.
- 통과하면 `improve/m1`에 커밋하고 사용자에게 머지·배포 여부와 12/3 실기기 리허설 진행을 요청한다.

## M2 — 12/6 EP03 이후 (서버 안전장치 · 구조 정리)

| ID | 영역 | 작업 |
|---|---|---|
| S1 | 큐 | claim 시 `attempt < MAX` 검사. 상한 도달 + lease 만료 작업 `failed` 정리를 claim·enqueue(`ownerBusy` 앞)·상태 조회 모두에서 실행. `JobConflictError` 분리(`jobs.ts → http.ts` 제거). `jobs.test.ts`(`:memory:` + `resetDbForTest`, cwd 루트) |
| S2 | 워커 | ffmpeg `-progress pipe:1` 기반 **stall timeout**(정체 3분) + **hard cap**(45분)과 AbortSignal을 pull·`Upload({ abortController })`까지 전달. heartbeat false 시 중단. **SIGTERM 정상 종료는 attempt를 소모하지 않고 `queued`로 반환**. 시작 시 lease 없는 `.worker-tmp/*`만 정리. **배포 순서: 워커 quiesce(running=0) → 머지/재시작 → 웹 배포** |
| S3 | 보안 | `ALLOW_DEV_DEFAULTS`·`DEV_LOGIN_ENABLED` 제거(Vercel 필수 환경변수 사전 확인 + `verify-saas.ts` 동시 갱신). `env.test.ts` |
| S4 | 업로드 | **양방향 호환 additive 계약**: `UploadUrlRequest.items`는 유지하고 별도 `sizes?: Record<string, number>` 추가(구 서버·구 클라이언트 어느 조합도 400 안 남). `isTrackId`: `^(mic\|cam\|screen)-\d{2,3}$`(1~99). 크기 상한(조각 32MiB · meta 64KiB · dev-upload 스트리밍 계수), 번호 상한·take 상태(열림 또는 정지 24h) 409. ContentLength R2 서명은 운영 R2 `_smoke/` 1건 스모크 통과 후 적용. **오류 코드표**: 408/429/5xx/네트워크=일시(백오프), PUT 403=URL 1회 재발급(size 포함 캐시 키) 후 실패 시 영구, upload-url 403=`authExpired`(중단), 그 외 모든 4xx=영구 실패(OPFS 보존) |
| S5 | 정리 | 죽은 코드 제거: `signLinkToken`·`episodePath`·`requireAdmin`·`ADMIN_KEY`·`selftest adminKey`·`Db.batch`·게이트웨이 `/batch`(`verify-saas.ts` 동시 갱신). 레거시 분기(`requireLink`·`requireHost` 레거시 경로)는 운영 데이터 확인 후 제거 |
| S6 | 초대 | `POST /api/episodes/[id]/invite/rotate` + Dashboard 재발급 버튼. 기존 `participantToken`(6h)·LiveKit 토큰(3h) 잔존 한계를 주석·UI 안내에 명시 |
| S7 | 정원 | LiveKit `RoomServiceClient.listParticipants`(`requestTimeout ≤ 3s`로 failover 차단, not_found=0, 자기 identity 제외, 실패 시 기존 방식 폴백) |
| S9·S10 | 서버 | 헬퍼 중복 제거(`safeEqual`·`resolveOrigin`·월초 계산·`contentTypeOf`·`contentDisposition`, callback 이중 try/catch), 회차 생성 DB 실패 시 저장소 보상 삭제, `episodes.ts` 상단 주석 수정 |
| S11 | 복구 | `participantToken` 6시간 만료 뒤 재입장 시 서명 유효(7일 내)하면 기존 `participantId` 복구(OPFS 옛 조각 이어 올리기 보존) |
| H2 | 구조 | `git mv cli/{assemble,pull,manifest}.ts src/media/`, `src/boundaries.test.ts` 3줄 grep assert(`client→screens`, `jobs→http`, `worker→cli`) 활성화 |
| R1b·R2b·R4 | 화면 | ResultScreen·RoomScreen 분리(각 250줄 이하), `useTrackVideo`, `formatDateTime`·`formatBytes(0)` 통일 |
| C10 | 클라 | `reconcile` → `api.episodeStatus`, `describe()` 이중 번역 제거, 죽은 코드(`createEpisode` 오버로드·`getParticipantId`·`whenIdle`·`token`) 제거 |
| T | 테스트 | `token.test.ts` · `keys.test.ts` · `sanitizeNextPath` · discord 테스트 + M2 배포 후 D1 게이트웨이 동작 1회 실확인 |
| END | 마무리 | README 실행 명령에 `check` 1줄 추가, `infra-map.json`에 Server→LiveKit 반영, worktree·이 파일 삭제, 워커 전용 체크아웃 분리 제안 |

## 리스크와 대응

| 리스크 | 대응 |
|---|---|
| 작업 중인 코드가 운영 워커에 반영됨 | worktree에서만 작업. M1은 워커 코드를 건드리지 않음. 머지·워커 재시작은 사용자 결정 |
| 업로드 완료 전 합치기 클릭으로 게스트 조각 영구 누락 | M1 A1에서 서버 409 가드 + 강제 합치기 확인 모달 + 완료 후 재합치기 버튼 추가 |
| EP03 직전 변경이 녹화를 깨뜨림 | M1은 녹화·합치기 무손실 버그로만 축소. 3인 + 장치 끊김 시나리오 통과 후 머지, 되돌리기는 `v1-saas-beta`(`ac8e7f0`) |
| M2 구 워커↔신 웹 공존 시 큐 상한 무시 | quiesce(running=0) → 워커 재시작 → 웹 배포 순서 고정 |
| M2 업로드 계약 변경 시 구 서버↔신 클라이언트 400 | `items` 유지 + additive `sizes` 필드로 양방향 호환 |
| M2 고정 ffmpeg 타임아웃이 1시간 합치기를 오탐 종료 | `-progress` stall timeout(3분) + hard cap(45분), SIGTERM은 attempt 미소모 |
| `node --test`가 매치 0개인데 통과로 오판 | `scripts/run-tests.mjs`가 매치 0개면 실패 처리 |

## 3차 수정 반영 내역 (Codex 적대적 검토 → 검증 및 조치)

| Codex 지적 | 직접 검증 결과 | 조치 |
|---|---|---|
| #1 M1이 12/3 전에 과대함 | 타당. 서버 큐·업로드 스키마·죽은 코드를 리허설 직전에 넣으면 회귀 리스크가 큼 | **수용**: M1을 녹화·합치기 무손실 버그로 대폭 축소. S1~S6·경계 테스트는 M2로 이동(S1만 선택 후보로 제시) |
| #2 업로드 미완료 시 합치면 불완전 결과 확정 | **실제 확인**: `assemble/route.ts:65`는 `stoppedAtMs`만 보고, `ResultScreen.tsx:423`은 `succeeded` 후 버튼이 사라짐 | **수용(M1 최우선 A1)**: 서버 미완료 409 가드 + `force` 탈출구 + 완료 후 재합치기 버튼 |
| #3 C2 uploader 교대는 OPFS 쓰기 경합 | **실제 확인**: `uploader.ts:462` `dispose()`는 OPFS 쓰기 완료를 안 기다림 | **수용**: in-page 교대 폐기, 재입장은 전체 페이지 이동(`window.location.assign`) |
| #4 `dispatchEvent('ended')`는 `readyState` 미변경 | **실제 확인**: 합성 이벤트는 `readyState`를 `'live'`로 둠 | **수용**: 테스트 훅이 `track.stop()` 후 `dispatchEvent('ended')` 호출 |
| #5 worktree에 계획 파일 없음 + lockfile 불일치 | 절반 유효: 랜딩이 방금 커밋(`ac8e7f0`)돼 lockfile은 해소됨. 단 `ORCHESTRATION.md` untracked는 사실 | **수용**: 태그 기준을 `ac8e7f0`으로 갱신, worktree 첫 커밋에 계획 파일 복사 |
| #6 H3 단방향 호환 + 오류표 누락 | **실제 확인**: 구 `upload-url/route.ts:35`는 `{item,size}`에 400. uploader는 전체 무한 재시도 | **수용(M2 S4)**: additive `sizes` 맵으로 양방향 호환, 408/429/5xx vs 기타 4xx 명시 |
| #7 `isTrackId` 01~20 제한이 기존 탭 깸 | **실제 확인**: `session.ts:142`가 localStorage에서 무제한 증가 | **수용(M2 S4)**: `01~99`로 완화 |
| #8 S1/S2 공존·SIGTERM attempt·고정 타임아웃·Upload abort | **실제 확인**: `storage.ts:179` `Upload`에 `abortController` 없음 | **수용(M2 S2)**: quiesce 배포 순서, `-progress` stall+hard cap, SIGTERM attempt 보존, `abortController` 전달 |
| #9 S3/S5 verify-saas 회귀·Vercel 확인 | **실제 확인**: `verify-saas.ts:25`가 `ALLOW_DEV_DEFAULTS`·`ADMIN_KEY`·`DEV_LOGIN_ENABLED` 직접 조작 | **수용**: M2 이동 + `verify-saas.ts` 동시 수정 + Vercel 변수 사전 확인 |
| #10 `-02` 진단은 skew 계산 버그 | **실제 확인**: `ResultScreen.tsx:95`·`assemble.ts:245`는 이미 합산함. `summary.ts:15`·`ResultScreen.tsx:115`만 `-01` 하드코딩 | **수용(M1 A2·C8c)**: 가장 이른 유효 meta 선택 + 다중 구간 회귀 테스트 |
| #11~#13 V1 PID/readiness/trap, build 분리, `node --test` 0건 exit 0 | **실제 확인**: `node --test` 매치 0개 시 진짜 exit 0 | **수용**: V1 스크립트 보강, dev 종료 후 build, `scripts/run-tests.mjs` 0건 실패 가드 |
| 과잉 지적: C8(take 혼선)도 M1에서 빼라 | **부분 반려**: 10줄 내외 수정으로 위험이 거의 없고, 리허설에서 take를 2번 찍으면 바로 발생할 수 있음 | **M1 유지** |
