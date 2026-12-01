'use client';
// 완료 웹훅 & 자동화 파이프라인 섹션 — 녹화 완료 → 원본 정리 → AI·자동화 분기 다이어그램 + 접이식 개발자 스펙.
import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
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
    actions: ['화자별 자막', '쇼츠 하이라이트', '내용 요약'],
    endpoint: 'https://agent.example.com/webhooks/podroom',
    responseTime: '128ms',
    icon: Bot,
  },
  {
    id: 'automation',
    tag: 'n8n · Make',
    title: '자동화 서비스',
    actions: ['Drive · NAS 백업', 'Slack · Discord 알림', 'Notion 등록'],
    endpoint: 'https://n8n.example.com/webhook/podroom-done',
    responseTime: '94ms',
    icon: Workflow,
  },
  {
    id: 'server',
    tag: 'CUSTOM',
    title: '자체 서버 · 파이프라인',
    actions: ['사내 CMS 연동', '후처리 배치', '자동 배포'],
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
Authorization:       Bearer ••••••••  // 선택 설정`;

const WEBHOOK_PILLS = [
  { icon: CheckCircle2, label: '24시간 다운로드 링크' },
  { icon: KeyRound, label: 'HMAC 서명 검증' },
  { icon: RefreshCw, label: '자동 3회 재시도' },
  { icon: ShieldCheck, label: 'HTTPS 전용' },
] as const;

export function WebhookAutomationSection() {
  const [selectedBranch, setSelectedBranch] = useState<BranchId>('agent');
  const [specOpen, setSpecOpen] = useState(false);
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
                녹화가 끝나면,
                <br />
                AI와 자동화로 바로 이어집니다.
              </h2>
            </div>
            <p className="max-w-[320px] text-sm text-zinc-400 break-keep">
              원본 소스가 준비되는 순간, 등록한 웹훅으로 다운로드 링크를 바로 보냅니다.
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
            {/* 상단 시그널 바 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#141419]/90 px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>POST</span>
                </span>
                <span className="text-zinc-300">assemble.succeeded</span>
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

            {/* 메인 파이프라인 스테이지: 녹화 완료 → 원본 정리 → 3갈래 자동화 */}
            <div
              ref={stageRef}
              className="relative overflow-hidden bg-[#0A0A0E] px-4 py-6 sm:px-6 sm:py-8"
            >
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

              <div className="relative z-10 grid grid-cols-1 items-center gap-4 lg:grid-cols-[195px_235px_1fr] lg:gap-14">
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
                  <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className="rounded border border-white/[0.08] bg-[#0B0B0E] px-2 py-0.5 text-zinc-300">
                      WAV 오디오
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

                {/* 02. 원본 정리 */}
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
                  <h3 className="mt-3 text-sm font-semibold tracking-tight text-zinc-50">원본 정리</h3>
                  <div className="mt-2.5 space-y-1 font-mono text-[10.5px]">
                    <div className="flex items-center justify-between rounded-md border border-white/[0.07] bg-[#0B0B0E] px-2.5 py-1 text-zinc-300">
                      <span>화자별 WAV·MP4</span>
                      <span className="text-emerald-300">자동 싱크</span>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-white/[0.07] bg-[#0B0B0E] px-2.5 py-1 text-zinc-300">
                      <span>다운로드 링크</span>
                      <span className="text-zinc-500">즉시 전송</span>
                    </div>
                  </div>
                </div>

                {/* 모바일/태블릿 세로 분기 커넥터 2 */}
                <div className="flex flex-col items-center lg:hidden" aria-hidden="true">
                  <div className="h-4 w-px bg-emerald-400/45" />
                  <div className="flex items-center gap-2 font-mono text-[10px] text-emerald-300/90">
                    <span className="h-px w-8 bg-emerald-400/35" />
                    <span>자동화 연결</span>
                    <span className="h-px w-8 bg-emerald-400/35" />
                  </div>
                  <div className="h-4 w-px bg-emerald-400/35" />
                </div>

                {/* 03. 자동화 분기 갈래 */}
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

                        <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[10.5px]">
                          {branch.actions.map((act) => (
                            <span
                              key={act}
                              className={cn(
                                'rounded border px-2 py-0.5 transition-colors',
                                active
                                  ? 'border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-200/90'
                                  : 'border-white/[0.06] bg-[#0B0B0E] text-zinc-400',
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

            {/* 하단 요약 바 + 개발자용 페이로드·서명 접이식 토글 */}
            <div className="border-t border-white/[0.07] bg-[#0D0D11]">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {WEBHOOK_PILLS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <span
                        key={item.label}
                        className="inline-flex items-center gap-1.5 text-xs text-zinc-400"
                      >
                        <Icon className="h-3.5 w-3.5 text-emerald-400/90" aria-hidden="true" />
                        <span>{item.label}</span>
                      </span>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-expanded={specOpen}
                  onClick={() => setSpecOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 font-mono text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/[0.2] hover:bg-white/[0.08] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  <Code2 className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  <span>{specOpen ? '웹훅 스펙 접기' : '페이로드 · 서명 예시'}</span>
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 text-zinc-400 transition-transform duration-200', specOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {specOpen && (
                <div className="border-t border-white/[0.06] px-4 py-4 sm:px-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-zinc-400">{activeBranch.endpoint}</span>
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
                        헤더 · 서명
                      </button>
                    </div>
                  </div>

                  <pre className="w-full overflow-x-auto rounded-xl border border-white/[0.06] bg-[#09090C] p-4 font-mono text-[11px] leading-relaxed text-zinc-300">
                    <code>{consoleTab === 'payload' ? PAYLOAD_PREVIEW : SECURITY_PREVIEW}</code>
                  </pre>
                </div>
              )}
            </div>
          </StudioCard>
        </MotionReveal>
      </div>
    </section>
  );
}
