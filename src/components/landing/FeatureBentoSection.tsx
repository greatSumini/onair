'use client';
// 핵심 가치 4축 — 12-column 비대칭 Bento Grid (1줄 카피 + 스튜디오 마이크로 UI 중심).
import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CloudUpload,
  FolderDown,
  Link2,
  Mic,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

const METER_SEGMENTS = 14;

function LevelMeter({ label, level, db }: { label: string; level: number; db: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0B0B0E] px-3 py-2">
      <span className="w-12 shrink-0 font-mono text-[11px] text-zinc-300">{label}</span>
      <div className="flex flex-1 items-center gap-1" aria-hidden="true">
        {Array.from({ length: METER_SEGMENTS }, (_, i) => {
          const lit = i < level;
          const color = !lit
            ? 'bg-white/[0.07]'
            : i >= 12
              ? 'bg-amber-400'
              : i >= 9
                ? 'bg-emerald-400'
                : 'bg-zinc-200';
          return <span key={i} className={cn('h-2.5 flex-1 rounded-[2px]', color)} />;
        })}
      </div>
      <span className="w-14 shrink-0 text-right font-mono text-[10px] text-zinc-500">{db}</span>
    </div>
  );
}

const CHUNKS = [
  { id: '#12', status: 'done' },
  { id: '#13', status: 'done' },
  { id: '#14', status: 'done' },
  { id: '#15', status: 'retry' },
  { id: '#16', status: 'done' },
  { id: '#17', status: 'live' },
] as const;

const SYNC_TRACKS = [
  { label: '진행자 mic.wav', rawShift: 0, width: '78%' },
  { label: '게스트 mic.wav', rawShift: 26, width: '74%' },
  { label: '게스트 cam.mp4', rawShift: 44, width: '72%' },
] as const;

export function FeatureBentoSection() {
  const [synced, setSynced] = useState(true);

  return (
    <section id="features" className="scroll-mt-14 mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
      <MotionReveal>
        <div>
          <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">WHAT YOU GET</p>
          <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
            편집이 편해지는 원본 소스, 딱 네 가지만 챙겼습니다.
          </h2>
        </div>
      </MotionReveal>

      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* Card 1 (7-col) */}
        <MotionReveal delay={0.03} className="md:col-span-7">
          <StudioCard className="h-full" innerClassName="flex h-full flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-100">
                  <Mic className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2.5 py-1 font-mono text-[11px] text-zinc-400">
                  화자별 WAV · 1080p MP4
                </span>
              </div>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50 break-keep">
                말 겹쳐도, 기침해도 트랙별로 깔끔하게
              </h3>
              <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                통화 화면 대신 각자 마이크·카메라 원본 소스를 따로 남깁니다. 한쪽 볼륨 조절, 잡음 컷, 화자별 자막이 쉬워집니다.
              </p>
            </div>

            <div className="mt-6 space-y-2">
              <LevelMeter label="진행자" level={11} db="-14 dB" />
              <LevelMeter label="게스트" level={8} db="-19 dB" />
            </div>
          </StudioCard>
        </MotionReveal>

        {/* Card 2 (5-col) */}
        <MotionReveal delay={0.08} className="md:col-span-5">
          <StudioCard className="h-full" innerClassName="flex h-full flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-100">
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2.5 py-1 font-mono text-[11px] text-zinc-400">
                  설치·가입 없음
                </span>
              </div>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50 break-keep">
                게스트에게 설치도, 따로 녹음도 부탁하지 마세요
              </h3>
              <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                카톡이나 메일로 링크 하나만 보내면 Chrome에서 바로 입장합니다. 바쁜 게스트에게 번거로운 세팅을 안내할 필요가 없습니다.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#141418] px-3 py-2 font-mono text-[11px]">
                <span className="truncate text-zinc-300">podroom.now/ep03?t=k9x•••</span>
                <span className="shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] text-zinc-200">
                  초대
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between font-mono text-[10px] text-zinc-500">
                <span>설치 없음 · 회원가입 없음</span>
                <span className="text-emerald-300">링크로 바로 입장</span>
              </div>
            </div>
          </StudioCard>
        </MotionReveal>

        {/* Card 3 (5-col) */}
        <MotionReveal delay={0.12} className="md:col-span-5">
          <StudioCard className="h-full" innerClassName="flex h-full flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-100">
                  <CloudUpload className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2.5 py-1 font-mono text-[11px] text-zinc-400">
                  4초마다 실시간 백업
                </span>
              </div>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50 break-keep">
                인터넷이 끊기거나 창이 닫혀도 안 날아갑니다
              </h3>
              <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                녹화하는 동안 4초마다 실시간으로 올라갑니다. 중간에 끊기거나 실수로 창이 닫혀도 브라우저에 백업돼, 같은 링크로 다시 열면 이어 올립니다.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] lg:grid-cols-6">
                {CHUNKS.map((chunk) => (
                  <div
                    key={chunk.id}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-lg border py-2',
                      chunk.status === 'done' && 'border-white/[0.08] bg-[#141418] text-zinc-300',
                      chunk.status === 'retry' && 'border-amber-500/35 bg-amber-500/10 text-amber-300',
                      chunk.status === 'live' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
                    )}
                  >
                    <span>{chunk.id}</span>
                    {chunk.status === 'done' && <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />}
                    {chunk.status === 'retry' && <RefreshCw className="h-3 w-3" aria-hidden="true" />}
                    {chunk.status === 'live' && <CloudUpload className="h-3 w-3" aria-hidden="true" />}
                  </div>
                ))}
              </div>
            </div>
          </StudioCard>
        </MotionReveal>

        {/* Card 4 (7-col) */}
        <MotionReveal delay={0.16} className="md:col-span-7">
          <StudioCard className="h-full" innerClassName="flex h-full flex-col justify-between p-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-100">
                  <FolderDown className="h-4 w-4" aria-hidden="true" />
                </span>
                <button
                  type="button"
                  data-testid="bento-sync-toggle"
                  onClick={() => setSynced((v) => !v)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                    synced
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
                      : 'border-white/[0.14] bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]',
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{synced ? '자동 싱크 적용됨' : '싱크 맞춰보기'}</span>
                </button>
              </div>

              <h3 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50 break-keep">
                ‘하나, 둘, 셋 짝!’ 박수 싱크는 이제 끝
              </h3>
              <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                긴 녹화에도 입모양과 목소리가 밀리지 않게 시작점을 맞춰 드립니다. 편집 타임라인에 그대로 끌어다 놓기만 하세요.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
              <div className="relative space-y-2 pl-2">
                <div
                  className={cn(
                    'pointer-events-none absolute top-0 bottom-0 left-0 w-[2px] rounded-full transition-colors duration-300',
                    synced ? 'bg-emerald-400' : 'bg-white/20',
                  )}
                  aria-hidden="true"
                />
                {SYNC_TRACKS.map((track) => (
                  <div key={track.label} className="flex items-center gap-2">
                    <motion.div
                      animate={{ x: synced ? 0 : track.rawShift }}
                      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                      style={{ width: track.width }}
                      className={cn(
                        'flex h-7 items-center justify-between rounded-md border px-2.5 font-mono text-[10.5px] transition-colors',
                        synced
                          ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-zinc-100'
                          : 'border-white/[0.1] bg-[#15151A] text-zinc-300',
                      )}
                    >
                      <span className="truncate">{track.label}</span>
                      <span className={synced ? 'text-emerald-300' : 'text-zinc-500'}>
                        {synced ? '싱크 완료' : `+${track.rawShift * 10}ms 밀림`}
                      </span>
                    </motion.div>
                  </div>
                ))}
              </div>
            </div>
          </StudioCard>
        </MotionReveal>
      </div>
    </section>
  );
}
