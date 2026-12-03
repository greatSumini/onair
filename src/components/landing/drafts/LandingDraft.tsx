'use client';
// 랜딩 리뉴얼 시안 3개 — A 회의형(회의 중→후 흐름) · B 녹화형(Zoom 녹화와 전후 비교, 밝은 화면) · C 에이전트형(AI가 회의 기록을 꺼내 씀).
// 레퍼런스(hookable.ai · trysmooth.ai) 구조: 근거 배지 → 결과형 H1 → 쓰는 법 한 문장 → CTA+부담 없음 → 대상 → 문제 → 시간순 기능 → 신뢰·FAQ → CTA.
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { BeforeAfterSection } from '@/components/landing/BeforeAfterSection';
import { GoogleMark } from '@/components/landing/GoogleMark';
import { AgentChatMock, LiveMeetingMock, MeetingNotesMock, ZoomVsOnAirMock } from './DraftMocks';

export type DraftId = 'a' | 'b' | 'c';

function Cta({ light, label = 'Google로 무료로 시작하기' }: { light?: boolean; label?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 sm:items-start">
      <a
        href="/api/auth/google"
        className={cn(
          'inline-flex h-12 items-center gap-2.5 rounded-xl px-6 text-[15px] font-semibold transition-colors',
          light ? 'bg-zinc-950 text-white hover:bg-zinc-800' : 'bg-white text-zinc-950 hover:bg-zinc-200',
        )}
      >
        <GoogleMark />
        {label}
        <ArrowRight className="h-4 w-4" />
      </a>
      <p className={cn('text-xs', light ? 'text-zinc-500' : 'text-zinc-500')}>
        오픈베타 무료 · 카드 등록 없음 · 게스트는 가입 없이 링크로
      </p>
    </div>
  );
}

function Section({
  children,
  light,
  id,
  className,
}: {
  children: ReactNode;
  light?: boolean;
  id?: string;
  className?: string;
}) {
  return (
    <section id={id} className={cn(light ? 'bg-[#FAFAF7] text-zinc-900' : 'text-zinc-100', className)}>
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">{children}</div>
    </section>
  );
}

function H2({ children, light, sub }: { children: ReactNode; light?: boolean; sub?: ReactNode }) {
  return (
    <div className="max-w-[680px]">
      <h2
        className={cn(
          'text-[26px] leading-[1.25] font-bold tracking-tight break-keep sm:text-[36px]',
          light ? 'text-zinc-950' : 'text-zinc-50',
        )}
      >
        {children}
      </h2>
      {sub && <p className={cn('mt-3 text-[16px] leading-relaxed break-keep', light ? 'text-zinc-600' : 'text-zinc-400')}>{sub}</p>}
    </div>
  );
}

/** 고객이 실제로 겪는 장면 세 개 — Smooth의 '혹시 이런 경험?' 구조 */
function Problems({ light, title, items }: { light?: boolean; title: string; items: readonly string[] }) {
  return (
    <Section light={light}>
      <H2 light={light}>{title}</H2>
      <ol className="mt-10 grid gap-3 md:grid-cols-3">
        {items.map((item, i) => (
          <li
            key={item}
            className={cn(
              'rounded-2xl border p-5 text-[16px] leading-relaxed break-keep',
              light ? 'border-black/10 bg-white text-zinc-800' : 'border-white/10 bg-white/[0.03] text-zinc-200',
            )}
          >
            <span className={cn('block font-mono text-xs', light ? 'text-zinc-400' : 'text-zinc-500')}>0{i + 1}</span>
            <span className="mt-2 block">{item}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** 기능 한 줄 = 제목 + 한 문장 + 목업. 레퍼런스처럼 '쓰는 순서'로 묶는다 */
function FeatureRow({
  step,
  title,
  body,
  points,
  visual,
  light,
}: {
  step: string;
  title: string;
  body: string;
  points: readonly string[];
  visual: ReactNode;
  light?: boolean;
}) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-[0.8fr_1.2fr]">
      <div>
        <p className={cn('text-sm font-semibold', light ? 'text-emerald-700' : 'text-emerald-300')}>{step}</p>
        <h3 className={cn('mt-2 text-[24px] leading-snug font-bold tracking-tight break-keep', light ? 'text-zinc-950' : 'text-zinc-50')}>
          {title}
        </h3>
        <p className={cn('mt-3 text-[15px] leading-relaxed break-keep', light ? 'text-zinc-600' : 'text-zinc-400')}>{body}</p>
        <ul className={cn('mt-4 space-y-1.5 text-[14px]', light ? 'text-zinc-700' : 'text-zinc-300')}>
          {points.map((p) => (
            <li key={p} className="flex gap-2">
              <span className="text-emerald-500">✓</span>
              {p}
            </li>
          ))}
        </ul>
      </div>
      {visual}
    </div>
  );
}

const FAQ = [
  ['상대방도 가입해야 하나요?', '아니요. 진행자가 보낸 링크를 Chrome에서 열면 바로 들어와요. 설치도 가입도 없어요.'],
  ['회의에 봇이 들어오나요?', '아니요. OnAir 회의실 자체에서 자막과 AI 비서가 돌아가서, 참가자 목록에 낯선 봇이 끼지 않아요.'],
  ['모르는 새 녹화되지는 않나요?', '녹화 시작과 정지는 회의실 안에서만 누를 수 있어요. API나 에이전트로는 녹화를 켤 수 없어요.'],
  ['무료로 어디까지 쓸 수 있나요?', '오픈베타 동안 월 10회, 회의당 최대 4명, 실시간 자막은 월 5시간까지 무료예요. 원본은 7일, 결과 폴더는 14일 보관해요.'],
  ['어떤 환경에서 되나요?', '지금은 Chrome 데스크톱만 지원해요. 모바일과 다른 브라우저는 준비 중이에요.'],
] as const;

function Faq({ light }: { light?: boolean }) {
  return (
    <Section light={light}>
      <H2 light={light}>아직 고민되는 게 있다면</H2>
      <dl className={cn('mt-10 divide-y border-y', light ? 'divide-black/10 border-black/10' : 'divide-white/10 border-white/10')}>
        {FAQ.map(([q, a]) => (
          <div key={q} className="grid gap-2 py-5 md:grid-cols-[1fr_1.6fr]">
            <dt className={cn('font-semibold', light ? 'text-zinc-950' : 'text-zinc-100')}>{q}</dt>
            <dd className={cn('text-[15px] leading-relaxed break-keep', light ? 'text-zinc-600' : 'text-zinc-400')}>{a}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function FinalCta({ light, title }: { light?: boolean; title: string }) {
  return (
    <Section light={light}>
      <div className="flex flex-col items-center text-center">
        <h2 className={cn('text-[28px] leading-tight font-bold tracking-tight break-keep sm:text-[40px]', light ? 'text-zinc-950' : 'text-zinc-50')}>
          {title}
        </h2>
        <div className="mt-8">
          <Cta light={light} />
        </div>
      </div>
    </Section>
  );
}

/** 만든 사람의 실제 사용 이야기 — 후기를 지어내지 않고 실사용 기록으로 대체 */
function MakersNote({ light }: { light?: boolean }) {
  return (
    <Section light={light}>
      <figure className="mx-auto max-w-[760px] text-center">
        <blockquote className={cn('text-[20px] leading-relaxed font-medium break-keep sm:text-[24px]', light ? 'text-zinc-900' : 'text-zinc-100')}>
          “팟캐스트를 Zoom으로 녹화하고 편집하다가, 울리는 목소리를 지우고 누가 말했는지 음색으로 맞히는 데 매번 몇 시간을 썼어요. 그래서
          직접 만들었어요.”
        </blockquote>
        <figcaption className={cn('mt-5 text-sm', light ? 'text-zinc-500' : 'text-zinc-500')}>
          OnAir 팀 · 바이브마피아 × 게으른세무사 팟캐스트 녹화에 쓰는 중
        </figcaption>
      </figure>
    </Section>
  );
}

// ───────────────── 시안 A · 회의형 ─────────────────
function DraftA() {
  return (
    <>
      <section className="mx-auto w-full max-w-[1080px] px-5 pt-14 pb-16 text-center sm:px-6">
        <p className="text-sm text-zinc-400">링크 하나로 여는 회의실 · 자막 · AI 비서 · 원본 녹화</p>
        <h1 className="mt-4 text-[36px] leading-[1.15] font-bold tracking-tight text-zinc-50 break-keep sm:text-[56px]">
          회의는 대화만 하세요.
          <br />
          기록은 OnAir가 할게요.
        </h1>
        <p className="mx-auto mt-5 max-w-[620px] text-[17px] leading-relaxed text-zinc-400 break-keep">
          말하는 동안 자막이 달리고, 막히면 AI가 다음 할 말을 챙겨 줘요. 회의가 끝나면 회의록과 사람별 원본 영상이 남아요.
        </p>
        <div className="mt-8 flex justify-center">
          <Cta />
        </div>
        <LiveMeetingMock className="mt-14" />
      </section>

      <Problems
        title="회의 끝나고 이런 적 있으시죠?"
        items={[
          '받아 적느라 정작 대화에는 끼지 못했어요.',
          '“그때 뭐라고 했더라?” 녹화 파일을 처음부터 다시 돌려 봤어요.',
          '정한 건 많은데, 누가 뭘 하기로 했는지는 아무도 몰라요.',
        ]}
      />

      <Section>
        <div className="space-y-20">
          <FeatureRow
            step="회의 중"
            title="자막이 달리고, AI가 옆에서 거들어요"
            body="누가 무슨 말을 했는지 실시간으로 적히고, 놓친 숫자나 지난 회의 내용은 AI에게 바로 물어보면 돼요."
            points={['사람마다 이름이 붙는 실시간 자막', '흐름에 맞는 다음 멘트 추천', '“지난주에 뭐라 했지?” 바로 질문']}
            visual={<LiveMeetingMock />}
          />
          <FeatureRow
            step="회의 후"
            title="정한 것과 할 일이 정리돼 있어요"
            body="회의록과 함께, 사람마다 마이크·카메라·공유 화면이 원본 그대로 따로 남아요. 영상으로 다시 써도 화질이 그대로예요."
            points={['결정 사항·할 일 자동 정리', '사람별 48kHz 음성 · 1080p 영상', '공유 화면도 따로 저장']}
            visual={<MeetingNotesMock />}
          />
          <FeatureRow
            step="그다음"
            title="내 AI가 회의 기록을 꺼내 써요"
            body="Claude·Cursor에 주소 하나만 넣으면, 지난 회의를 찾아 읽고 정리해 줘요. 스크립트로 받고 싶으면 CLI와 API도 있어요."
            points={['MCP · CLI · REST API', '녹화가 끝나면 웹훅으로 알림', '녹화 시작은 회의실 안에서만']}
            visual={<AgentChatMock />}
          />
        </div>
      </Section>

      <BeforeAfterSection />
      <MakersNote />
      <Faq />
      <FinalCta title="다음 회의, 링크 하나만 보내 보세요." />
    </>
  );
}

// ───────────────── 시안 B · 녹화형 (밝은 화면) ─────────────────
function DraftB() {
  return (
    <div className="bg-[#FAFAF7] text-zinc-900">
      <section className="mx-auto grid w-full max-w-[1080px] items-center gap-12 px-5 pt-16 pb-20 sm:px-6 md:grid-cols-[1fr_1.05fr]">
        <div className="text-center sm:text-left">
          <p className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            팟캐스트 편집하다 지쳐서 직접 만들었어요
          </p>
          <h1 className="mt-5 text-[36px] leading-[1.15] font-bold tracking-tight text-zinc-950 break-keep sm:text-[44px]">
            울리는 Zoom 녹화 대신,
            <br />
            사람마다 깨끗한 원본.
          </h1>
          <p className="mt-5 text-[17px] leading-relaxed text-zinc-600 break-keep">
            게스트는 링크만 열면 돼요. 각자의 목소리·얼굴·화면이 원본 그대로, 시간까지 맞춰 따로 저장돼요. 녹화하는 동안엔 자막과 AI 비서가
            같이 있어요.
          </p>
          <div className="mt-8">
            <Cta light />
          </div>
        </div>
        <ZoomVsOnAirMock />
      </section>

      <BeforeAfterSection />

      <Section light>
        <H2 light sub="세팅은 없어요. 평소 Zoom 링크 보내던 것처럼 하면 돼요.">이렇게 써요</H2>
        <ol className="mt-10 grid gap-3 md:grid-cols-3">
          {[
            ['링크 보내기', 'Google로 로그인하고 회의를 만들면 초대 링크가 나와요. 게스트는 열기만 하면 돼요.'],
            ['평소처럼 대화하기', '각자 브라우저가 자기 마이크·카메라를 녹화해요. 자막이 달리고 AI 비서가 옆에 있어요.'],
            ['폴더 받기', '끝나면 사람별 원본과 자막 파일이 시간이 맞춰진 폴더로 나와요. 편집 툴에 그대로 올리세요.'],
          ].map(([t, b], i) => (
            <li key={t} className="rounded-2xl border border-black/10 bg-white p-6">
              <span className="font-mono text-xs text-zinc-400">0{i + 1}</span>
              <p className="mt-2 text-[18px] font-bold text-zinc-950">{t}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-zinc-600 break-keep">{b}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section light>
        <div className="space-y-20">
          <FeatureRow
            light
            step="녹화하는 동안"
            title="진행하면서 받아 적지 않아도 돼요"
            body="실시간 자막으로 흐름을 놓치지 않고, 다음 질문이 막히면 AI가 이어 갈 멘트를 추천해요."
            points={['사람마다 이름이 붙는 자막', '다음 질문·멘트 추천', '지난 회차 내용 바로 질문']}
            visual={<LiveMeetingMock />}
          />
          <FeatureRow
            light
            step="녹화가 끝나면"
            title="편집 전에 할 일이 없어요"
            body="누가 언제 말했는지 자막이 붙어 있고, 정리된 요약까지 같이 나와요. 쇼츠 뽑을 구간도 자막에서 찾으면 돼요."
            points={['사람별 mic.wav · cam.mp4', '화자 이름이 붙은 자막 파일', 'Claude에서 MCP로 바로 꺼내 쓰기']}
            visual={<MeetingNotesMock light />}
          />
        </div>
      </Section>

      <MakersNote light />
      <Faq light />
      <FinalCta light title="다음 녹화는 Zoom 대신, OnAir 링크 하나만 보내 보세요." />
    </div>
  );
}

// ───────────────── 시안 C · 에이전트형 ─────────────────
function DraftC() {
  return (
    <>
      <section className="mx-auto grid w-full max-w-[1080px] items-center gap-12 px-5 pt-16 pb-20 sm:px-6 md:grid-cols-[1fr_1.1fr]">
        <div className="text-center sm:text-left">
          <p className="font-mono text-xs text-violet-300">MCP · CLI · API로 열려 있는 회의실</p>
          <h1 className="mt-4 text-[36px] leading-[1.15] font-bold tracking-tight text-zinc-50 break-keep sm:text-[44px]">
            회의가 끝나면,
            <br />내 AI가 이미 알고 있어요.
          </h1>
          <p className="mt-5 text-[17px] leading-relaxed text-zinc-400 break-keep">
            OnAir에서 한 회의는 자막·결정 사항·원본 영상까지 전부 Claude와 Cursor가 읽을 수 있어요. 회의록을 옮겨 붙이지 말고, 그냥 물어보세요.
          </p>
          <div className="mt-8">
            <Cta />
          </div>
        </div>
        <AgentChatMock />
      </section>

      <Problems
        title="회의 기록이 AI한테 닿지 않아서 생기는 일"
        items={[
          'Zoom 녹화를 다시 돌려 듣고, 필요한 부분만 받아 적어서 ChatGPT에 붙여 넣어요.',
          '회의록 앱마다 내보내기 형식이 달라서, 에이전트가 쓰려면 매번 손으로 옮겨요.',
          '회의 봇을 초대하면 상대방이 “저건 뭐예요?” 하고 물어봐요.',
        ]}
      />

      <Section>
        <div className="space-y-20">
          <FeatureRow
            step="01 · 회의"
            title="봇 없이, 회의실이 직접 듣고 적어요"
            body="링크로 여는 회의실 자체에서 자막과 AI 비서가 돌아가요. 낯선 봇이 참가자로 들어오지 않아요."
            points={['실시간 자막 · 멘트 추천 · 질문', '게스트는 가입·설치 없이', '녹화 시작은 회의실 안에서만']}
            visual={<LiveMeetingMock />}
          />
          <FeatureRow
            step="02 · 기록"
            title="AI가 읽기 좋은 모양으로 남아요"
            body="자막은 화자 이름이 붙은 텍스트로, 영상·음성은 사람별 원본 파일로 남아요. 사람이 봐도, AI가 읽어도 바로 써요."
            points={['transcript.md · 결정 사항 · 할 일', '사람별 48kHz 음성 · 1080p 영상', '녹화가 끝나면 웹훅 · 이메일 알림']}
            visual={<MeetingNotesMock />}
          />
        </div>
      </Section>

      <Section>
        <div className="grid items-center gap-10 md:grid-cols-2">
          <H2 sub="Claude·Cursor에는 MCP 주소 하나, 터미널에는 설치 한 줄. 같은 키로 REST API도 써요.">03 · 꺼내 쓰기</H2>
          <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-black/40 p-5 font-mono text-[12px] leading-relaxed text-zinc-300">
{`$ onair meetings --since monday
그로스 회의      11/30  41분  지은·민호·나
기획 회의        12/01  28분  수민·나

$ onair transcript 1201-k3f9 --format md > notes.md
$ onair download 1201-k3f9 --out ./raw`}
          </pre>
        </div>
      </Section>

      <BeforeAfterSection />
      <Faq />
      <FinalCta title="다음 회의부터 AI가 같이 듣게 하세요." />
    </>
  );
}

export function LandingDraft({ id }: { id: DraftId }) {
  if (id === 'a') return <DraftA />;
  if (id === 'b') return <DraftB />;
  return <DraftC />;
}
