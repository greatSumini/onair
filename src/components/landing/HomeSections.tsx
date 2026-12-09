'use client';
// 메인 랜딩 본문 — 문제 → 사용법 3단계 → 회의 중 → 회의 후 → 내 AI가 꺼내 씀 → 만든 사람 이야기 → FAQ → 마지막 CTA.
// 레퍼런스(hookable.ai · trysmooth.ai)처럼 쓰는 순서대로 보여 주고, 숫자·후기는 지어내지 않는다.
import type { ReactNode } from 'react';
import { ArrowRight, CalendarPlus, Check } from 'lucide-react';
import { useMe } from '@/client/me-context';
import { cn } from '@/lib/cn';
import { GoogleMark } from './GoogleMark';
import { AgentChatMock, AssistantPanel, MeetingNotesMock } from './MeetingMocks';
import { MotionReveal } from './primitives/MotionReveal';

/** 로그인 상태면 대시보드, 아니면 Google 로그인. 버튼 아래에 부담 없다는 한 줄을 붙인다 */
export function HomeCta({ testId }: { testId?: string }) {
  const user = useMe()?.user ?? null;
  const button = 'inline-flex h-12 items-center gap-2.5 rounded-xl bg-white px-6 text-[15px] font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';
  return (
    <div className="flex flex-col items-center gap-2">
      {user ? (
        <a href="/dashboard" data-testid={testId && 'dashboard-cta'} className={button}>
          대시보드로 이동
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      ) : (
        <a href="/api/auth/google" data-testid={testId} className={button}>
          <GoogleMark />
          Google로 무료로 시작하기
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
      <p className="text-xs text-zinc-500">오픈베타 무료 · 카드 등록 없음 · 게스트는 가입 없이 링크로</p>
    </div>
  );
}

function Section({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn('text-zinc-100', className)}>
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">{children}</div>
    </section>
  );
}

function H2({ children }: { children: ReactNode }) {
  return (
    <h2 className="max-w-[680px] text-[26px] leading-[1.25] font-bold tracking-tight text-zinc-50 break-keep sm:text-[36px]">
      {children}
    </h2>
  );
}

const PROBLEMS = [
  '받아 적느라 정작 대화에는 끼지 못했어요.',
  '“그때 뭐라고 했더라?” 녹화 파일을 처음부터 다시 돌려 봤어요.',
  '정한 건 많은데, 누가 뭘 하기로 했는지는 아무도 몰라요.',
] as const;

export function ProblemsSection() {
  return (
    <Section>
      <MotionReveal>
        <H2>미팅 끝나고 이런 적 있으시죠?</H2>
      </MotionReveal>
      <ol className="mt-10 grid gap-3 md:grid-cols-3">
        {PROBLEMS.map((item, i) => (
          <MotionReveal key={item} delay={i * 0.05}>
            <li className="h-full rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-[16px] leading-relaxed text-zinc-200 break-keep">
              <span className="block font-mono text-xs text-zinc-500">0{i + 1}</span>
              <span className="mt-2 block">{item}</span>
            </li>
          </MotionReveal>
        ))}
      </ol>
    </Section>
  );
}

/** 사용법 카드 안의 작은 브라우저 창 — 주소창과 실제 화면 일부만 그린다 */
function MiniWindow({ url, children }: { url: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0d0d10] shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-2">
        <span className="flex gap-1" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-white/15" />
          <span className="h-2 w-2 rounded-full bg-white/15" />
          <span className="h-2 w-2 rounded-full bg-white/15" />
        </span>
        <span className="flex-1 truncate rounded-md bg-white/[0.05] px-2 py-0.5 text-center font-mono text-[10px] text-zinc-500">{url}</span>
      </div>
      <div className="h-[184px] p-3">{children}</div>
    </div>
  );
}

const STEPS = [
  {
    title: '미팅을 만들어요',
    body: 'Google로 로그인하고 미팅 이름만 적으면 방이 열려요.',
    visual: (
      <MiniWindow url="onair.so/dashboard">
        <p className="text-[13px] font-semibold text-zinc-100">새 회차</p>
        <div className="mt-2 flex items-center gap-1.5">
          <span className="flex h-8 flex-1 items-center rounded-lg border border-white/10 bg-[#09090B] px-2.5 text-[11px] text-zinc-300">
            주간 싱크<span className="ml-px h-3.5 w-px animate-pulse bg-zinc-300" />
          </span>
          <span className="inline-flex h-8 items-center rounded-lg bg-white px-2.5 text-[11px] font-semibold text-zinc-950">만들기</span>
        </div>
        <p className="mt-4 text-[10px] font-medium text-zinc-500">내 회차</p>
        <ul className="mt-1.5 space-y-1.5 text-[11px]">
          {[
            ['고객 인터뷰 #4', '12/01'],
            ['팟캐스트 EP.03', '11/28'],
          ].map(([name, date]) => (
            <li key={name} className="flex justify-between rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-zinc-400">
              <span>{name}</span>
              <span className="font-mono text-zinc-600">{date}</span>
            </li>
          ))}
        </ul>
      </MiniWindow>
    ),
  },
  {
    title: '링크를 보내요',
    body: '게스트 링크를 복사해 보내거나 캘린더에 넣어 초대해요. 상대는 PC 브라우저에서 링크만 열면 들어와요.',
    visual: (
      <MiniWindow url="onair.so/dashboard">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-100">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          회차가 준비되었습니다
        </p>
        <p className="mt-2.5 text-[10px] text-zinc-500">게스트 초대 링크</p>
        <div className="mt-1 flex items-center gap-1.5">
          <span className="flex h-8 min-w-0 flex-1 items-center truncate rounded-lg border border-white/10 bg-[#09090B] px-2.5 font-mono text-[10px] text-zinc-400">
            onair.so/ep03?t=k9x•••
          </span>
          <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-300">
            <Check className="h-3 w-3" />
            복사됨
          </span>
        </div>
        <div className="mt-3 flex gap-2 rounded-lg border border-sky-400/20 bg-sky-500/10 p-2.5">
          <CalendarPlus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
          <div className="min-w-0 text-[11px] leading-snug">
            <p className="font-semibold text-zinc-100">주간 싱크</p>
            <p className="text-zinc-400">목 14:00–15:00 · 게스트 2명 초대</p>
          </div>
        </div>
      </MiniWindow>
    ),
  },
  {
    title: '녹화를 눌러요',
    body: '미팅방에서 녹화 시작을 누르면 끝이에요. 정지하면 회의록과 사람별 원본이 정리돼요.',
    visual: (
      <MiniWindow url="onair.so/ep03">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-300">주간 싱크</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
            REC <span className="font-mono text-zinc-100">00:12</span>
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {[
            ['지은', '/landing/studio-guest.jpg'],
            ['민호', '/landing/studio-host.jpg'],
          ].map(([name, img]) => (
            <div key={name} className="relative aspect-video overflow-hidden rounded-md bg-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1 text-[9px] text-white">{name}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 truncate text-[10px] text-zinc-400">
          <span className="font-semibold text-zinc-200">지은</span> 이번 달 가입은 늘었는데…
        </p>
        <div className="mt-2 flex justify-center">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-md border border-red-500/45 bg-red-500/15 px-2.5 text-[10px] font-semibold text-red-200">
            <span className="h-2 w-2 rounded-[2px] bg-current" />
            녹화 정지
          </span>
        </div>
      </MiniWindow>
    ),
  },
] as const;

/** 사용법 — 단계마다 실제 대시보드·미팅방 화면을 줄인 목업을 붙인다 */
export function HowToUseSection() {
  return (
    <Section>
      <MotionReveal>
        <H2>OnAir 사용 방법</H2>
      </MotionReveal>
      <ol className="mt-10 grid gap-3 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <MotionReveal key={step.title} delay={i * 0.05}>
            <li className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <span className="text-sm font-semibold text-emerald-300">STEP {i + 1}</span>
              <h3 className="mt-2 text-[20px] leading-snug font-bold tracking-tight text-zinc-50 break-keep">{step.title}</h3>
              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-zinc-400 break-keep">{step.body}</p>
              <div className="mt-5" aria-hidden="true">
                {step.visual}
              </div>
            </li>
          </MotionReveal>
        ))}
      </ol>
    </Section>
  );
}

function FeatureRow({
  step,
  title,
  body,
  points,
  visual,
}: {
  step: string;
  title: string;
  body: string;
  points: readonly string[];
  visual: ReactNode;
}) {
  return (
    <MotionReveal>
      <div className="grid items-center gap-8 md:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-sm font-semibold text-emerald-300">{step}</p>
          <h3 className="mt-2 text-[24px] leading-snug font-bold tracking-tight text-zinc-50 break-keep">{title}</h3>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-400 break-keep">{body}</p>
          <ul className="mt-4 space-y-1.5 text-[14px] text-zinc-300">
            {points.map((p) => (
              <li key={p} className="flex gap-2">
                <span className="text-emerald-500" aria-hidden="true">
                  ✓
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        {visual}
      </div>
    </MotionReveal>
  );
}

export function FlowSection() {
  return (
    <Section>
      <div className="space-y-20">
        <FeatureRow
          step="미팅 중"
          title="자막이 달리고, AI가 옆에서 거들어요"
          body="누가 무슨 말을 했는지 실시간으로 적히고, 놓친 숫자나 지난 미팅 내용은 AI에게 바로 물어보면 돼요."
          points={['사람마다 이름이 붙는 실시간 자막', '흐름에 맞는 다음 멘트 추천', '“지난주에 뭐라 했지?” 바로 질문']}
          visual={
            <div className="rounded-2xl border border-white/10 bg-[#0d0d10] p-5 shadow-[0_30px_80px_rgba(0,0,0,0.5)]">
              <AssistantPanel />
            </div>
          }
        />
        <FeatureRow
          step="미팅 후"
          title="정한 것과 할 일이 정리돼 있어요"
          body="회의록과 함께, 사람마다 마이크·카메라·공유 화면이 원본 그대로 따로 남아요. 영상으로 다시 써도 화질이 그대로예요."
          points={['결정 사항·할 일 자동 정리', '사람별 48kHz 음성 · 1080p 영상', '공유 화면도 따로 저장']}
          visual={<MeetingNotesMock />}
        />
        <FeatureRow
          step="그다음"
          title="내 AI가 미팅 기록을 꺼내 써요"
          body="Claude·Cursor에 주소 하나만 넣으면, 지난 미팅을 찾아 읽고 정리해 줘요. 스크립트로 받고 싶으면 CLI와 API도 있어요."
          points={['MCP · CLI · REST API', '녹화가 끝나면 웹훅으로 알림', '녹화 시작은 미팅방 안에서만']}
          visual={<AgentChatMock />}
        />
      </div>
    </Section>
  );
}

/** 만든 사람의 실제 사용 이야기 — 후기를 지어내지 않고 실사용 기록으로 대신한다 */
export function MakersNoteSection() {
  return (
    <Section>
      <MotionReveal>
        <figure className="mx-auto max-w-[760px] text-center">
          <blockquote className="text-[20px] leading-relaxed font-medium text-zinc-100 break-keep sm:text-[24px]">
            “팟캐스트를 Zoom으로 녹화하고 편집하다가, 울리는 목소리를 지우고 누가 말했는지 음색으로 맞히는 데 매번 몇 시간을
            썼어요. 그래서 직접 만들었어요.”
          </blockquote>
          <figcaption className="mt-5 text-sm text-zinc-500">
            OnAir 팀 · 바이브마피아 × 게으른세무사 팟캐스트 녹화에 쓰는 중
          </figcaption>
        </figure>
      </MotionReveal>
    </Section>
  );
}

const FAQ = [
  ['상대방도 가입해야 하나요?', '아니요. 진행자가 보낸 링크를 PC 브라우저에서 열면 바로 들어와요. 설치도 가입도 없어요.'],
  ['미팅에 봇이 들어오나요?', '아니요. OnAir 미팅방 자체에서 자막과 AI 비서가 돌아가서, 참가자 목록에 낯선 봇이 끼지 않아요.'],
  ['모르는 새 녹화되지는 않나요?', '녹화 시작과 정지는 미팅방 안에서만 누를 수 있어요. API나 에이전트로는 녹화를 켤 수 없어요.'],
  [
    '무료로 어디까지 쓸 수 있나요?',
    '오픈베타 동안 월 10회, 미팅당 최대 4명, 실시간 자막은 월 5시간까지 무료예요. 원본은 7일, 결과 폴더는 14일 보관해요.',
  ],
  ['어떤 환경에서 되나요?', '컴퓨터의 Chrome·Edge·웨일·Safari·Firefox에서 돼요. 휴대폰은 녹화 중 화면이 꺼지면 녹화가 멈춰서 지원하지 않아요. 휴대폰이나 카카오톡 안에서 링크를 열면 PC로 옮기는 방법을 안내해요.'],
] as const;

export function FaqSection() {
  return (
    <Section>
      <MotionReveal>
        <H2>아직 고민되는 게 있다면</H2>
      </MotionReveal>
      <dl className="mt-10 divide-y divide-white/10 border-y border-white/10">
        {FAQ.map(([q, a]) => (
          <div key={q} className="grid gap-2 py-5 md:grid-cols-[1fr_1.6fr]">
            <dt className="font-semibold text-zinc-100">{q}</dt>
            <dd className="text-[15px] leading-relaxed text-zinc-400 break-keep">{a}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 text-sm text-zinc-500">
        더 궁금한 건{' '}
        <a href="mailto:support@onair.so" className="font-mono text-zinc-300 underline decoration-white/25 underline-offset-4 hover:text-white">
          support@onair.so
        </a>
        로 보내 주세요. 한도는{' '}
        <a href="/pricing" className="text-zinc-300 underline decoration-white/25 underline-offset-4 hover:text-white">
          Pricing
        </a>
        에 자세히 있어요.
      </p>
    </Section>
  );
}

export function FinalCtaSection() {
  return (
    <Section>
      <MotionReveal>
        <div className="flex flex-col items-center text-center">
          <h2 className="text-[28px] leading-tight font-bold tracking-tight text-zinc-50 break-keep sm:text-[40px]">
            다음 미팅, 링크 하나만 보내 보세요.
          </h2>
          <div className="mt-8">
            <HomeCta />
          </div>
        </div>
      </MotionReveal>
    </Section>
  );
}
