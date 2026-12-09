'use client';
// 오픈베타 핵심 스펙 4열 바 + 간결한 파이널 전환 CTA 배너.
import Link from 'next/link';
import { ArrowRight, Clock, Mail, Monitor, Users } from 'lucide-react';
import { useMe } from '@/client/me-context';
import { GoogleMark } from './GoogleMark';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

const BETA_SPECS = [
  { icon: Monitor, label: '지원 환경', value: 'PC 브라우저(Chrome·Edge·웨일·Safari·Firefox)' },
  { icon: Users, label: '최대 인원', value: '회차당 최대 4명' },
  { icon: Clock, label: '파일 보관', value: '원본 7일 · 결과 폴더 14일' },
  { icon: Mail, label: '문의', value: 'support@onair.so', href: 'mailto:support@onair.so' },
] as const;

export function BetaGuideSection() {
  const user = useMe()?.user ?? null;
  return (
    <section id="beta-info" className="scroll-mt-14 border-t border-white/[0.06]">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        {/* 컴팩트 4열 스펙 바 */}
        <MotionReveal>
          <div className="grid grid-cols-1 divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101014] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            {BETA_SPECS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={
                    idx === 2 || idx === 3
                      ? 'px-5 py-4 sm:border-t sm:border-white/[0.07] lg:border-t-0'
                      : 'px-5 py-4'
                  }
                >
                  <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-500">
                    <Icon className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                    <span>{item.label}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-zinc-100">
                    {'href' in item && item.href ? (
                      <a
                        href={item.href}
                        className="font-mono underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/60"
                      >
                        {item.value}
                      </a>
                    ) : (
                      item.value
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </MotionReveal>

        {/* 미니멀 파이널 CTA */}
        <MotionReveal delay={0.08}>
          <StudioCard
            className="mt-6"
            innerClassName="relative overflow-hidden bg-[#121217] px-6 py-10 sm:px-10 sm:py-12"
            glowVariant="studio"
            spread={48}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.22]"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
                maskImage: 'radial-gradient(ellipse 70% 80% at 85% 50%, #000 10%, transparent 100%)',
                WebkitMaskImage: 'radial-gradient(ellipse 70% 80% at 85% 50%, #000 10%, transparent 100%)',
              }}
              aria-hidden="true"
            />

            <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div>
                <span className="inline-flex items-center rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  오픈베타 무료
                </span>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-3xl">
                  다음 녹화는 Zoom 대신, OnAir 링크 하나만 보내보세요.
                </h2>
                <p className="mt-2 text-sm text-zinc-400 break-keep">
                  Google 로그인 한 번이면 바로 회차를 만들 수 있고, 게스트는 로그인 없이 링크로 바로 입장합니다.
                </p>
                <Link
                  href="/pricing"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-zinc-300 underline decoration-white/25 underline-offset-4 transition-colors hover:text-zinc-50 hover:decoration-white/60"
                >
                  오픈베타 한도 자세히 보기
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>

              {user ? (
                <Link
                  href="/dashboard"
                  className="studio-shimmer-btn relative inline-flex h-12 shrink-0 items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-[#F4F4F6] px-6 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.25)] transition-[background-color,transform] hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  <span>대시보드로 이동</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <a
                  href="/api/auth/google"
                  className="studio-shimmer-btn relative inline-flex h-12 shrink-0 items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-[#F4F4F6] px-6 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.25)] transition-[background-color,transform] hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  <GoogleMark />
                  <span>Google로 바로 시작하기</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </StudioCard>
        </MotionReveal>
      </div>
    </section>
  );
}
