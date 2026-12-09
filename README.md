# OnAir (`onair.so`)

원격 팟캐스트 분리 녹화실. 브라우저에서 통화하면서 사람마다 마이크·카메라·화면 공유를 각자 원본 화질로 녹화하고, 조각 단위로 올린 뒤 시각을 0초에 맞춰 편집용 결과 폴더로 내보낸다.

- 서비스: `https://onair.so` (오픈베타 · PC의 Chrome·Edge·웨일·Safari·Firefox, 레포 `greatSumini/onair` — 옛 이름 `podcast-room`)
- 기획 · 설계 결정: [`docs/PLAN.md`](docs/PLAN.md)
- 인프라 맵: [`docs/infra-map.json`](docs/infra-map.json)
- 사용자용 API · MCP · CLI 문서: `https://onair.so/docs` (내용 원본 `src/content/developer-docs.ts` — 화면 `src/app/docs/page.tsx`와 에이전트용 `/docs.md`가 같이 읽는다)

## API · MCP · CLI (사용자용)

세 입구 모두 대시보드에서 발급한 개인 API 키(`oak_…`, 기존 `prk_…` 호환, D1 `api_keys`에 해시만 저장)로 인증하고, 업무 로직은 `src/server/service.ts` 한 곳을 부른다. 웹 라우트(`/api/*`, 세션 쿠키)도 같은 함수를 쓴다.

- REST API: `/api/v1/*` (`src/app/api/v1`)
- MCP: `/api/mcp` — 무상태 Streamable HTTP, 도구 정의는 `src/server/mcp.ts`
- CLI: `packages/onair/bin/onair.mjs` 파일 하나가 원본이며 단일 실행 파일로 배포한다(의존성 없음, npm 배포는 보류)
  - 단일 실행 파일(Node 불필요): `curl -fsSL https://onair.so/install.sh | sh` · Windows `irm https://onair.so/install.ps1 | iex` · 업데이트 `onair update`
- CLI 릴리스 순서: ① `packages/onair/package.json`과 `onair.mjs`의 `VERSION`을 같이 올린다 ② `pnpm release:cli --env ../podcast-room/.env.worker` — Bun으로 7개 플랫폼을 묶어 R2 `cli/<버전>/`에 올리고 `cli/latest.json`을 마지막에 바꾼다(같은 버전 재배포는 거부) ③ `gh workflow run cli-install.yml`로 Windows · Intel mac · Linux 실제 설치를 확인한다
  - 설치 스크립트 본문은 `src/server/cli-release.ts`, 플랫폼 목록은 `src/shared/cli-release.ts`
  - mac 실행 파일은 공증하지 않는다(Developer ID 인증서 없음). `curl`·`onair update`로 받으면 격리 속성이 안 붙어 실행되지만 브라우저로 받으면 Gatekeeper가 막는다 — 다운로드 링크를 화면에 걸지 않는다
  - Alpine(musl)은 `apk add libstdc++ libgcc`가 있어야 실행된다(설치 스크립트가 안내)
  - R2 Lifecycle Rule을 걸 때 `cli/` prefix는 만료 대상에서 뺀다
- 운영자용 `pnpm ops`(`cli/`)는 저장소 키를 직접 쥔 별개 도구다(pull · clean · selftest)
- 녹화 시작·정지는 세 입구에 넣지 않는다(참가자가 모르는 채 녹화되는 것을 막는다)
- 검증: 격리 환경으로 띄운 로컬 서버에 `pnpm verify:api --url http://localhost:3299` (서버와 같은 `STORAGE`·`DB`·`LOCAL_*` 환경값 필요)

## 외부 인프라 설정 (코드에 없는 운영 매핑)

- **도메인 `onair.so`**: 등록기관 호스팅케이알(hosting.kr, 최수민 계정) · 네임서버 Cloudflare `denver.ns.cloudflare.com`, `irma.ns.cloudflare.com` (`podroom.now`는 Cloudflare 존 그대로)
- **Vercel**: 프로젝트 `podcast-room` → `https://onair.so` · 함수 리전 `icn1`(서울, 프로젝트 설정 Functions Region — D1·R2가 APAC이라 미국 리전이면 요청마다 태평양을 왕복한다) (`www.onair.so`·`podroom.now`는 Vercel 도메인 설정에서 `onair.so`로 308 리다이렉트, 안정 녹화 백업 태그 `v0-recording-stable`)
- **Cloudflare** (`cursormatfia@gmail.com`):
  - 존 `onair.so` (Free): `A @ 76.76.21.21`, `CNAME www cname.vercel-dns.com` — 둘 다 DNS only(프록시를 켜면 Vercel 인증서 발급이 막힌다)
  - Email Routing: `support@onair.so` → `cursormatfia@gmail.com` (MX·SPF·DKIM은 Email Routing이 넣은 잠금 레코드, 나머지 주소는 catch-all 비활성)
  - D1 `podcast-room` (`d1c4c756-1e70-4feb-90a1-7d8b7e9ab81b`)
  - Worker `podroom-d1-gateway` (`https://podroom-d1-gateway.greatsumini.workers.dev`)
  - R2 `podcast-room` (APAC · CORS `https://onair.so`, `http://localhost:3210` `GET/PUT/HEAD` · 전용 토큰 `podcast-room-prod`)
- **Google Cloud**: 프로젝트 `podroom` (`able-imprint-516412-f4`) · OAuth 동의 화면 `프로덕션 단계`(외부 공개) · 앱 이름 `OnAir` · 승인된 도메인 `podroom.now`, `onair.so` · 리디렉션 URI `https://onair.so/api/auth/google/callback`(옛 `podroom.now` 것도 남겨 둠)
- **분석 도구** (Vercel Production 환경변수 `NEXT_PUBLIC_GA_ID`·`NEXT_PUBLIC_CLARITY_ID`·`NEXT_PUBLIC_POSTHOG_KEY`, 실을 화면 목록은 `src/client/analytics.ts`):
  - Google Analytics 4: 계정·속성 `OnAir` (`greatsumini@gmail.com`), 웹 스트림 `G-7DHRY9WK80` — 유입·페이지 조회
  - Microsoft Clarity: 프로젝트 `OnAir` (`zn3wr6knz1`, Google 로그인 `greatsumini@gmail.com`) — 히트맵·세션 녹화(세션 녹화는 여기만)
  - PostHog Cloud US: 조직·프로젝트 `OnAir` (`786358`, Google 로그인 `greatsumini@gmail.com`) — 이벤트 분석. 서버 이벤트는 `src/server/analytics.ts`(회차 생성·녹화 시작/정지·합치기·API 키·웹훅·API 호출 입구별)
  - Google Search Console: 도메인 속성 `onair.so` (`greatsumini@gmail.com`, Cloudflare TXT `google-site-verification` — 지우면 인증이 풀린다)
    - `https://onair.so/sitemap.xml` 제출(2026-12-03). 공개 페이지(sitemap·llms.txt·각 페이지 title·description·canonical)를 늘릴 때는 `src/content/site-pages.ts` 한 곳에 더한다. 회차 링크는 noindex, 회차 id 형식(`isEpisodeId`)이 아닌 최상위 주소는 404
  - 네이버 서치어드바이저: 사이트 `https://onair.so` (네이버 로그인 `greatSumini`) · 소유확인은 `src/app/layout.tsx`의 `naver-site-verification` 메타 태그(지우면 풀린다)
  - 네이버 검색광고: 개인 광고주 계정 `OnAir` (`2671991`, 네이버 로그인 `greatSumini`) — 키워드 도구 검색량 조회용, 비즈머니 충전·광고 집행 없음. 조사 결과는 `docs/seo/keyword-research.md`
  - 녹화실(`/{회차}`)·결과·운영자 화면에는 싣지 않는다(녹화 중 CPU·업로드 보호, 게스트 미추적). 개인정보처리방침 v1.1에 위탁처로 적혀 있다
- **Sentry** (`cursormatfia@gmail.com`, Google 로그인): 조직 `onair-nt`(US 리전) · 프로젝트 `onair-web` — 웹·API 오류만 수집(성능 추적·세션 재생 끔, IP·쿠키·요청 본문 미수집). 설정은 `src/instrumentation.ts`·`src/instrumentation-client.ts`·`next.config.ts`, 브라우저 이벤트는 광고 차단을 피해 같은 도메인 터널로 보낸다
  - Vercel Production 환경변수 `NEXT_PUBLIC_SENTRY_DSN`(없으면 전송 안 함 — 로컬 개발은 조용함) · `SENTRY_AUTH_TOKEN`(조직 토큰 `vercel-podcast-room`, 빌드 때 소스맵 업로드)
  - Discord 알림: 기본 Discord 연동은 Team 요금제 전용이라 내부 연동 `Discord 알림`(`discord-96fcb0`, 이슈 웹훅)이 `https://onair.so/api/sentry/webhook`로 보내고, 서버가 서명 확인 뒤 sumin-agent-hub `#onair-dev` 웹훅(`Sentry`)으로 넘긴다. 새 이슈·다시 열린 이슈만 알린다. 환경변수 `SENTRY_WEBHOOK_SECRET`(내부 연동 Client Secret) · `DISCORD_SENTRY_WEBHOOK_URL`
- **Discord 운영 알림** (`src/server/ops-alert.ts`): 신규 가입 · 회차 생성 · 녹화 시작 · 녹화 종료를 sumin-agent-hub `#onair-dev` 웹훅(`OnAir`)으로 보낸다. 같은 순간 PostHog에도 `signed_in`(is_new) · `episode_created` · `recording_started` · `recording_stopped`가 남는다. 이메일은 앞 두 글자만 보이게 가리고, 녹화 시작·정지 버튼을 다시 눌러 상태가 안 바뀐 호출은 알리지 않는다. 환경변수 `DISCORD_EVENTS_WEBHOOK_URL`(Vercel Production)
- **Mac mini 상시 워커**: `~/Library/LaunchAgents/com.podroom.worker.plist`
  - 자동 합치기: 녹화 정지 때 D1 `auto_assemble_pending`에 줄을 넣고, 워커가 15초마다 업로드 완료(또는 정지 후 10분, 트랙이 하나도 없으면 24시간 뒤 포기)를 확인해 합치기 작업을 넣는다(`src/server/auto-assemble.ts`)
  - 실행 위치는 별도 클론 `~/repos/greatSumini/podcast-room`(같은 원격 `greatSumini/onair`) — 배포는 거기서 `git pull && pnpm install` 뒤 재시작, 환경값은 그 폴더의 `.env.worker`
  - Sentry: `.env.worker`의 `SENTRY_DSN`(웹과 같은 `onair-web` DSN, 태그 `runtime:worker`)으로 합치기 최종 실패와 같은 루프 오류 5연속만 보낸다(`worker/sentry.ts`, 경로는 `<path>`로 지움). 알림은 웹과 같은 `#onair-dev` 경로. 연결 확인 `pnpm worker --sentry-test`. 워커가 아예 죽은 것은 못 잡고 OKR 데일리 '30분 넘게 대기' 경보가 잡는다
  - 재시작: `launchctl kickstart -k gui/$(id -u)/com.podroom.worker`
  - 로그: `~/Library/Logs/podroom-worker.{out,err}.log`

## OKR 데일리 (`scripts/okr-briefing/`)

D1·R2 수치로 OKR·현황 대시보드 PNG를 그려 디스코드 `#onair-dev`에 보낸다. 구조는 context-hub `apps/okr-briefing`과 같다 — HTML 템플릿(`dashboard.html`) + `out/data.js`를 headless Chrome으로 캡처하고, SimpleClaw 봇 토큰(`~/repos/greatSumini/claw/.env`)으로 올린다. 운영 데이터는 읽기만 한다.

- 확인: `pnpm okr:brief --env ../podcast-room/.env.worker --dry-run` — 발송 없이 본문 출력 + `scripts/okr-briefing/out/okr-<날짜>.png`
- 수집 `collect.ts` · 지표 정의 `metrics.ts`(활성화·재사용·Sean Ellis·퍼널·경보) · 그림 `dashboard.html` · 실행·발송 `briefing.ts`
- OKR(2026-12-03 초안, 목표값은 가설): O1 진행자들이 OnAir를 다시 찾게 만든다(7일 안 활성화율 30% · 30일 안 재사용률 40% · '많이 아쉬울 것' 40%) / O2 회의 참여자들이 OnAir에 가입하게 만든다(게스트 → 가입 전환율 15% · 신규 가입 중 게스트 출신 30%)
  - 활성화 = 가입 후 7일 안에 2명 이상 녹화한 take를 합치기 성공. 7일이 안 지난 미활성 가입자는 분모에서 뺀다. 운영자 계정은 가입 기준 지표에서 뺀다
  - O2 연결: 게스트가 처음 입장할 때(`/api/episodes/[id]/join`) 쿠키 `onair_guest`(회차·참가자 id·시각, 30일)를 남기고, 그 브라우저로 새로 가입하면 OAuth 콜백이 D1 `user_guest_origins`에 옮겨 적는다(`src/server/guest-origin.ts`). 2026-12-03 이전 게스트·가입자는 셀 수 없어 O2에서 뺀다. 같은 사람이 여러 회차에 게스트로 오면 분모에 여러 번 들어간다
- 매일 09:00: launchd `com.onair.okr-briefing`(`scripts/okr-briefing/com.onair.okr-briefing.plist`를 `~/Library/LaunchAgents/`에 복사 후 `launchctl load`). 맥미니 워커와 같은 `../podcast-room/.env.worker`를 읽는다. 맥이 잠자기였으면 깨어난 직후 한 번, 꺼져 있었으면 그날은 건너뛴다. 로그 `~/Library/Logs/onair-okr-briefing.{out,err}.log`

## 로컬 실행 · 검증 지름길

- 개발 서버·워커·검증은 `package.json` 스크립트(`dev`, `livekit`, `worker`, `ops`, `check`, `verify:saas`, `verify:api`)를 쓴다.
- `.env.local`/`.env.cli`가 있는 환경에서 로컬 E2E(`pnpm ops selftest`, `pnpm verify:saas`)를 격리 실행할 때는 커맨드라인에 `STORAGE=local DB=sqlite LOCAL_STORAGE_DIR=... LOCAL_DB_FILE=...`를 명시해야 운영/로컬 데이터를 오염시키지 않는다.
