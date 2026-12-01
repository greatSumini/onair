'use client';
// 완료 웹훅 & 자동화 파이프라인 섹션 — 녹화 완료 → 영상 가공 → AI 에이전트·자동화 서비스 분기 다이어그램 + 실제 페이로드/서명 콘솔.
import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Code2,
  KeyRound,
  Layers,
  Radio,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { MotionReveal } from './primitives/MotionReveal';
import { SignalBeam } from './primitives/SignalBeam';
import { StudioCard } from './primitives/StudioCard';

type BranchId = 'agent' | 'automation' | 'server';
type ConsoleTab = 'payload' | 'security';

interface AutomationBranch {
  id: BranchId;
  tag: string;
  title: string;
  summary: string;
  actions: readonly string[];
  endpoint: string;
  responseTime: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const BRANCHES: readonly AutomationBranch[] = [
  {
    id: 'agent',
    tag: 'AI AGENT',
    title: 'AI 편집 에이전트',
    summary: '분리된 화자 WAV와 manifest를 받아 전사·자막·쇼츠 컷을 자동 생성합니다.',
    actions: ['화자별 STT', '자막 · 타임코드', '쇼츠 하이라이트'],
    endpoint: 'https://agent.example.com/webhooks/podroom',
    responseTime: '128ms',
    icon: Bot,
  },
  {
    id: 'automation',
    tag: 'n8n · Make',
    title: '자동화 서비스',
    summary: '완성 파일을 Drive·NAS에 아카이빙하고 Slack·Discord로 팀 알림을 보냅니다.',
    actions: ['Drive · NAS 백업', 'Slack · Discord 알림', 'Notion 회차 등록'],
    endpoint: 'https://n8n.example.com/webhook/podroom-done',
    responseTime: '94ms',
    icon: Workflow,
  },
  {
    id: 'server',
    tag: 'CUSTOM SERVER',
    title: '자체 서버 · 파이프라인',
    summary: '사내 CMS 업로드나 추가 인코딩·배포 파이프라인을 별도 로그인 없이 실행합니다.',
    actions: ['사내 CMS 연동', '배치 후처리', '배포 트리거'],
    endpoint: 'https://api.yourstudio.kr/hooks/episodes',
    responseTime: '112ms',
    icon: Server,
  },
] as const;

const PAYLOAD_PREVIEW = `{
  "event": "assemble.succeeded",
  "episode": { "id": "261201-k3f9", "name": "EP03 · AI 커닝페이퍼" },
  "result": {
    "downloadExpiresAtMs": 1733146400000,
    "manifest": { "maxSkewMs": 12, "participants": ["진행자", "게스트"] },
    "files": [
      { "path": "진행자/mic.wav", "sha256": "8f3a…", "downloadUrl": "https://r2… (24h)" },
      { "path": "게스트/cam.mp4", "sha256": "2c91…", "downloadUrl": "https://r2… (24h)" }
    ]
  }
}`;

const SECURITY_PREVIEW = `// 요청 헤더 (HTTPS POST · SSRF 차단)
X-PodRoom-Event:     assemble.succeeded
X-PodRoom-Delivery:  whd_9f1a4c8e2b701d35
X-PodRoom-Timestamp: 1733059600
X-PodRoom-Signature: sha256=<HMAC-SHA256>
Authorization:       Bearer ••••••••  // 선택 설정

// Node.js 서명 검증
const expected = 'sha256=' + crypto
  .createHmac('sha256', SECRET)
  .update(\`\${ts}.\${rawBody}\`)
  .digest('hex');`;

const WEBHOOK_FACTS = [
  {
    icon: CheckCircle2,
    title: '로그인 없는 24시간 다운로드 링크',
    detail: '파일별 Presigned URL과 sha256 체크섬을 함께 전달합니다.',
  },
  {
    icon: KeyRound,
    title: 'HMAC-SHA256 서명 & Bearer 인증',
    detail: 'X-PodRoom-Signature 검증과 선택적 Authorization 헤더를 지원합니다.',
  },
  {
    icon: RefreshCw,
    title: '자동 3회 재시도 · 원클릭 재전송',
    detail: '일시 오류 자동 재시도, 대시보드 테스트 및 결과 화면 수동 재전송.',
  },
  {
    icon: ShieldCheck,
    title: 'HTTPS 전용 · 사설 IP(SSRF) 차단',
    detail: '안전한 공인 HTTPS URL로 전송하며, 수신 측에서 다중 분기할 수 있습니다.',
  },
] as const;

export function WebhookAutomationSection() {
  const [selectedBranch, setSelectedBranch] = useState<BranchId>('agent');
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>('payload');
  const [pulseKey, setPulseKey] = useState(0);
  const [pingState, setPingState] = useState<'idle' | 'sending' | 'ok'>('idle');

  const stageRef = useRef<HTMLDivElement>(null);
  const recordRef = useRef<HTMLDivElement>(null);
  const assembleRef = useRef<HTMLDivElement>(null);
  const agentRef = useRef<HTMLButtonElement>(null);
  const automationRef = useRef<HTMLButtonElement>(null);
  const serverRef = useRef<HTMLButtonElement>(null);
  const pingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const branchRefs: Record<BranchId, React.RefObject<HTMLButtonElement | null>> = {
    agent: agentRef,
    automation: automationRef,
    server: serverRef,
  };

  useEffect(() => {
    return () => {
      if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const triggerSignal = (nextBranch?: BranchId) => {
    if (nextBranch) setSelectedBranch(nextBranch);
    setPulseKey((k) => k + 1);
    setPingState('sending');
    if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);

    pingTimerRef.current = setTimeout(() => {
      setPingState('ok');
      resetTimerRef.current = setTimeout(() => {
        setPingState('idle');
      }, 2400);
    }, 360);
  };

  const activeBranch = BRANCHES.find((b) => b.id === selectedBranch) ?? BRANCHES[0];

  return (
    <section
      id="webhook"
      className="scroll-mt-14 border-t border-white/[0.06] bg-[#0B0B0E]/85"
    >
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        <MotionReveal>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs tracking-[0.14em] text-emerald-400/90">AUTOMATION · WEBHOOK</p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
                영상 가공이 끝나면,
                <br />
                AI와 자동화로 바로 이어집니다.
              </h2>
            </div>
            <p className="max-w-[340px] text-sm text-zinc-400 break-keep">
              합치기가 끝나면 <code className="font-mono text-zinc-200">manifest.json</code>과 24시간 다운로드 링크를
              등록한 웹훅 URL로 즉시 전송합니다.
            </p>
          </div>
        </MotionReveal>

        <MotionReveal delay={0.06}>
          <StudioCard
            className="mt-10"
            innerClassName="bg-[#0F0F13]"
            glowVariant="emerald"
            spread={44}
            proximity={92}
          >
            {/* 상단 스튜디오 시그널 바 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#141419]/90 px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>POST</span>
                </span>
                <span className="text-zinc-300">assemble.succeeded</span>
                <span className="hidden text-zinc-700 sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden text-zinc-500 sm:inline">대시보드에서 URL 1회 등록</span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  data-testid="webhook-demo-status"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10.5px] transition-colors',
                    pingState === 'sending'
                      ? 'border-white/[0.15] bg-white/[0.06] text-zinc-200'
                      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
                  )}
                >
                  {pingState === 'sending' ? (
                    <>
                      <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                      <span>전송 중…</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>HTTP 200 · {activeBranch.responseTime}</span>
                    </>
                  )}
                </span>

                <button
                  type="button"
                  data-testid="webhook-demo-trigger"
                  onClick={() => triggerSignal()}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 font-mono text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/[0.22] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  <Send className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                  <span>신호 보내기</span>
                </button>
              </div>
            </div>

            {/* 메인 파이프라인 스테이지: 녹화 완료 → 영상 가공 → 자동화 갈래로 직접 분기 */}
            <div
              ref={stageRef}
              className="relative overflow-hidden bg-[#0A0A0E] px-4 py-6 sm:px-6 sm:py-8"
            >
              {/* 배경 미세 스튜디오 도트 매트릭스 */}
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.28]"
                style={{
                  backgroundImage: 'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                  maskImage: 'radial-gradient(ellipse 85% 85% at 50% 50%, #000 35%, transparent 100%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 85% 85% at 50% 50%, #000 35%, transparent 100%)',
                }}
                aria-hidden="true"
              />

              {/* 데스크톱 동적 SVG 곡선 빔 (녹화 완료 → 영상 가공 → 3갈래 자동화로 직결, 별도 웹훅 노드 없음) */}
              <div className="hidden lg:block" aria-hidden="true">
                <SignalBeam
                  containerRef={stageRef}
                  fromRef={recordRef}
                  toRef={assembleRef}
                  active
                  duration={2.1}
                  delay={0}
                  pulseKey={pulseKey}
                />
                {BRANCHES.map((branch, idx) => (
                  <SignalBeam
                    key={branch.id}
                    containerRef={stageRef}
                    fromRef={assembleRef}
                    toRef={branchRefs[branch.id]}
                    active={selectedBranch === branch.id}
                    duration={2.4}
                    delay={0.45 + idx * 0.22}
                    pulseKey={pulseKey}
                  />
                ))}
              </div>

              <div className="relative z-10 grid grid-cols-1 items-center gap-4 lg:grid-cols-[205px_240px_1fr] lg:gap-14">
                {/* 01. 녹화 완료 */}
                <div
                  ref={recordRef}
                  className="rounded-xl border border-white/[0.09] bg-[#121217]/95 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.05] text-zinc-100">
                      <Radio className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[10px] tracking-widest text-zinc-500">01</span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold tracking-tight text-zinc-50">녹화 완료</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                    화자별 4초 원본 조각 업로드 종료
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className="rounded border border-white/[0.08] bg-[#0B0B0E] px-2 py-0.5 text-zinc-300">
                      48kHz WAV
                    </span>
                    <span className="rounded border border-white/[0.08] bg-[#0B0B0E] px-2 py-0.5 text-zinc-300">
                      1080p MP4
                    </span>
                  </div>
                </div>

                {/* 모바일/태블릿 세로 커넥터 1 */}
                <div className="flex justify-center lg:hidden" aria-hidden="true">
                  <div className="relative h-6 w-px bg-white/[0.14]">
                    <span className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-emerald-400" />
                  </div>
                </div>

                {/* 02. 영상 가공 (분기 허브) */}
                <div
                  ref={assembleRef}
                  className="rounded-xl border border-emerald-500/30 bg-[#131419]/95 p-4 shadow-[0_14px_38px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(52,211,153,0.18)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 text-emerald-300">
                      <Layers className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                      02
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold tracking-tight text-zinc-50">영상 가공</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                    0초 싱크 정렬 · 트랙 합치기 완료 즉시 출력
                  </p>
                  <div className="mt-3 space-y-1 font-mono text-[10.5px]">
                    <div className="flex items-center justify-between rounded-md border border-white/[0.07] bg-[#0B0B0E] px-2.5 py-1 text-zinc-300">
                      <span>mic.wav · cam.mp4</span>
                      <span className="text-emerald-300">0.000s</span>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-white/[0.07] bg-[#0B0B0E] px-2.5 py-1 text-zinc-300">
                      <span>manifest.json</span>
                      <span className="text-zinc-500">+ 24h URL</span>
                    </div>
                  </div>
                </div>

                {/* 모바일/태블릿 세로 분기 커넥터 2 */}
                <div className="flex flex-col items-center lg:hidden" aria-hidden="true">
                  <div className="h-4 w-px bg-emerald-400/45" />
                  <div className="flex items-center gap-2 font-mono text-[10px] text-emerald-300/90">
                    <span className="h-px w-8 bg-emerald-400/35" />
                    <span>자동화 갈래</span>
                    <span className="h-px w-8 bg-emerald-400/35" />
                  </div>
                  <div className="h-4 w-px bg-emerald-400/35" />
                </div>

                {/* 03. 자동화 분기 갈래 (AI 에이전트 · 자동화 서비스 · 자체 서버) */}
                <div className="space-y-2.5" role="group" aria-label="자동화 연결 대상 예시">
                  {BRANCHES.map((branch) => {
                    const Icon = branch.icon;
                    const active = selectedBranch === branch.id;
                    return (
                      <button
                        key={branch.id}
                        ref={branchRefs[branch.id]}
                        type="button"
                        data-testid={`webhook-branch-${branch.id}`}
                        aria-pressed={active}
                        onClick={() => triggerSignal(branch.id)}
                        className={cn(
                          'group flex w-full flex-col rounded-xl border p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40',
                          active
                            ? 'border-emerald-500/40 bg-[#13171A] shadow-[0_10px_30px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(52,211,153,0.16)]'
                            : 'border-white/[0.08] bg-[#111116]/90 hover:border-white/[0.18] hover:bg-[#15151C]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors',
                                active
                                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                  : 'border-white/[0.09] bg-white/[0.04] text-zinc-300 group-hover:text-zinc-100',
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden={true} />
                            </span>
                            <span className="text-sm font-semibold tracking-tight text-zinc-50">{branch.title}</span>
                          </div>

                          <span
                            className={cn(
                              'rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors',
                              active
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-white/[0.08] bg-[#0B0B0E] text-zinc-400',
                            )}
                          >
                            {branch.tag}
                          </span>
                        </div>

                        <p className="mt-2 text-xs leading-relaxed text-zinc-400 break-keep">{branch.summary}</p>

                        <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                          {branch.actions.map((act) => (
                            <span
                              key={act}
                              className={cn(
                                'rounded border px-2 py-0.5 transition-colors',
                                active
                                  ? 'border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-200/90'
                                  : 'border-white/[0.06] bg-[#0B0B0E] text-zinc-500',
                              )}
                            >
                              {act}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 하단 실제 페이로드 · 서명 검증 인스펙터 */}
            <div className="border-t border-white/[0.07] bg-[#0D0D11]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
                  <Code2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  <span className="truncate text-zinc-300">{activeBranch.endpoint}</span>
                </div>

                <div
                  role="tablist"
                  aria-label="웹훅 스펙 보기"
                  className="inline-flex rounded-lg border border-white/[0.08] bg-[#09090C] p-0.5 font-mono text-[11px]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={consoleTab === 'payload'}
                    data-testid="webhook-tab-payload"
                    onClick={() => setConsoleTab('payload')}
                    className={cn(
                      'rounded-md px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                      consoleTab === 'payload'
                        ? 'bg-white/[0.1] text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200',
                    )}
                  >
                    전송 페이로드
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={consoleTab === 'security'}
                    data-testid="webhook-tab-security"
                    onClick={() => setConsoleTab('security')}
                    className={cn(
                      'rounded-md px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                      consoleTab === 'security'
                        ? 'bg-white/[0.1] text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200',
                    )}
                  >
                    헤더 · 서명 검증
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-white/[0.06] lg:grid-cols-[1fr_320px] lg:divide-x lg:divide-y-0">
                <div className="flex p-4 sm:p-5">
                  <pre className="w-full overflow-x-auto rounded-xl border border-white/[0.06] bg-[#09090C] p-4 font-mono text-[11px] leading-relaxed text-zinc-300">
                    <code>{consoleTab === 'payload' ? PAYLOAD_PREVIEW : SECURITY_PREVIEW}</code>
                  </pre>
                </div>

                <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-1">
                  {WEBHOOK_FACTS.map((fact) => {
                    const Icon = fact.icon;
                    return (
                      <div key={fact.title} className="flex items-start gap-2.5">
                        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-emerald-300">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-200">{fact.title}</div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500 break-keep">{fact.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </StudioCard>
        </MotionReveal>
      </div>
    </section>
  );
}
