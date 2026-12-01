# 구현 진행 계획 (임시 — 구현이 끝나면 지운다)

기획은 [`PLAN.md`](PLAN.md). 이 파일은 구현 순서·담당·진행 상태만 적는다. 대화가 요약돼도 여기서 이어간다.

## 끝 상태

배포 주소에서 진행자가 회차를 만들고, 링크로 들어온 Chrome 3개가 통화하면서 녹화 시작 → 정지를 하면 각자의 마이크·카메라·화면 공유 조각이 R2에 올라간다. 맥에서 `pnpm cli pull <회차>`를 돌리면 PLAN의 결과 폴더(`manifest.json` + 사람별 `mic.wav`·`cam.mp4`·`screen-NN.mp4`)가 나온다.

증거: `pnpm cli selftest` — 가짜 카메라·마이크를 단 Chrome 3개로 위 흐름을 사람 없이 한 번 돌리고, 결과 폴더의 파일 목록·길이·화면 캡처를 남긴다.

## 구성 (2026-12-01 확정)

- 화면·API: Next.js + TypeScript, Vercel (짧은 요청만)
- 통화·녹화 신호: LiveKit Cloud (개발은 로컬 `livekit-server --dev`)
- 보관: Cloudflare R2 (S3 호환, 브라우저가 서명된 주소로 직접 올림. 개발은 로컬 폴더 저장소)
- 회차 정보: DB 없음. R2의 회차별 JSON + 서명된 링크 토큰
- 합치기: 같은 레포의 Node CLI + ffmpeg, 최수민 맥에서 실행. 웹 다운로드 버튼 없음

## 미룬 것 (나중에 할 순서)

1. 시작 시각 어긋남 40ms 측정 (selftest에 신호음 비교 추가) — 구조는 지금: 조각 메타에 서버 시각 기준 시작 시각을 적는다
2. 탭 죽이기 → 재입장 복구 시험 — 구조는 지금: 조각을 OPFS에 먼저 쓰고 올린다
3. 1시간 버팀 시험 (selftest `--minutes 60`)
4. 실제 2인 10분 통화: 반향 제거 (12/3)
5. 3인 리허설: 노트북 부하·업로드 속도 (12/5)
6. `clean` 명령의 실제 삭제 실행 (명령은 만들되 운영 버킷에서는 돌리지 않는다)
7. `pull --watch` (녹화 중 미리 받기) — `pull`은 처음부터 "빠진 조각만 받기"로 만든다

## 사람이 준비할 것

개발·selftest는 로컬 LiveKit 서버와 로컬 폴더 저장소로 끝까지 간다. 배포 단계에서만 아래가 필요하다.

- LiveKit Cloud 가입: Google SSO로 직접 시도. 막히면 그때 요청
- Cloudflare 개인 계정(cursormatfia@gmail.com) 로그인: 브라우저 SSO로 직접 시도. 막히면 로그인 등록 링크 요청
- Vercel: 이 맥에 `greatsumini`로 로그인돼 있음. 준비할 것 없음

## Graph WBS

```mermaid
flowchart TD
  S1[1 스캐폴딩·스텁<br/>typecheck 통과] --> S2[2 import 그래프 분류]
  S1 -.동시.-> R[R 조사 트랙<br/>docs/research/]
  S2 --> S3[3 허브 구현·시그니처 고정]
  S3 --> L1[4a 잎 묶음 1<br/>A 녹화 · B 업로드 · C 통화 · D API · E CLI합치기 · F 화면1·2]
  S3 --> AS[5 조립<br/>녹화실 화면 · CLI 진입점 · selftest]
  L1 --> L2[4b 잎 묶음 2<br/>G 화면4·5 · H clean·점검 부품]
  R -.녹화 형식·LiveKit API.-> L1
  L1 --> V[6 검증: typecheck + selftest 로컬]
  L2 --> V
  AS --> V
  V -->|실패| FX[담당 에이전트에게 이어서 수정]
  FX --> V
  FX -->|같은 파일 2회 실패| HUB[허브 시그니처 점검] --> S3
  V -->|통과| D[7 배포: LiveKit Cloud · R2 · Vercel]
  D -->|계정 막힘| W[로컬 구성으로 12/3 시험, 계정만 요청]
  D --> E[끝 상태: 배포 주소에서 selftest]
```

## 작업 표

담당 "메인" = 오케스트레이터(이 세션). 잎 담당 = 서브에이전트(opus 5.5 high), 맡은 파일만 고친다.

| ID | 작업 | 파일 | 담당 | 완료 기준 |
|---|---|---|---|---|
| S1 | 스캐폴딩·모든 파일 스텁 | 전체 | 메인 | `pnpm typecheck` 0 오류, 커밋 |
| S2 | import 그래프·분류표 | `scripts/import-graph.mjs` | 메인 | 허브·조립·잎 표 보고 |
| R | 조사: LiveKit 클라이언트·서버 SDK 현재 API, Chrome 녹화 형식(mp4 직접 가능 여부), 4초 조각 이어붙이기 조건 | `docs/research/` | 조사 에이전트 | 잎 A·C가 그대로 쓸 수 있는 코드 예시 포함 |
| H1 | 타입·계약 | `src/shared/types.ts` `keys.ts` `signals.ts` | 메인 | 시그니처 고정 커밋 |
| H2 | 링크 토큰·환경값 | `src/shared/token.ts` `src/server/env.ts` | 메인 | 〃 |
| H3 | 저장소(R2·로컬 폴더 공통 인터페이스) | `src/server/storage.ts` | 메인 | 〃 |
| A | 녹화: 장치, 트랙별 녹화기, OPFS 조각 저장, 시각 차이 | `src/client/devices.ts` `recorder.ts` `chunk-store.ts` `clock.ts` | 잎 A | 맡은 파일 타입 오류 0 |
| B | 업로드 큐(재시도·이어 올리기·밀림 초 계산) | `src/client/uploader.ts` `upload-status.ts` | 잎 B | 〃 |
| C | 통화: LiveKit 연결, 신호 송수신, 화면 공유, 말하는 사람 | `src/client/call.ts` `screen-share.ts` | 잎 C | 〃 |
| D | API: 회차 만들기·목록, 입장권, 업로드 주소, 서버 시각, 회차 상태 | `src/app/api/**/route.ts` | 잎 D | 〃 |
| E | CLI 합치기: 조각 받기, ffmpeg 합치기·0초 맞추기, manifest | `cli/pull.ts` `assemble.ts` `manifest.ts` | 잎 E | 〃 |
| F | 화면 1 회차 만들기 · 2 입장 전 점검 | `src/app/page.tsx` `src/app/[episode]/check/*` | 잎 F | 〃 + 시안과 같은 구성 |
| G | 화면 4 녹화 끝 · 5 회차 결과 | `src/app/[episode]/done/*` `result/*` | 잎 G | 〃 |
| H | `clean` 명령, 점검 부품(입력 막대·5초 듣기·디스크 여유) | `cli/clean.ts` `src/components/check/*` | 잎 H | 〃 |
| AS1 | 녹화실 화면(통화+녹화+업로드를 묶는 곳) | `src/app/[episode]/room/*` `src/client/session.ts` | 메인 | selftest에서 녹화 시작·정지 동작 |
| AS2 | CLI 진입점·selftest | `cli/index.ts` `cli/selftest.ts` | 메인 | 로컬에서 결과 폴더 생성 |
| V | 검증 | — | 메인 | typecheck 0 + selftest 증거(폴더 목록·길이·캡처) |
| DP | 배포 | Vercel·LiveKit Cloud·R2 | 메인 | 배포 주소에서 selftest 통과 |

## 실패 시 경로

- Chrome이 mp4로 바로 못 녹화 → WebM으로 받아 CLI에서 mp4로 바꾼다(기본값이 이쪽)
- 조각을 이어 붙인 파일이 깨짐 → 조각 단위 대신 트랙당 연속 스트림 하나를 잘라 올리는 방식으로 `recorder.ts`만 바꾼다(계약: "조각을 순서대로 이으면 재생 가능한 파일")
- 반향 제거가 나쁨(12/3) → 이어폰 착용 안내로 돌린다. 코드 변경 없음
- 12/5 리허설에서 못 고칠 문제 → 12/6은 Zoom + 이어폰

## 진행 상태 (2026-12-01 저녁)

- [x] S1 스텁 · [x] S2 그래프 · [x] R 조사(`docs/research/notes.md`) · [x] H1–H3 허브 · [x] A–H 잎 전부 · [x] AS1–AS2 조립
- [x] V 로컬 검증: `pnpm cli selftest` 3인 통과 (로컬 저장소 + 로컬 LiveKit, 로컬 저장소 + LiveKit Cloud 둘 다)
- [ ] DP 배포 — LiveKit Cloud 프로젝트·키 완료(greatsumini Google 계정, 값은 `.env.cli`와 Vercel production env). Vercel 프로젝트 `podcast-room` 연결·env 등록 완료.
  **남은 것: R2.** Cloudflare 개인 계정(cursormatfia@gmail.com)에 로그인할 수단이 없어 멈춤(SSO 버튼 없음, 금고에 login.cloudflare 없음).
  로그인되면: R2 버킷 `podcast-room` 생성 → CORS(PUT, 배포 origin) → S3 API 토큰 → `.env.cli`·Vercel env에 STORAGE=r2, R2_* 추가 → `vercel --prod` → `pnpm cli selftest --url <배포 주소> --admin-key <ADMIN_KEY>`
- [ ] 끝나면 이 파일을 지우고 PLAN.md의 "미검증" 절을 갱신한다

## 구현하며 정한 것

- 녹화 형식: mic `audio/webm;codecs=opus`, cam·screen은 WebM 그릇의 H.264(Chrome은 `video/x-matroska;codecs=avc1`로 보고). MP4는 조각이 키프레임에만 나와 4초 조각이 안 지켜져서 뺐다
- LiveKit adaptiveStream은 끔 — 상대 영상을 srcObject로 붙이는데, 켜면 attach() 안 한 영상이 멈춘다
- 녹화기 실제 시작은 take 0초보다 60~340ms 늦다(selftest 실측). CLI가 그만큼 앞을 무음·검은 화면으로 채워 맞춘다. 채운 뒤의 실제 어긋남은 아직 재지 않았다(미룬 것 1)
