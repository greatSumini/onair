# podroom.now (`podcast-room`)

원격 팟캐스트 분리 녹화실. 브라우저에서 통화하면서 사람마다 마이크·카메라·화면 공유를 각자 원본 화질로 녹화하고, 조각 단위로 올린 뒤 시각을 0초에 맞춰 편집용 결과 폴더로 내보낸다.

- 서비스: `https://podroom.now` (오픈베타 · Chrome 전용)
- 기획 · 설계 결정: [`docs/PLAN.md`](docs/PLAN.md)
- 인프라 맵: [`docs/infra-map.json`](docs/infra-map.json)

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

- 개발 서버·워커·검증은 `package.json` 스크립트(`dev`, `livekit`, `worker`, `cli`, `check`, `verify:saas`)를 쓴다.
- `.env.local`/`.env.cli`가 있는 환경에서 로컬 E2E(`pnpm cli selftest`, `pnpm verify:saas`)를 격리 실행할 때는 커맨드라인에 `STORAGE=local DB=sqlite LOCAL_STORAGE_DIR=... LOCAL_DB_FILE=...`를 명시해야 운영/로컬 데이터를 오염시키지 않는다.
