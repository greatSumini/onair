# podroom.now (`podcast-room`)

원격 팟캐스트 분리 녹화실. 브라우저에서 통화하면서 사람마다 마이크·카메라·화면 공유를 각자 원본 화질로 녹화하고, 조각 단위로 올린 뒤 시각을 0초에 맞춰 편집용 결과 폴더로 내보낸다.

- 서비스: `https://podroom.now` (오픈베타 · Chrome 전용)
- 기획 · 설계 결정: [`docs/PLAN.md`](docs/PLAN.md)
- 인프라 맵: [`docs/infra-map.json`](docs/infra-map.json)
- 사용자용 API · MCP · CLI 문서: `https://podroom.now/docs` (원본 `src/app/docs/page.tsx`)

## API · MCP · CLI (사용자용)

세 입구 모두 대시보드에서 발급한 개인 API 키(`prk_…`, D1 `api_keys`에 해시만 저장)로 인증하고, 업무 로직은 `src/server/service.ts` 한 곳을 부른다. 웹 라우트(`/api/*`, 세션 쿠키)도 같은 함수를 쓴다.

- REST API: `/api/v1/*` (`src/app/api/v1`)
- MCP: `/api/mcp` — 무상태 Streamable HTTP, 도구 정의는 `src/server/mcp.ts`
- CLI: `packages/podroom/bin/podroom.mjs` 파일 하나가 원본이고 두 길로 나간다(의존성 없음)
  - 단일 실행 파일(Node 불필요): `curl -fsSL https://podroom.now/install.sh | sh` · Windows `irm https://podroom.now/install.ps1 | iex` · 업데이트 `podroom update`
  - npm 패키지 `podroom`: `cd packages/podroom && npm publish` (계정 2단계 인증이 보안 키라 맥 앞에서 승인)
- CLI 릴리스 순서: ① `packages/podroom/package.json`과 `podroom.mjs`의 `VERSION`을 같이 올린다 ② `pnpm release:cli --env ../podcast-room/.env.worker` — Bun으로 7개 플랫폼을 묶어 R2 `cli/<버전>/`에 올리고 `cli/latest.json`을 마지막에 바꾼다(같은 버전 재배포는 거부) ③ `gh workflow run cli-install.yml`로 Windows · Intel mac · Linux 실제 설치를 확인한다 ④ npm publish
  - 설치 스크립트 본문은 `src/server/cli-release.ts`, 플랫폼 목록은 `src/shared/cli-release.ts`
  - mac 실행 파일은 공증하지 않는다(Developer ID 인증서 없음). `curl`·`podroom update`로 받으면 격리 속성이 안 붙어 실행되지만 브라우저로 받으면 Gatekeeper가 막는다 — 다운로드 링크를 화면에 걸지 않는다
  - Alpine(musl)은 `apk add libstdc++ libgcc`가 있어야 실행된다(설치 스크립트가 안내)
  - R2 Lifecycle Rule을 걸 때 `cli/` prefix는 만료 대상에서 뺀다
- 운영자용 `pnpm ops`(`cli/`)는 저장소 키를 직접 쥔 별개 도구다(pull · clean · selftest)
- 녹화 시작·정지는 세 입구에 넣지 않는다(참가자가 모르는 채 녹화되는 것을 막는다)
- 검증: 격리 환경으로 띄운 로컬 서버에 `pnpm verify:api --url http://localhost:3299` (서버와 같은 `STORAGE`·`DB`·`LOCAL_*` 환경값 필요)

## 외부 인프라 설정 (코드에 없는 운영 매핑)

- **Vercel**: 프로젝트 `podcast-room` → `https://podroom.now` (안정 녹화 백업 태그 `v0-recording-stable`)
- **Cloudflare** (`cursormatfia@gmail.com`):
  - D1 `podcast-room` (`d1c4c756-1e70-4feb-90a1-7d8b7e9ab81b`)
  - Worker `podroom-d1-gateway` (`https://podroom-d1-gateway.greatsumini.workers.dev`)
  - R2 `podcast-room` (APAC · CORS `https://podroom.now`, `http://localhost:3210` `GET/PUT/HEAD` · 전용 토큰 `podcast-room-prod`)
- **Google Cloud**: 프로젝트 `podroom` (`able-imprint-516412-f4`) · OAuth 동의 화면 `프로덕션 단계`(외부 공개)
- **Mac mini 상시 워커**: `~/Library/LaunchAgents/com.podroom.worker.plist`
  - 재시작: `launchctl kickstart -k gui/$(id -u)/com.podroom.worker`
  - 로그: `~/Library/Logs/podroom-worker.{out,err}.log`

## 로컬 실행 · 검증 지름길

- 개발 서버·워커·검증은 `package.json` 스크립트(`dev`, `livekit`, `worker`, `ops`, `check`, `verify:saas`, `verify:api`)를 쓴다.
- `.env.local`/`.env.cli`가 있는 환경에서 로컬 E2E(`pnpm ops selftest`, `pnpm verify:saas`)를 격리 실행할 때는 커맨드라인에 `STORAGE=local DB=sqlite LOCAL_STORAGE_DIR=... LOCAL_DB_FILE=...`를 명시해야 운영/로컬 데이터를 오염시키지 않는다.
