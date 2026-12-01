'use client';
// 고대비 라이트 스튜디오 페이퍼(#F4F4F6) 증명 밴드 — 최소 텍스트, 시각·청각 직접 체험 중심.
import { AudioComparePlayer } from './AudioComparePlayer';
import { VideoQualityCompare } from './VideoQualityCompare';
import { MotionReveal } from './primitives/MotionReveal';

export function BeforeAfterSection() {
  return (
    <section id="compare" className="scroll-mt-14 border-y border-black/[0.08] bg-[#F4F4F6] text-[#09090B]">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        <MotionReveal>
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs font-medium tracking-[0.14em] text-zinc-500">SEE &amp; HEAR</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#09090B] break-keep sm:text-[36px] sm:leading-[1.16]">
                와이파이가 불안정해도, 원본 소스는 다릅니다.
              </h2>
            </div>
            <p className="text-sm text-zinc-600 break-keep">
              슬라이더를 밀고 오디오 버튼을 번갈아 눌러 차이를 확인하세요.
            </p>
          </div>
        </MotionReveal>

        <div className="mt-9 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <MotionReveal delay={0.04} className="lg:col-span-7">
            <VideoQualityCompare />
          </MotionReveal>
          <MotionReveal delay={0.1} className="lg:col-span-5">
            <AudioComparePlayer />
          </MotionReveal>
        </div>
      </div>
    </section>
  );
}
