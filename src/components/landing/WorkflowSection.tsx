'use client';
// 3단계 진행 흐름 — 광선 빔 파이프라인 + 초간결 1줄 스텝 카드.
import { FolderDown, Link2, Radio } from 'lucide-react';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

const STEPS = [
  {
    step: '01',
    icon: Link2,
    title: '방 만들고 링크만 공유',
    description: '회차를 만들면 게스트 초대 링크가 바로 생성됩니다. 카톡이나 메일로 링크 하나만 보내세요.',
  },
  {
    step: '02',
    icon: Radio,
    title: '설치 없이 입장해 편하게 대화',
    description: '게스트는 링크만 누르면 입장 완료. 대화하는 동안 각자 1080p·고음질 원본 소스가 4초마다 백업됩니다.',
  },
  {
    step: '03',
    icon: FolderDown,
    title: '사람별 폴더로 받아 바로 편집',
    description: '수 GB ZIP을 풀 필요 없이 싱크가 맞춰진 폴더로 바로 저장하거나, 완료 웹훅으로 자동 전달합니다.',
  },
] as const;

export function WorkflowSection() {
  return (
    <section id="how-it-works" className="scroll-mt-14 border-t border-white/[0.06] bg-[#09090B]">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        <MotionReveal>
          <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">HOW IT WORKS</p>
          <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
            링크 보내고, 대화하고, 폴더로 받으면 끝.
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
