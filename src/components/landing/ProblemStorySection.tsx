'use client';
// Hero 직후 문제 공감 섹션 — 비주얼 우선 + 초간결 카피 (왜 Zoom 녹화 대신 전용 룸이 필요한가).
import { ArrowRight, Captions, Scissors, Volume2, VideoOff } from 'lucide-react';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

export function ProblemStorySection() {
  return (
    <section
      id="why-room"
      className="scroll-mt-14 border-t border-white/[0.06] bg-[#0B0B0E]/85"
    >
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        <MotionReveal>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs tracking-[0.14em] text-amber-400/90">WHY PODROOM</p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
                1시간 녹화하고,
                <br />
                편집에서 5시간 앓아본 적 있나요?
              </h2>
            </div>
            <p className="max-w-[300px] text-sm text-zinc-400 break-keep">
              Zoom·화상회의 녹화가 편집을 지옥으로 만드는 3가지 이유.
            </p>
          </div>
        </MotionReveal>

        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* 01. 스피커 유입 울림 */}
          <MotionReveal delay={0.04} className="h-full">
            <StudioCard
              className="h-full"
              innerClassName="flex h-full flex-col justify-between bg-[#111116] p-5"
              glowVariant="amber"
              spread={34}
            >
              {/* 비주얼 먼저 */}
              <div className="rounded-xl border border-amber-500/20 bg-[#0A0A0D] p-4 font-mono text-[10.5px]">
                <div className="mb-3 flex items-center justify-between text-amber-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>소리 겹침 · 하울링</span>
                  </span>
                  <span className="text-zinc-500">01</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-zinc-200">
                  <span className="rounded border border-white/[0.1] bg-[#141419] px-2 py-1">상대 목소리</span>
                  <ArrowRight className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                  <span className="rounded border border-white/[0.1] bg-[#141419] px-2 py-1">스피커</span>
                  <ArrowRight className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-amber-300">
                    내 마이크 유입
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-base font-semibold tracking-tight text-zinc-50 break-keep">
                  맞장구·하울링이 내 목소리에 섞입니다
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                  상대방 목소리가 내 마이크로 되울려 들어가면 보정으로도 못 지우고, 결국 그 구간을 못 씁니다.
                </p>
              </div>
            </StudioCard>
          </MotionReveal>

          {/* 02. 합쳐진 영상·음성 — 컷·자막 편집 번거로움 */}
          <MotionReveal delay={0.09} className="h-full">
            <StudioCard
              className="h-full"
              innerClassName="flex h-full flex-col justify-between bg-[#111116] p-5"
              glowVariant="amber"
              spread={34}
            >
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0A0D] p-4 font-mono text-[10.5px]">
                <div className="mb-3 flex items-center justify-between text-zinc-400">
                  <span>zoom_recording.mp4</span>
                  <span className="text-amber-300">화자 뭉침</span>
                </div>
                <div className="flex h-7 items-center gap-1 rounded-lg border border-white/[0.07] bg-[#15151B] px-2">
                  <span className="h-3.5 w-[28%] rounded-sm bg-zinc-600/80" />
                  <span className="h-3.5 w-[20%] rounded-sm bg-amber-500/45" />
                  <span className="h-3.5 w-[24%] rounded-sm bg-zinc-600/80" />
                  <span className="h-3.5 w-[20%] rounded-sm bg-amber-500/45" />
                </div>
                <div className="mt-2.5 flex items-center gap-3 text-[10px] text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <Scissors className="h-3 w-3" aria-hidden="true" />
                    볼륨 조절 불가
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Captions className="h-3 w-3" aria-hidden="true" />
                    수동 자막 구분
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-base font-semibold tracking-tight text-zinc-50 break-keep">
                  게스트 볼륨만 키우고 싶은데, 트랙이 하나입니다
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                  두 사람 소리가 하나로 합쳐져 한쪽 기침 소리만 뺄 수도 없고, 누가 말했는지 들으며 자막을 일일이 나눠야 합니다.
                </p>
              </div>
            </StudioCard>
          </MotionReveal>

          {/* 03. 저화질 압축 화면 */}
          <MotionReveal delay={0.14} className="h-full">
            <StudioCard
              className="h-full"
              innerClassName="flex h-full flex-col justify-between bg-[#111116] p-5"
              glowVariant="amber"
              spread={34}
            >
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0A0D] p-4 font-mono text-[10.5px]">
                <div className="mb-3 flex items-center justify-between text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>통화 화면 녹화</span>
                  </span>
                  <span className="text-zinc-500">360p~720p 압축</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="rounded-lg border border-white/[0.06] bg-[#141419] px-2.5 py-2 text-zinc-400">
                    단독 컷 확대 시 화질 깨짐
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-[#141419] px-2.5 py-2 text-zinc-400">
                    끊김 그대로 박제
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-base font-semibold tracking-tight text-zinc-50 break-keep">
                  와이파이가 불안정했던 하이라이트, 그대로 박제됩니다
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                  통화 화면을 녹화하면 얼굴이 모자이크처럼 뭉개지고, 쇼츠·단독 컷으로 확대해도 화질이 깨져 쓸 수 없습니다.
                </p>
              </div>
            </StudioCard>
          </MotionReveal>
        </div>
      </div>
    </section>
  );
}
