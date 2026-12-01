'use client';
// 3단계 진행 흐름 — 광선 빔 파이프라인 + 초간결 1줄 스텝 카드.
import { FolderDown, Link2, Radio } from 'lucide-react';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

const STEPS = [
  {
    step: '01',
    icon: Link2,
    title: '회차 만들기',
    description: '진행자 링크와 게스트 초대 링크가 즉시 발급됩니다.',
  },
  {
    step: '02',
    icon: Radio,
    title: '링크 입장 & 분리 녹화',
    description: '게스트는 설치 없이 입장하고, 4초 조각이 자동 업로드됩니다.',
  },
  {
    step: '03',
    icon: FolderDown,
    title: '0초 싱크 폴더 저장',
    description: '타임라인용 WAV·MP4 폴더로 바로 받거나, 완료 웹훅으로 자동 전달합니다.',
  },
] as const;

export function WorkflowSection() {
  return (
    <section id="how-it-works" className="scroll-mt-14 border-t border-white/[0.06] bg-[#09090B]">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        <MotionReveal>
          <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">HOW IT WORKS</p>
          <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
            녹화부터 폴더 저장까지, 3단계.
          </h2>
        </MotionReveal>

        <div className="relative mt-10">
          <div
            className="pointer-events-none absolute top-11 right-[16%] left-[16%] hidden h-px overflow-hidden bg-white/[0.09] md:block"
            aria-hidden="true"
          >
            <div className="animate-studio-beam-x h-full w-36 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
          </div>

          <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <li key={item.step}>
                  <MotionReveal delay={idx * 0.06} className="h-full">
                    <StudioCard
                      className="h-full"
                      innerClassName="flex h-full flex-col p-6 bg-[#111115]"
                      glowVariant="studio"
                      spread={36}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-100">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-xs font-semibold tracking-widest text-zinc-500">
                          {item.step}
                        </span>
                      </div>

                      <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-50 break-keep">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-zinc-400 break-keep">{item.description}</p>
                    </StudioCard>
                  </MotionReveal>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
