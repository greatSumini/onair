'use client';
// OnAir 메인 랜딩 — Hero + 실사 녹화실 스테이지 · 화질/소리 체험 · 기능 3개 요약(→ /features) · 개발자 띠(→ /docs) · 오픈베타 CTA(→ /pricing).
// 자세한 설명은 /features·/docs·/pricing에 두고 여기서는 증거와 요약만 보인다.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useMe } from '@/client/me-context';
import { ContactFab } from '@/components/landing/ContactFab';
import { BetaGuideSection } from '@/components/landing/BetaGuideSection';
import { BeforeAfterSection } from '@/components/landing/BeforeAfterSection';
import { DevLoginPanel } from '@/components/landing/DevLoginPanel';
import { DeveloperBandSection } from '@/components/landing/DeveloperBandSection';
import { FeatureSummarySection } from '@/components/landing/FeatureSummarySection';
import { GoogleMark } from '@/components/landing/GoogleMark';
import { StudioHeroPreview } from '@/components/landing/StudioHeroPreview';
import { StudioBackdrop } from '@/components/landing/primitives/StudioBackdrop';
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

const HERO_SPECS = ['사람별 캠·화면·음성 원본', '실시간 전사·AI 비서', 'MCP·CLI·API', '게스트 설치·가입 없음'] as const;

export function LandingScreen(): ReactNode {
  const me = useMe();
  const user = me?.user ?? null;
  const devLoginEnabled = me?.devLoginEnabled === true;

  return (
    <>
      <ContactFab />
        {/* Hero 섹션 — 1440×900 첫 화면 안에 카피·CTA·실사 녹화실 스테이지가 완결되도록 압축 */}
        <section className="relative overflow-hidden">
          <StudioBackdrop />

          <div className="relative mx-auto w-full max-w-[1080px] px-5 pt-10 pb-14 sm:px-6 sm:pt-12 sm:pb-16">
            <div className="mx-auto flex max-w-[740px] flex-col items-center text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.11] bg-[#131318]/90 px-3.5 py-1 text-xs font-medium text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-rec-pulse" aria-hidden="true" />
                <span>오픈베타 무료 · Chrome 데스크톱 지원</span>
              </div>

              <h1 className="mt-4 text-[30px] leading-[1.16] font-semibold tracking-tight text-zinc-50 break-keep sm:text-[48px] sm:leading-[1.12]">
                AI Native
                <br />
                온라인 미팅 도구
              </h1>

              <p className="mt-3.5 max-w-[600px] text-[15px] leading-relaxed text-zinc-400 break-keep sm:text-[17px]">
                사람마다 캠·공유 화면·목소리를 원본 그대로 따로 남기고, 회의 중엔 실시간 전사와 AI 비서가 돕습니다. 모든 기록은 MCP·CLI·API로 바로 꺼내 씁니다.
              </p>

              {/* 주요 CTA */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {user ? (
                  <Link
                    href="/dashboard"
                    data-testid="dashboard-cta"
                    className="studio-shimmer-btn relative inline-flex h-11 items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.28)] transition-[background-color,transform] hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <span>대시보드로 이동</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <a
                    href="/api/auth/google"
                    data-testid="google-login-cta"
                    className="studio-shimmer-btn relative inline-flex h-11 items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.28)] transition-[background-color,transform] hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <GoogleMark />
                    <span>Google로 바로 시작하기</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}

                <a
                  href="#compare"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.11] bg-[#131318] px-4 text-sm font-medium text-zinc-300 transition-colors hover:border-white/[0.2] hover:bg-[#191920] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  화질·음질 차이 직접 보기
                </a>
              </div>

              {/* 컴팩트 스펙 한줄 요약 */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 font-mono text-[11px] text-zinc-400">
                {HERO_SPECS.map((spec, idx) => (
                  <span key={spec} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <span className="text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span>{spec}</span>
                  </span>
                ))}
              </div>

              {user && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
                  <span className="font-mono text-zinc-300">{user.email}</span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[user.status].tone}`}
                  >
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
            </div>

            {/* Hero 인터랙티브 스튜디오 스테이지 (16:9 실사 녹화실 ↔ 0.000s 결과 폴더) */}
            <StudioHeroPreview />
          </div>
        </section>

        {/* 증거: 360p↔1080p 드래그 슬라이더 + 울림↔48kHz 직접 듣기 */}
        <BeforeAfterSection />

        {/* 기능 3개 요약 → /features */}
        <FeatureSummarySection />

        {/* API·MCP·CLI·웹훅 요약 → /docs */}
        <DeveloperBandSection />

        {/* 오픈베타 스펙 + 파이널 CTA → /pricing */}
        <BetaGuideSection />
    </>
  );
}
