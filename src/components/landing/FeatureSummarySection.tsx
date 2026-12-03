'use client';
// 메인 랜딩의 기능 요약 — 핵심 세 가지를 한 문장씩만 보여 주고 /features의 해당 섹션으로 보낸다.
import Link from 'next/link';
import { ArrowRight, FolderTree, Link2, Mic } from 'lucide-react';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

const ITEMS = [
  {
    icon: Mic,
    title: '각자 따로 녹음해 울림이 없습니다',
    body: '내 브라우저가 내 마이크만 48kHz로 녹음합니다. 상대 목소리가 스피커에서 내 마이크로 다시 들어가지 않습니다.',
    href: '/features#compare',
  },
  {
    icon: Link2,
    title: '게스트는 링크 하나로 입장합니다',
    body: '설치·가입 없이 초대 링크를 열면 끝. 각자 1080p 원본이 4초마다 서버로 올라가 와이파이가 끊겨도 남습니다.',
    href: '/features#how-it-works',
  },
  {
    icon: FolderTree,
    title: '싱크가 맞춰진 사람별 폴더',
    body: '사람마다 mic.wav · cam.mp4가 같은 시간축으로 정리돼 편집 타임라인에 그대로 올리면 됩니다.',
    href: '/features#features',
  },
] as const;

export function FeatureSummarySection() {
  return (
    <section className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
      <MotionReveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">FEATURES</p>
            <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
              편집이 편해지는 원본, 세 가지로 끝냅니다.
            </h2>
          </div>
          <Link
            href="/features"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-[#131318] px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-zinc-100"
          >
            기능 전체 보기
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </MotionReveal>

      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
        {ITEMS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <MotionReveal key={item.href} delay={0.03 * (idx + 1)} className="h-full">
              <Link href={item.href} className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
                <StudioCard className="h-full" innerClassName="flex h-full flex-col p-6">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-100">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50 break-keep">{item.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-400 break-keep">{item.body}</p>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-zinc-300 transition-colors group-hover:text-zinc-50">
                    자세히 보기
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </StudioCard>
              </Link>
            </MotionReveal>
          );
        })}
      </div>
    </section>
  );
}
