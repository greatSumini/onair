'use client';
// OnAir 메인 랜딩 — Hero(미팅 화면 목업) · 문제 · 미팅 중→후→내 AI가 꺼내 씀 · 화질/소리 체험 · 만든 사람 이야기 · FAQ · 마지막 CTA.
// 구조와 문체는 hookable.ai · trysmooth.ai 분석(2026-12-03)을 따른다. 자세한 설명은 /features·/docs·/pricing에 둔다.
import type { ReactNode } from 'react';
import { useMe } from '@/client/me-context';
import { ContactFab } from '@/components/landing/ContactFab';
import { BeforeAfterSection } from '@/components/landing/BeforeAfterSection';
import { DevLoginPanel } from '@/components/landing/DevLoginPanel';
import {
  FaqSection,
  FinalCtaSection,
  FlowSection,
  HomeCta,
  MakersNoteSection,
  ProblemsSection,
} from '@/components/landing/HomeSections';
import { LiveMeetingMock } from '@/components/landing/MeetingMocks';
import type { UserStatus } from '@/shared/types';

const STATUS_BADGE: Record<UserStatus, { label: string; tone: string }> = {
  approved: {
    label: '진행자 계정',
    tone: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
  pending: {
    label: '진행자 계정',
    tone: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
  rejected: {
    label: '이용 제한',
    tone: 'border-zinc-500/25 bg-zinc-500/10 text-zinc-300',
  },
};

export function LandingScreen(): ReactNode {
  const me = useMe();
  const user = me?.user ?? null;
  const devLoginEnabled = me?.devLoginEnabled === true;

  return (
    <>
      <ContactFab />
      <section className="mx-auto w-full max-w-[1080px] px-5 pt-14 pb-16 text-center sm:px-6 sm:pt-20">
        <h1 className="text-[36px] leading-[1.15] font-bold tracking-tight text-zinc-50 break-keep sm:text-[56px]">
          온라인 미팅,
          <br />
          이제 AI랑 같이 하세요
        </h1>
        <p className="mx-auto mt-5 max-w-[620px] text-[17px] leading-relaxed text-zinc-400 break-keep">
          링크 하나로 열고, 미팅하는 동안 AI가 받아 적고 거들어요. 녹화는 사람마다 원본 화질로 따로 남아요.
        </p>
        <div className="mt-8 flex justify-center">
          <HomeCta testId="google-login-cta" />
        </div>

        {user && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
            <span className="font-mono text-zinc-300">{user.email}</span>
            <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[user.status].tone}`}>
              {STATUS_BADGE[user.status].label}
            </span>
          </div>
        )}

        {/* 로컬 개발 전용 로그인 — 프로덕션에서는 devLoginEnabled가 false라 아예 렌더링되지 않는다 */}
        {devLoginEnabled && (
          <div className="flex w-full justify-center">
            <DevLoginPanel />
          </div>
        )}

        <LiveMeetingMock className="mt-14" />
      </section>

      <ProblemsSection />
      <FlowSection />
      {/* 증거: 360p↔1080p 드래그 슬라이더 + 울림↔48kHz 직접 듣기 */}
      <BeforeAfterSection />
      <MakersNoteSection />
      <FaqSection />
      <FinalCtaSection />
    </>
  );
}
