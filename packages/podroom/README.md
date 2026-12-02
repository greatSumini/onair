# podroom

[PodRoom](https://podroom.now) 원격 팟캐스트 분리 녹화실 CLI. 회차 만들기, 게스트 초대 링크, 결과물 합치기와 다운로드를 터미널에서 한다.

녹화 자체는 사람이 Chrome으로 방에 들어가서 한다. 이 CLI는 녹화 앞과 뒤를 맡는다.

```bash
npx podroom login                      # API 키 붙여넣기 (podroom.now/dashboard 에서 발급)
npx podroom create "EP03 · AI 커닝페이퍼"  # 진행자·게스트 링크
# … 녹화 …
npx podroom assemble <회차 id> --wait   # 결과물 합치기
npx podroom download <회차 id> --out ./ep03
```

| 명령 | 하는 일 |
|---|---|
| `login` · `logout` · `whoami` | API 키 저장 · 삭제 · 확인 |
| `list` | 내 회차 목록 |
| `create <이름>` | 회차 만들기 |
| `status <id>` | take · 참가자 · 업로드 현황 |
| `invite rotate <id>` | 게스트 초대 링크 재발급 |
| `assemble <id> [--take] [--force] [--redo] [--wait]` | 결과물 합치기 |
| `download <id> [--take] [--out]` | 결과 파일 받기(sha256 검증) |
| `webhook get\|set <url>\|test\|delete` | 완료 웹훅 |
| `update` | 최신 버전으로 업데이트 |

- 모든 명령에 `--json`을 붙이면 API 응답을 그대로 출력한다.
- 키는 `~/.config/podroom/config.json`(권한 600)에 저장된다. `PODROOM_API_KEY` 환경값이 있으면 그것을 쓴다.
- Node.js 20 이상, 의존성 없음.
- Node.js 없이 쓰려면 단일 실행 파일을 설치한다: `curl -fsSL https://podroom.now/install.sh | sh` (Windows PowerShell: `irm https://podroom.now/install.ps1 | iex`). 업데이트는 `podroom update`.

REST API · MCP 문서: https://podroom.now/docs
