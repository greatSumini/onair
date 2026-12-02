// "/docs" — API · MCP · CLI 사용법 문서. 세 입구 모두 대시보드에서 발급한 개인 API 키 하나로 인증한다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { TopBar } from '@/components/ui/TopBar';

export const metadata: Metadata = {
  title: 'API · MCP · CLI 문서 — PodRoom',
  description:
    'PodRoom을 AI 에이전트(MCP), 터미널(CLI), 스크립트(REST API)에서 쓰는 방법. 회차 만들기, 게스트 초대 링크, 결과물 합치기와 다운로드.',
};

const ORIGIN = 'https://podroom.now';

const MCP_TOOLS = [
  ['list_episodes', '내 회차 목록과 이번 달 한도'],
  ['create_episode', '회차 만들기 → 진행자·게스트 링크'],
  ['get_episode_status', 'take · 참가자 · 트랙별 업로드 현황'],
  ['rotate_guest_invite', '게스트 초대 링크 재발급(이전 링크 무효)'],
  ['request_assemble', '끝난 take의 결과물 합치기 요청'],
  ['get_assemble_status', '합치기 상태와 파일별 다운로드 주소'],
  ['get_webhook', '완료 웹훅 설정과 최근 전송 기록'],
  ['set_webhook', '완료 웹훅 URL 저장'],
  ['test_webhook', '샘플 웹훅 한 번 보내기'],
] as const;

const CLI_COMMANDS = [
  ['podroom login', 'API 키 저장 (~/.config/podroom/config.json)'],
  ['podroom whoami', '키 주인과 이번 달 한도'],
  ['podroom list', '내 회차 목록'],
  ['podroom create "EP03 · 주제"', '회차 만들기 → 진행자·게스트 링크'],
  ['podroom status <회차 id>', 'take · 참가자 · 업로드 현황'],
  ['podroom invite rotate <회차 id>', '게스트 초대 링크 재발급'],
  ['podroom assemble <회차 id> --wait', '결과물 합치기 요청 후 끝날 때까지 대기'],
  ['podroom download <회차 id> --out ./ep03', '결과 파일을 폴더로 받기 (sha256 검증)'],
  ['podroom webhook set <url>', '완료 웹훅 저장 (get · test · delete)'],
  ['podroom update', 'CLI를 최신 버전으로 업데이트'],
] as const;

const ENDPOINTS = [
  ['GET', '/api/v1/me', '키 주인과 이번 달 한도'],
  ['GET', '/api/v1/episodes', '내 회차 목록'],
  ['POST', '/api/v1/episodes', '회차 만들기. 본문 { "name": "…" }'],
  ['GET', '/api/v1/episodes/{id}', '회차 현황. ?light=1 이면 트랙 목록 생략'],
  ['POST', '/api/v1/episodes/{id}/invite/rotate', '게스트 초대 링크 재발급'],
  ['POST', '/api/v1/episodes/{id}/assemble', '합치기 요청. 본문 { "takeId"?, "force"?, "redo"? }'],
  ['GET', '/api/v1/episodes/{id}/assemble', '합치기 상태와 files[].downloadUrl. ?takeId= 생략 시 마지막 take'],
  ['POST', '/api/v1/episodes/{id}/assemble/webhook', '끝난 작업의 웹훅 다시 보내기'],
  ['GET · PUT · DELETE', '/api/v1/webhook', '완료 웹훅 설정 조회 · 저장 · 삭제'],
  ['POST', '/api/v1/webhook/test', '샘플 웹훅 한 번 보내기'],
] as const;

const ERRORS = [
  ['401', 'API_KEY_REQUIRED · API_KEY_INVALID', '키가 없거나 틀렸거나 폐기됨'],
  ['403', '—', '승인되지 않은 계정이거나 내 회차가 아님'],
  ['404', '—', '회차·take·작업이 없음'],
  ['409', 'INCOMPLETE_UPLOADS', '녹화 중이거나 업로드가 덜 됨. incompleteTracks에 남은 트랙이 온다'],
  ['429', 'MONTHLY_LIMIT_REACHED · RATE_LIMITED', '월간 회차 한도 초과 또는 키당 분당 120회 초과'],
] as const;

const CURL_SAMPLE = `# 회차 만들기
curl -X POST ${ORIGIN}/api/v1/episodes \\
  -H "Authorization: Bearer $PODROOM_API_KEY" \\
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
curl -X POST ${ORIGIN}/api/v1/episodes/261201-k3f9/assemble -H "Authorization: Bearer $PODROOM_API_KEY"
curl ${ORIGIN}/api/v1/episodes/261201-k3f9/assemble -H "Authorization: Bearer $PODROOM_API_KEY"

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
    "podroom": {
      "url": "${ORIGIN}/api/mcp",
      "headers": { "Authorization": "Bearer prk_…" }
    }
  }
}`;

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4 font-mono text-[12px] leading-relaxed text-zinc-300">
      {children}
    </pre>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
      <h2 className="text-base font-semibold tracking-tight text-zinc-100">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-white/[0.07] text-zinc-500">
            {head.map((h) => (
              <th key={h} className="px-3.5 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {rows.map((row) => (
            <tr key={row.join('|')}>
              {row.map((cell, i) => (
                <td
                  key={i}
                  className={
                    i < row.length - 1
                      ? 'px-3.5 py-2.5 font-mono text-[11.5px] whitespace-nowrap text-zinc-200'
                      : 'px-3.5 py-2.5 leading-relaxed text-zinc-400 break-keep'
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const P = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">{children}</p>
);
const C = ({ children }: { children: React.ReactNode }) => <code className="font-mono text-[12.5px] text-zinc-200">{children}</code>;

export default function DocsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F6]">
      <TopBar
        title="PodRoom"
        subtitle="API · MCP · CLI"
        homeHref="/"
        right={
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard#api-keys"
              className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100"
            >
              API 키 발급
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>홈</span>
            </Link>
          </div>
        }
      />

      <main className="mx-auto w-full max-w-[820px] flex-1 px-5 py-12 sm:px-6 sm:py-16">
        <header className="border-b border-white/[0.08] pb-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#141418] px-3 py-1 font-mono text-[11px] text-zinc-300">
            <BookOpen className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <span>v1 · 오픈베타</span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">API · MCP · CLI</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 break-keep">
            녹화 앞(회차 만들기 · 게스트 초대 링크)과 뒤(결과물 합치기 · 다운로드 · 완료 웹훅)를 화면 없이 처리합니다. AI
            에이전트는 MCP, 터미널은 CLI, 직접 만든 스크립트는 REST API를 쓰고, 셋 다 같은 키와 같은 한도를 씁니다.
          </p>
          <nav className="mt-5 flex flex-wrap gap-2 text-xs">
            {[
              ['#start', '시작하기'],
              ['#mcp', 'MCP'],
              ['#cli', 'CLI'],
              ['#api', 'REST API'],
              ['#limits', '한도와 제약'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100"
              >
                {label}
              </a>
            ))}
          </nav>
        </header>

        <div className="mt-8 space-y-6">
          <Section id="start" title="1. 시작하기 — API 키">
            <P>
              <Link href="/dashboard#api-keys" className="text-zinc-200 underline underline-offset-4">
                대시보드
              </Link>
              의 &ldquo;API 키&rdquo;에서 키를 만듭니다. 키는 <C>prk_</C>로 시작하고 만든 직후 한 번만 보입니다. 계정당 5개까지
              만들 수 있고, 폐기하면 그 즉시 쓸 수 없습니다.
            </P>
            <P>
              키는 내 회차의 녹화 원본을 내려받을 수 있는 권한입니다. 저장소에 커밋하지 말고 환경값이나 비밀 저장소에 두세요.
            </P>
          </Section>

          <Section id="mcp" title="2. MCP — AI 에이전트에 연결">
            <P>
              원격 MCP 서버 주소는 <C>{ORIGIN}/api/mcp</C> 입니다(Streamable HTTP). 설치할 것은 없고, 주소와 키 헤더만
              등록합니다.
            </P>
            <div className="mt-4 text-xs font-medium text-zinc-300">Claude Code</div>
            <Code>{`claude mcp add --transport http podroom ${ORIGIN}/api/mcp \\\n  --header "Authorization: Bearer prk_…"`}</Code>
            <div className="mt-4 text-xs font-medium text-zinc-300">Cursor 등 JSON 설정을 쓰는 클라이언트</div>
            <Code>{MCP_JSON}</Code>
            <P>
              연결한 뒤 &ldquo;PodRoom에 EP03 회차 만들고 게스트 링크 줘&rdquo;, &ldquo;어제 녹화 합쳐서 ./ep03 폴더로
              받아 줘&rdquo;처럼 시키면 됩니다.
            </P>
            <Table head={['도구', '하는 일']} rows={MCP_TOOLS} />
          </Section>

          <Section id="cli" title="3. CLI — 터미널">
            <P>실행 파일 하나를 받아 설치합니다. Node.js 같은 다른 프로그램은 필요 없습니다.</P>
            <div className="mt-4 text-xs font-medium text-zinc-300">macOS · Linux</div>
            <Code>{`curl -fsSL ${ORIGIN}/install.sh | sh`}</Code>
            <div className="mt-4 text-xs font-medium text-zinc-300">Windows (PowerShell)</div>
            <Code>{`irm ${ORIGIN}/install.ps1 | iex`}</Code>
            <P>
              <C>~/.local/bin/podroom</C>(Windows는 <C>%LOCALAPPDATA%\podroom\bin</C>)에 설치하고 PATH에 추가합니다. 받은
              파일은 sha256으로 확인합니다. 새 버전은 <C>podroom update</C>로 받습니다. Node.js 20 이상이 이미 있으면{' '}
              <C>npx podroom</C>이나 <C>npm i -g podroom</C>으로도 같은 CLI를 씁니다.
            </P>
            <Code>{`podroom login                # 키 붙여넣기 (또는 PODROOM_API_KEY 환경값)\npodroom create "EP03 · AI 커닝페이퍼"\n# … 녹화 …\npodroom assemble 261201-k3f9 --wait\npodroom download 261201-k3f9 --out ./ep03`}</Code>
            <Table head={['명령', '하는 일']} rows={CLI_COMMANDS} />
            <P>
              모든 명령에 <C>--json</C>을 붙이면 API 응답 그대로 출력해 스크립트에서 쓰기 좋습니다. 전체 옵션은{' '}
              <C>podroom --help</C>.
            </P>
          </Section>

          <Section id="api" title="4. REST API">
            <P>
              기본 주소는 <C>{ORIGIN}/api/v1</C>, 모든 요청에 <C>Authorization: Bearer prk_…</C> 헤더를 붙입니다. 요청·응답은
              JSON이고 시각은 epoch 밀리초(<C>…AtMs</C>)입니다.
            </P>
            <Table head={['메서드', '경로', '설명']} rows={ENDPOINTS} />
            <Code>{CURL_SAMPLE}</Code>
            <P>
              오류는 <C>{'{ "error": "사람이 읽는 사유", "code": "…" }'}</C> 형태로 옵니다.
            </P>
            <Table head={['상태', 'code', '뜻']} rows={ERRORS} />
          </Section>

          <Section id="limits" title="5. 한도와 제약">
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-zinc-400">
              <li className="break-keep">
                <strong className="font-medium text-zinc-200">녹화 시작·정지는 화면에서만 합니다.</strong> 참가자가 모르는
                채 녹화가 켜지지 않게 API·MCP·CLI에는 넣지 않았습니다. 진행자가 <C>hostUrl</C>을 로그인된 Chrome으로 열어
                시작합니다.
              </li>
              <li className="break-keep">
                화면과 같은 베타 한도가 적용됩니다 — 월 회차 수, 회차당 최대 인원, 결과물 보관 기간.
              </li>
              <li className="break-keep">키 하나당 1분에 120회까지 부를 수 있습니다. 넘으면 429가 옵니다.</li>
              <li className="break-keep">
                합치기는 대기열에서 순서대로 처리되고 계정당 한 번에 1건입니다. 상태는 30초 이상 간격으로 조회하거나 완료
                웹훅을 쓰세요.
              </li>
              <li className="break-keep">
                <C>downloadUrl</C>은 1시간 동안 유효한 서명 주소입니다. 받을 때마다 상태를 다시 조회해 새 주소를 쓰세요.
                웹훅으로 오는 주소는 24시간 유효합니다.
              </li>
              <li className="break-keep">
                이미 합치기가 끝난 take를 다시 요청하면 끝난 결과를 그대로 돌려줍니다. 처음부터 다시 합치려면{' '}
                <C>redo</C>(CLI는 <C>--redo</C>)를 붙입니다.
              </li>
            </ul>
          </Section>
        </div>
      </main>
    </div>
  );
}
