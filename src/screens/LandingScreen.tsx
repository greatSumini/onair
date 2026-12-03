'use client';
// OnAir 오픈베타 랜딩페이지 — 압축된 첫 화면 Hero + 실사 녹화실 스테이지 · 라이트 페이퍼 화질/소리 체험 · 비대칭 Bento · 올인원 대비 경량 포지셔닝 · 3단계 파이프라인 · 완료 웹훅 자동화 · 오픈베타 안내.
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api } from '@/client/api';
import { ContactFab } from '@/components/landing/ContactFab';
import { BetaGuideSection } from '@/components/landing/BetaGuideSection';
import { BeforeAfterSection } from '@/components/landing/BeforeAfterSection';
import { DevLoginPanel } from '@/components/landing/DevLoginPanel';
import { FeatureBentoSection } from '@/components/landing/FeatureBentoSection';
import { GoogleMark } from '@/components/landing/GoogleMark';
import { LandingHeader } from '@/components/landing/LandingHeader';
import { PositioningSection } from '@/components/landing/PositioningSection';
import { ProblemStorySection } from '@/components/landing/ProblemStorySection';
import { StudioHeroPreview } from '@/components/landing/StudioHeroPreview';
import { WebhookAutomationSection } from '@/components/landing/WebhookAutomationSection';
import { WorkflowSection } from '@/components/landing/WorkflowSection';
import { StudioBackdrop } from '@/components/landing/primitives/StudioBackdrop';
import { StudioMark } from '@/components/ui/StudioMark';
import type { MeResponse, UserStatus } from '@/shared/types';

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

const HERO_SPECS = ['화자별 WAV 오디오', '각자 1080p 원본 영상', '4초마다 실시간 백업', '박수 없이 자동 싱크'] as const;

export function LandingScreen(): ReactNode {
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.me().then(
      (res) => {
        if (!cancelled) setMe(res);
      },
      () => {
        // 비로그인 또는 일시 오류 시 기본 랜딩(미인증) 상태를 유지한다.
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const user = me?.user ?? null;
  const devLoginEnabled = me?.devLoginEnabled === true;

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F6]">
      <LandingHeader user={user} />
      <ContactFab />

      <main className="flex-1">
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
                HD·고음질 그대로 저장되는
                <br />
                온라인 팟캐스트 회의실
              </h1>

              <p className="mt-3.5 max-w-[540px] text-[15px] leading-relaxed text-zinc-400 break-keep sm:text-[17px]">
                게스트는 설치·가입 없이 링크 하나로 입장. 와이파이가 불안정해도 각자 원본 소스를 따로 녹화해, 편집 타임라인에 바로 올릴 폴더로 드립니다.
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

        {/* 문제 공감: 왜 Zoom 녹화 대신 전용 온라인 팟캐스트 룸이 필요한가 */}
        <ProblemStorySection />

        {/* 라이트 페이퍼 명암 반전 증명 섹션: 360p↔1080p 드래그 슬라이더 + Web Audio 울림↔48kHz 직접 듣기 */}
        <BeforeAfterSection />

        {/* 핵심 가치 비대칭 Bento Grid */}
        <FeatureBentoSection />

        {/* 경량 원본 특화 vs 무거운 올인원 웹 스튜디오 포지셔닝 비교 */}
        <PositioningSection />

        {/* 3단계 연결 스튜디오 파이프라인 */}
        <WorkflowSection />

        {/* 완료 웹훅 기반 AI 에이전트 · 자동화 서비스 분기 파이프라인 */}
        <WebhookAutomationSection />

        {/* 오픈베타 스펙 스트립 + 파이널 전환 CTA */}
        <BetaGuideSection user={user} />
      </main>

      {/* 푸터 */}
      <footer className="border-t border-white/[0.07] bg-[#09090B]">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col items-start justify-between gap-4 px-5 py-8 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5">
            <StudioMark />
            <span className="font-medium text-zinc-300">OnAir</span>
            <span className="text-zinc-700" aria-hidden="true">
              ·
            </span>
            <span>HD·고음질 온라인 팟캐스트 회의실</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy" className="text-zinc-400 transition-colors hover:text-zinc-100">
              개인정보처리방침
            </Link>
            <Link href="/terms" className="text-zinc-400 transition-colors hover:text-zinc-100">
              이용약관
            </Link>
            <a
              href="mailto:support@onair.so"
              className="font-mono text-zinc-400 transition-colors hover:text-zinc-100"
            >
              support@onair.so
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
