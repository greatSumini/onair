// Developer Docs 원본 — /docs 화면과 /docs.md(에이전트용 마크다운)가 둘 다 이 파일만 읽는다. 문서 내용은 여기서만 고친다.
// 글 안의 `코드`와 [글자](주소)는 화면에서는 코드·링크로, 마크다운에서는 그대로 나간다.

export const DOCS_ORIGIN = 'https://onair.so';
const ORIGIN = DOCS_ORIGIN;

export type DocBlock =
  | { kind: 'p'; text: string }
  | { kind: 'label'; text: string }
  | { kind: 'code'; text: string; lang?: string }
  | { kind: 'list'; items: readonly string[] }
  | { kind: 'table'; head: readonly string[]; rows: readonly (readonly string[])[] };

export interface DocSection {
  id: string;
  /** 목차용 짧은 이름 */
  nav: string;
  title: string;
  blocks: readonly DocBlock[];
}

export const DOCS_TITLE = 'OnAir Developer Docs';
export const DOCS_LEAD =
  '녹화 앞(회차 만들기 · 게스트 초대 링크)과 뒤(결과물 합치기 · 다운로드 · 완료 웹훅)를 화면 없이 처리합니다. AI 에이전트는 MCP, 터미널은 CLI, 직접 만든 스크립트는 REST API를 쓰고, 셋 다 같은 키와 같은 한도를 씁니다.';

const MCP_TOOLS = [
  ['list_episodes', '내 회차 목록과 이번 달 한도'],
  ['create_episode', '회차 만들기 → 진행자·게스트 링크'],
  ['get_episode_status', 'take · 참가자 · 트랙별 업로드 현황'],
  ['create_calendar_event', '일정 시각까지 유효한 게스트 링크 + Google Calendar 주소 · .ics · 일정 본문'],
  ['rotate_guest_invite', '게스트 초대 링크 재발급(이전 링크 무효)'],
  ['request_assemble', '끝난 take의 결과물 합치기 요청'],
  ['get_assemble_status', '합치기 상태와 파일별 다운로드 주소'],
  ['get_transcript', '녹화 중 실시간 전사 대본(말한 사람 · 시각)과 회의 후 요약'],
  ['get_webhook', '완료 웹훅 설정과 최근 전송 기록'],
  ['set_webhook', '완료 웹훅 URL 저장'],
  ['test_webhook', '샘플 웹훅 한 번 보내기'],
] as const;

const CLI_COMMANDS = [
  ['onair login', 'API 키 저장 (~/.config/onair/config.json)'],
  ['onair whoami', '키 주인과 이번 달 한도'],
  ['onair list', '내 회차 목록'],
  ['onair create "EP03 · 주제"', '회차 만들기 → 진행자·게스트 링크'],
  ['onair status <회차 id>', 'take · 참가자 · 업로드 현황'],
  ['onair invite rotate <회차 id>', '게스트 초대 링크 재발급'],
  ['onair assemble <회차 id> --wait', '결과물 합치기 요청 후 끝날 때까지 대기'],
  ['onair download <회차 id> --out ./ep03', '결과 파일을 폴더로 받기 (sha256 검증)'],
  ['onair transcript <회차 id> --format md', '실시간 전사 대본 · 회의 요약 (md · srt · json, --out 파일)'],
  ['onair webhook set <url>', '완료 웹훅 저장 (get · test · delete)'],
  ['onair update', 'CLI를 최신 버전으로 업데이트'],
] as const;

const ENDPOINTS = [
  ['GET', '/api/v1/me', '키 주인과 이번 달 한도'],
  ['GET', '/api/v1/episodes', '내 회차 목록'],
  ['POST', '/api/v1/episodes', '회차 만들기. 본문 { "name": "…" }'],
  ['GET', '/api/v1/episodes/{id}', '회차 현황. ?light=1 이면 트랙 목록 생략'],
  ['POST', '/api/v1/episodes/{id}/calendar', '캘린더 일정 재료. 본문 { "startAt": "2026-12-06T20:00:00+09:00", "durationMinutes"?: 60, "addToGoogleCalendar"?: true, "guestEmails"?: ["…"] } → title · description · guestUrl(일정 끝 + 1일까지 유효) · googleCalendarUrl · ics · googleEvent(대시보드에서 Google 캘린더를 연결했을 때 바로 만든 일정)'],
  ['POST', '/api/v1/episodes/{id}/invite/rotate', '게스트 초대 링크 재발급'],
  ['POST', '/api/v1/episodes/{id}/assemble', '합치기 요청. 본문 { "takeId"?, "force"?, "redo"? }'],
  ['GET', '/api/v1/episodes/{id}/assemble', '합치기 상태와 files[].downloadUrl. ?takeId= 생략 시 마지막 take'],
  ['POST', '/api/v1/episodes/{id}/assemble/webhook', '끝난 작업의 웹훅 다시 보내기'],
  ['GET', '/api/v1/episodes/{id}/transcript', '실시간 전사 대본과 회의 후 요약. ?takeId= 생략 시 마지막 take, ?format=json(기본)·md·srt. state: recording · processing(요약 만드는 중) · ready · none'],
  ['GET · PUT · DELETE', '/api/v1/webhook', '완료 웹훅 설정 조회 · 저장 · 삭제'],
  ['POST', '/api/v1/webhook/test', '샘플 웹훅 한 번 보내기'],
] as const;

const ERRORS = [
  ['401', 'API_KEY_REQUIRED · API_KEY_INVALID', '키가 없거나 틀렸거나 폐기됨'],
  ['403', '—', '이용이 제한된 계정이거나 내 회차가 아님'],
  ['404', '—', '회차·take·작업이 없음'],
  ['409', 'INCOMPLETE_UPLOADS', '녹화 중이거나 업로드가 덜 됨. incompleteTracks에 남은 트랙이 온다'],
  ['409', 'CALENDAR_NOT_CONNECTED', 'addToGoogleCalendar를 썼는데 Google 캘린더가 연결되지 않았거나 연결이 끊김'],
  ['429', 'MONTHLY_LIMIT_REACHED · RATE_LIMITED', '월간 회차 한도 초과 또는 키당 분당 120회 초과'],
] as const;

const WEBHOOK_HEADERS = [
  ['X-OnAir-Event', 'assemble.succeeded · assemble.failed · transcript.ready · webhook.test'],
  ['X-OnAir-Delivery', '전송 id (whd_…). 같은 전송을 두 번 처리하지 않게 쓰세요'],
  ['X-OnAir-Timestamp', '보낸 시각 (epoch 초)'],
  ['X-OnAir-Signature', 'sha256=<HMAC-SHA256 hex>'],
  ['Authorization', '웹훅 설정에 넣었을 때만. 받는 쪽 인증용'],
] as const;

const CURL_SAMPLE = `# 회차 만들기
curl -X POST ${ORIGIN}/api/v1/episodes \\
  -H "Authorization: Bearer $ONAIR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"EP03 · AI 커닝페이퍼"}'

# 응답
{
  "episode": { "id": "261201-k3f9", "name": "EP03 · AI 커닝페이퍼", "createdAtMs": 1733056000000, "takes": [] },
  "hostUrl": "${ORIGIN}/261201-k3f9",
  "guestUrl": "${ORIGIN}/261201-k3f9?t=…",
  "hostPath": "/261201-k3f9",
  "guestPath": "/261201-k3f9?t=…"
}

# 녹화가 끝난 뒤 합치기 요청 → 상태 조회
curl -X POST ${ORIGIN}/api/v1/episodes/261201-k3f9/assemble -H "Authorization: Bearer $ONAIR_API_KEY"
curl ${ORIGIN}/api/v1/episodes/261201-k3f9/assemble -H "Authorization: Bearer $ONAIR_API_KEY"

# 상태 응답 (job.state: queued → running → succeeded | failed)
{
  "takeId": "t01",
  "job": { "id": "j_…", "state": "succeeded", "progressText": "완료" },
  "queuePosition": 0,
  "retentionDays": 14,
  "files": [
    { "path": "manifest.json", "size": 1234, "sha256": "…", "downloadUrl": "https://…" },
    { "path": "진행자/mic.wav", "size": 350000000, "sha256": "…", "downloadUrl": "https://…" }
  ]
}`;

const MCP_JSON = `{
  "mcpServers": {
    "onair": {
      "url": "${ORIGIN}/api/mcp",
      "headers": { "Authorization": "Bearer oak_…" }
    }
  }
}`;

const WEBHOOK_VERIFY = `// Node.js — 받은 본문을 파싱하기 전 원문 그대로 검증한다
import { createHmac, timingSafeEqual } from 'node:crypto';

function verify(rawBody, headers, signingSecret) {
  const ts = headers['x-onair-timestamp'];
  const expected = 'sha256=' + createHmac('sha256', signingSecret).update(\`\${ts}.\${rawBody}\`).digest('hex');
  const given = headers['x-onair-signature'] ?? '';
  return expected.length === given.length && timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}`;

export const DOC_SECTIONS: readonly DocSection[] = [
  {
    id: 'when',
    nav: '언제 쓰나',
    title: '언제 쓰나',
    blocks: [
      {
        kind: 'list',
        items: [
          '매 회차 방을 만들고 게스트 초대 링크를 캘린더 일정·일정 메시지에 자동으로 넣을 때',
          '녹화가 끝나면 사람별 폴더를 편집용 드라이브·NAS로 자동으로 옮길 때',
          'Claude·Cursor 같은 에이전트에게 "EP03 만들고 게스트 링크 줘", "어제 녹화 받아 줘"를 시킬 때',
          '합쳐진 결과로 자막·요약·쇼츠 같은 후처리를 바로 이어 돌릴 때',
        ],
      },
      {
        kind: 'p',
        text: '녹화 시작·정지는 넣지 않았습니다. 참가자가 모르는 채 녹화가 켜지지 않도록, 진행자가 `hostUrl`을 로그인된 Chrome으로 열어 화면에서 시작합니다.',
      },
    ],
  },
  {
    id: 'start',
    nav: '시작하기',
    title: '1. 시작하기 — API 키',
    blocks: [
      {
        kind: 'p',
        text: '[연동 설정](/dashboard/settings#api-keys)의 "API 키"에서 키를 만듭니다. 키는 `oak_`로 시작하고 만든 직후 한 번만 보입니다. 계정당 5개까지 만들 수 있고, 폐기하면 그 즉시 쓸 수 없습니다.',
      },
      {
        kind: 'p',
        text: '키는 내 회차의 녹화 원본을 내려받을 수 있는 권한입니다. 저장소에 커밋하지 말고 환경값이나 비밀 저장소에 두세요.',
      },
    ],
  },
  {
    id: 'mcp',
    nav: 'MCP',
    title: '2. MCP — AI 에이전트에 연결',
    blocks: [
      {
        kind: 'p',
        text: `원격 MCP 서버 주소는 \`${ORIGIN}/api/mcp\` 입니다(Streamable HTTP). 설치할 것은 없고, 주소와 키 헤더만 등록합니다.`,
      },
      { kind: 'label', text: 'Claude Code' },
      { kind: 'code', lang: 'sh', text: `claude mcp add --transport http onair ${ORIGIN}/api/mcp \\\n  --header "Authorization: Bearer oak_…"` },
      { kind: 'label', text: 'Cursor 등 JSON 설정을 쓰는 클라이언트' },
      { kind: 'code', lang: 'json', text: MCP_JSON },
      {
        kind: 'p',
        text: '연결한 뒤 "OnAir에 EP03 회차 만들고 게스트 링크 줘", "어제 녹화 합쳐서 ./ep03 폴더로 받아 줘"처럼 시키면 됩니다.',
      },
      {
        kind: 'p',
        text: '에이전트에 Google Calendar 같은 캘린더 도구도 붙어 있으면 "토요일 밤 8시에 EP03 녹화 잡고 캘린더에 넣어 줘"까지 한 번에 됩니다. `create_calendar_event`가 그 시각까지 유효한 게스트 링크와 일정 제목·본문을 돌려주고, 에이전트가 자기 캘린더 도구로 일정을 만듭니다. 이 방식은 OnAir에 캘린더 권한이 필요 없습니다. 캘린더 도구가 없으면 `googleCalendarUrl`을 열어 저장만 누르면 되고, 대시보드에서 Google 캘린더를 연결해 두었다면 `addToGoogleCalendar`로 OnAir가 일정을 바로 만듭니다(`googleEvent`).',
      },
      { kind: 'table', head: ['도구', '하는 일'], rows: MCP_TOOLS },
    ],
  },
  {
    id: 'cli',
    nav: 'CLI',
    title: '3. CLI — 터미널',
    blocks: [
      { kind: 'p', text: '실행 파일 하나를 받아 설치합니다. Node.js 같은 다른 프로그램은 필요 없습니다.' },
      { kind: 'label', text: 'macOS · Linux' },
      { kind: 'code', lang: 'sh', text: `curl -fsSL ${ORIGIN}/install.sh | sh` },
      { kind: 'label', text: 'Windows (PowerShell)' },
      { kind: 'code', lang: 'powershell', text: `irm ${ORIGIN}/install.ps1 | iex` },
      {
        kind: 'p',
        text: '`~/.local/bin/onair`(Windows는 `%LOCALAPPDATA%\\onair\\bin`)에 설치하고 PATH에 추가합니다. 받은 파일은 sha256으로 확인합니다. 새 버전은 `onair update`로 받습니다.',
      },
      {
        kind: 'code',
        lang: 'sh',
        text: 'onair login                # 키 붙여넣기 (또는 ONAIR_API_KEY 환경값)\nonair create "EP03 · AI 커닝페이퍼"\n# … 녹화 …\nonair assemble 261201-k3f9 --wait\nonair download 261201-k3f9 --out ./ep03',
      },
      { kind: 'table', head: ['명령', '하는 일'], rows: CLI_COMMANDS },
      {
        kind: 'p',
        text: '모든 명령에 `--json`을 붙이면 API 응답 그대로 출력해 스크립트에서 쓰기 좋습니다. 전체 옵션은 `onair --help`.',
      },
    ],
  },
  {
    id: 'api',
    nav: 'REST API',
    title: '4. REST API',
    blocks: [
      {
        kind: 'p',
        text: `기본 주소는 \`${ORIGIN}/api/v1\`, 모든 요청에 \`Authorization: Bearer oak_…\` 헤더를 붙입니다. 요청·응답은 JSON이고 시각은 epoch 밀리초(\`…AtMs\`)입니다.`,
      },
      { kind: 'table', head: ['메서드', '경로', '설명'], rows: ENDPOINTS },
      { kind: 'code', lang: 'sh', text: CURL_SAMPLE },
      { kind: 'p', text: '오류는 `{ "error": "사람이 읽는 사유", "code": "…" }` 형태로 옵니다.' },
      { kind: 'table', head: ['상태', 'code', '뜻'], rows: ERRORS },
    ],
  },
  {
    id: 'webhook',
    nav: '완료 웹훅',
    title: '5. 완료 웹훅',
    blocks: [
      {
        kind: 'p',
        text: '합치기가 끝나거나 실패하면 등록한 주소로 JSON을 POST합니다. 대시보드, `onair webhook set <url>`, `PUT /api/v1/webhook`, MCP `set_webhook` 중 아무 데서나 등록합니다. 주소는 `https://`만 받고 사설 IP로 가는 주소는 거부합니다.',
      },
      { kind: 'table', head: ['헤더', '값'], rows: WEBHOOK_HEADERS },
      {
        kind: 'p',
        text: '서명은 `"{X-OnAir-Timestamp}.{본문 원문}"`을 서명 시크릿으로 HMAC-SHA256 한 hex 값입니다. 서명 시크릿은 웹훅 설정 조회(`onair webhook get`)에서 봅니다.',
      },
      { kind: 'code', lang: 'js', text: WEBHOOK_VERIFY },
      {
        kind: 'p',
        text: '`transcript.ready`는 실시간 전사를 쓴 take의 녹화가 끝나고 약 30초 뒤, 합치기와 상관없이 옵니다. 본문 `transcript`에 요약(`summary`), 말한 사람이 붙은 문장(`segments`), 대본 마크다운(`markdown`)이 모두 들어 있습니다. 이 이벤트는 고를 때만 옵니다(`--events assemble.succeeded,transcript.ready`). 실시간 전사는 순차 공개 중이라 아직 일부 계정에서만 켜집니다.',
      },
      {
        kind: 'p',
        text: '10초 안에 2xx로 답하세요. 408·429·5xx·연결 실패면 2초, 5초 뒤 다시 보내 최대 3번 시도합니다. 본문의 `downloadUrl`은 24시간 유효합니다. 놓친 전송은 `POST /api/v1/episodes/{id}/assemble/webhook`으로 다시 보낼 수 있습니다.',
      },
    ],
  },
  {
    id: 'limits',
    nav: '한도와 제약',
    title: '6. 한도와 제약',
    blocks: [
      {
        kind: 'list',
        items: [
          '녹화 시작·정지는 화면에서만 합니다. 참가자가 모르는 채 녹화가 켜지지 않게 API·MCP·CLI에는 넣지 않았습니다. 진행자가 `hostUrl`을 로그인된 Chrome으로 열어 시작합니다.',
          '화면과 같은 베타 한도가 적용됩니다 — 월 회차 수, 회차당 최대 인원, 결과물 보관 기간. 자세한 숫자는 [Pricing](/pricing)에 있습니다.',
          '키 하나당 1분에 120회까지 부를 수 있습니다. 넘으면 429가 옵니다.',
          '녹화를 정지하면 모든 참가자의 업로드가 끝나는 대로 합치기가 자동으로 시작됩니다. 10분이 지나도 덜 올라온 트랙이 있으면 있는 트랙만으로 합칩니다. 따로 요청하지 않고 완료 웹훅만 받아도 됩니다.',
          '합치기는 대기열에서 순서대로 처리되고 계정당 한 번에 1건입니다. 상태는 30초 이상 간격으로 조회하거나 완료 웹훅을 쓰세요.',
          '`downloadUrl`은 1시간 동안 유효한 서명 주소입니다. 받을 때마다 상태를 다시 조회해 새 주소를 쓰세요. 웹훅으로 오는 주소는 24시간 유효합니다.',
          '이미 합치기가 끝난 take를 다시 요청하면 끝난 결과를 그대로 돌려줍니다. 처음부터 다시 합치려면 `redo`(CLI는 `--redo`)를 붙입니다.',
        ],
      },
    ],
  },
];

/** /docs.md — 에이전트가 그대로 읽는 마크다운. 화면과 같은 DOC_SECTIONS에서 만든다. */
export function renderDocsMarkdown(): string {
  const abs = (text: string) => text.replace(/\]\(\//g, `](${ORIGIN}/`);
  const cell = (v: string) => v.replace(/\|/g, '\\|');
  const out: string[] = [`# ${DOCS_TITLE}`, '', DOCS_LEAD, ''];
  for (const section of DOC_SECTIONS) {
    out.push(`## ${section.title}`, '');
    for (const b of section.blocks) {
      if (b.kind === 'p') out.push(abs(b.text), '');
      else if (b.kind === 'label') out.push(`**${b.text}**`, '');
      else if (b.kind === 'code') out.push('```' + (b.lang ?? ''), b.text, '```', '');
      else if (b.kind === 'list') out.push(...b.items.map((i) => `- ${abs(i)}`), '');
      else {
        out.push(`| ${b.head.join(' | ')} |`, `|${b.head.map(() => '---').join('|')}|`);
        out.push(...b.rows.map((r) => `| ${r.map((c, i) => (i < r.length - 1 ? `\`${cell(c)}\`` : cell(c))).join(' | ')} |`), '');
      }
    }
  }
  return out.join('\n');
}
