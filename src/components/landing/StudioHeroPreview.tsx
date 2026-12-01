'use client';
// Hero 인터랙티브 스튜디오 스테이지 — 실제 RoomScreen 구조(16:9 참가자 카메라 타일 · 발화 테두리 · 업로드 상태 · 하단 컨트롤 독) + 실시간 멀티트랙 파형 + [0.000s 결과 폴더] 2탭 전환.
import { useEffect, useState } from 'react';
import {
  AudioLines,
  Check,
  CloudCheck,
  FileJson,
  Folder,
  FolderOpen,
  Link2,
  Mic,
  Monitor,
  MonitorUp,
  Pause,
  Play,
  Radio,
  Video,
} from 'lucide-react';
import { Equalizer } from '@/components/ui/Equalizer';
import { cn } from '@/lib/cn';
import { StudioCard } from './primitives/StudioCard';
import { ScrollingWaveform } from './primitives/StudioWaveform';

type ConsoleTab = 'live' | 'folder';
type FolderSelection = 'manifest' | 'host' | 'guest';

const MANIFEST_SNIPPET = `{
  "episode": "ep03-ai-커닝페이퍼",
  "syncReference": "00:00.000",
  "maxDriftMs": 14,
  "tracks": [
    { "speaker": "진행자", "audio": "mic.wav (48kHz)", "video": "cam.mp4 (1080p)", "offsetMs": 0 },
    { "speaker": "게스트", "audio": "mic.wav (48kHz)", "video": "cam.mp4 (1080p)", "offsetMs": 12 },
    { "speaker": "게스트", "screen": "screen-01.mp4", "startSec": 4.2, "durationSec": 612.4 }
  ]
}`;

function formatTimecode(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function StudioHeroPreview() {
  const [tab, setTab] = useState<ConsoleTab>('live');
  const [paused, setPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(872); // 00:14:32
  const [activeSpeaker, setActiveSpeaker] = useState<'host' | 'guest'>('host');
  const [selectedFolder, setSelectedFolder] = useState<FolderSelection>('manifest');

  useEffect(() => {
    if (paused || tab !== 'live') return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next % 4 === 0) {
          setActiveSpeaker((s) => (s === 'host' ? 'guest' : 'host'));
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [paused, tab]);

  const currentChunk = Math.floor(elapsedSec / 4);

  return (
    <StudioCard
      className="mt-8 sm:mt-10"
      innerClassName="bg-[#0F0F13]"
      glowVariant="studio"
      spread={48}
      proximity={96}
    >
      {/* 콘솔 상단 크롬 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#141419]/90 px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-red-500/25 bg-red-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-300">
            <span
              className={cn('h-1.5 w-1.5 rounded-full bg-red-500', !paused && 'animate-rec-pulse')}
              aria-hidden="true"
            />
            <span>REC</span>
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums text-zinc-100">
            {formatTimecode(elapsedSec)}
          </span>
          <span className="hidden text-zinc-700 sm:inline" aria-hidden="true">
            /
          </span>
          <span className="hidden font-mono text-xs text-zinc-400 sm:inline">ep03-studio-session</span>
        </div>

        <div className="flex items-center gap-2">
          {/* 탭 스위처 */}
          <div
            role="tablist"
            aria-label="스튜디오 미리보기 모드"
            className="inline-flex rounded-xl border border-white/[0.08] bg-[#09090C] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'live'}
              data-testid="hero-tab-live"
              onClick={() => setTab('live')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                tab === 'live'
                  ? 'bg-white/[0.1] text-zinc-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>라이브 녹화실</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'folder'}
              data-testid="hero-tab-folder"
              onClick={() => setTab('folder')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                tab === 'folder'
                  ? 'bg-white/[0.1] text-zinc-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <Folder className="h-3.5 w-3.5" aria-hidden="true" />
              <span>0.000s 결과 폴더</span>
            </button>
          </div>

          {tab === 'live' && (
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? '미리보기 재생' : '미리보기 일시정지'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.09] bg-[#0B0B0F] text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              {paused ? (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {tab === 'live' ? (
        <div className="p-3.5 sm:p-4">
          {/* 실제 RoomScreen 구조: 2인 16:9 스튜디오 비디오 스테이지 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* 타일 1: 진행자 */}
            <div
              className={cn(
                'relative aspect-video overflow-hidden rounded-xl border bg-[#09090B] transition-colors duration-300',
                activeSpeaker === 'host'
                  ? 'border-emerald-400/55 ring-1 ring-emerald-400/25'
                  : 'border-white/[0.09]',
              )}
            >
              <img
                src="/landing/studio-host.jpg"
                alt="진행자 1080p 로컬 카메라 녹화 화면"
                className="h-full w-full object-cover object-center"
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
                aria-hidden="true"
              />
              {/* 우상단 업로드 상태 배지 */}
              <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/70 px-2 py-1 font-mono text-[10px] text-zinc-200 backdrop-blur-md">
                <CloudCheck className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                <span>OPFS #{currentChunk} · 1080p</span>
              </div>
              {/* 좌하단 화자 이름 + 라이브 이퀄라이저 */}
              <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-2 rounded-lg border border-white/12 bg-black/70 px-2.5 py-1 backdrop-blur-md">
                {activeSpeaker === 'host' && !paused ? (
                  <Equalizer />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
                )}
                <span className="text-xs font-medium text-zinc-100">진행자</span>
                <span className="rounded bg-white/12 px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-300">HOST</span>
              </div>
            </div>

            {/* 타일 2: 게스트 */}
            <div
              className={cn(
                'relative aspect-video overflow-hidden rounded-xl border bg-[#09090B] transition-colors duration-300',
                activeSpeaker === 'guest'
                  ? 'border-emerald-400/55 ring-1 ring-emerald-400/25'
                  : 'border-white/[0.09]',
              )}
            >
              <img
                src="/landing/studio-guest.jpg"
                alt="게스트 1080p 로컬 카메라 녹화 화면"
                className="h-full w-full object-cover object-[50%_20%]"
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/70 px-2 py-1 font-mono text-[10px] text-zinc-200 backdrop-blur-md">
                <CloudCheck className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                <span>OPFS #{currentChunk} · +12ms</span>
              </div>
              <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-2 rounded-lg border border-white/12 bg-black/70 px-2.5 py-1 backdrop-blur-md">
                {activeSpeaker === 'guest' && !paused ? (
                  <Equalizer />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
                )}
                <span className="text-xs font-medium text-zinc-100">게스트</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-300">
                  LINK ONLY
                </span>
              </div>
            </div>
          </div>

          {/* 하단 분리 멀티트랙 파형 스트립 + 스튜디오 컨트롤 바 */}
          <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-white/[0.07] bg-[#0A0A0D] p-3 lg:grid-cols-[1fr_1fr_auto] lg:items-center lg:gap-3">
            <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-[#121217] px-2.5 py-1.5">
              <div className="w-20 shrink-0">
                <div className="font-mono text-[10.5px] font-medium text-zinc-200">진행자</div>
                <div className="font-mono text-[9.5px] text-zinc-500">mic.wav 48k</div>
              </div>
              <ScrollingWaveform
                seed={11}
                speechDensity={0.72}
                speed={32}
                paused={paused}
                height={28}
                barWidth={2.5}
                barGap={2}
                barColor="#F4F4F6"
                fadeWidth={14}
                className="flex-1"
              />
            </div>

            <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-[#121217] px-2.5 py-1.5">
              <div className="w-20 shrink-0">
                <div className="font-mono text-[10.5px] font-medium text-zinc-200">게스트</div>
                <div className="font-mono text-[9.5px] text-zinc-500">mic.wav 48k</div>
              </div>
              <ScrollingWaveform
                seed={37}
                speechDensity={0.58}
                speed={32}
                paused={paused}
                height={28}
                barWidth={2.5}
                barGap={2}
                barColor="#A7F3D0"
                fadeWidth={14}
                className="flex-1"
              />
            </div>

            {/* 실제 RoomScreen 하단 컨트롤 독 요약 */}
            <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#14141A] p-1 text-zinc-300">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.07]" title="마이크 48kHz">
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.07]" title="카메라 1080p">
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400" title="창·탭 화면 공유">
                  <MonitorUp className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.05] px-2 font-mono text-[10px] text-zinc-300">
                  <Link2 className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                  <span>초대 링크</span>
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10.5px] text-emerald-300">
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>SYNC ≤ 40ms</span>
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* 탭 2: 0.000s 결과 폴더 인터랙티브 탐색기 */
        <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-[290px_1fr] md:divide-x md:divide-y-0">
          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-2 font-mono text-xs font-medium text-zinc-200">
              <FolderOpen className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              <span>ep03-ai-커닝페이퍼/</span>
            </div>
            <div className="mt-3 space-y-1.5">
              {(
                [
                  { id: 'manifest', label: 'manifest.json', meta: 'SYNC · META', icon: FileJson },
                  { id: 'host', label: '진행자/', meta: 'mic.wav · cam.mp4', icon: Folder },
                  { id: 'guest', label: '게스트/', meta: 'mic · cam · screen', icon: Folder },
                ] as const
              ).map((entry) => {
                const Icon = entry.icon;
                const active = selectedFolder === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedFolder(entry.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                      active
                        ? 'border-white/[0.18] bg-white/[0.07] text-zinc-50'
                        : 'border-white/[0.05] bg-[#0B0B0E] text-zinc-400 hover:border-white/[0.12] hover:text-zinc-200',
                    )}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                      <span className="truncate">{entry.label}</span>
                    </span>
                    <span className="shrink-0 text-[10px] text-zinc-500">{entry.meta}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3.5 text-xs leading-relaxed text-zinc-500 break-keep">
              압축 해제 없이 폴더 그대로 로컬에 저장하고, 편집 타임라인의 0초 지점에 얹기만 하면 싱크가 맞습니다.
            </p>
          </div>

          <div className="bg-[#0B0B0E]/80 p-4 sm:p-5">
            {selectedFolder === 'manifest' ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5 font-mono text-[11px]">
                  <span className="text-zinc-200">ep03-ai-커닝페이퍼/manifest.json</span>
                  <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                    maxDriftMs: 14ms
                  </span>
                </div>
                <pre className="mt-3 overflow-x-auto font-mono text-[11.5px] leading-relaxed text-zinc-300">
                  <code>{MANIFEST_SNIPPET}</code>
                </pre>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5 font-mono text-[11px]">
                  <span className="text-zinc-200">
                    ep03-ai-커닝페이퍼/{selectedFolder === 'host' ? '진행자' : '게스트'}/
                  </span>
                  <span className="rounded border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-zinc-300">
                    START 00:00.000
                  </span>
                </div>
                <div className="mt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#121216] px-3.5 py-3">
                    <div className="flex items-center gap-2.5">
                      <AudioLines className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                      <div>
                        <div className="font-mono text-xs font-medium text-zinc-100">mic.wav</div>
                        <div className="font-mono text-[11px] text-zinc-500">48kHz PCM · 단독 화자 원본</div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-emerald-300">00:00.000 정렬</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#121216] px-3.5 py-3">
                    <div className="flex items-center gap-2.5">
                      <Video className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                      <div>
                        <div className="font-mono text-xs font-medium text-zinc-100">cam.mp4</div>
                        <div className="font-mono text-[11px] text-zinc-500">1080p 30fps · 무음 카메라 원본</div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-emerald-300">00:00.000 정렬</span>
                  </div>
                  {selectedFolder === 'guest' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#121216] px-3.5 py-3">
                      <div className="flex items-center gap-2.5">
                        <Monitor className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                        <div>
                          <div className="font-mono text-xs font-medium text-zinc-100">screen-01.mp4</div>
                          <div className="font-mono text-[11px] text-zinc-500">창·탭 전용 공유 구간 · 원본 해상도</div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-400">manifest 시작점 기록</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </StudioCard>
  );
}
