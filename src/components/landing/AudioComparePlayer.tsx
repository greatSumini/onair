'use client';
// Web Audio API 기반 샘플 단위 동기화 A/B 오디오 비교 플레이어.
// 재생 중 [기존 통화·울림] ↔ [PodRoom 48kHz 원본] 전환 시 25ms 클릭-프리 크로스페이드로 즉시 비교한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Pause, Play, Volume2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { StaticWaveform } from './primitives/StudioWaveform';

type AudioMode = 'isolated' | 'echo';

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function AudioComparePlayer() {
  const [mode, setMode] = useState<AudioMode>('isolated');
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(7.76);

  const ctxRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<{ isolated: AudioBuffer; echo: AudioBuffer } | null>(null);
  const sourcesRef = useRef<{ isolated: AudioBufferSourceNode; echo: AudioBufferSourceNode } | null>(null);
  const gainsRef = useRef<{ isolated: GainNode; echo: GainNode } | null>(null);
  const startedAtRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const modeRef = useRef<AudioMode>('isolated');
  modeRef.current = mode;

  const stopSources = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (sourcesRef.current) {
      try {
        sourcesRef.current.isolated.stop();
        sourcesRef.current.echo.stop();
      } catch {
        // 이미 정지된 노드는 무시한다.
      }
      sourcesRef.current.isolated.disconnect();
      sourcesRef.current.echo.disconnect();
      sourcesRef.current = null;
    }
  }, []);

  const ensureBuffers = useCallback(async () => {
    let ctx = ctxRef.current;
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
      ctxRef.current = ctx;
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (buffersRef.current) return { ctx, buffers: buffersRef.current };

    setLoading(true);
    setError(null);
    try {
      const [isoRes, echoRes] = await Promise.all([
        fetch('/landing/sample-isolated.mp3'),
        fetch('/landing/sample-echo.mp3'),
      ]);
      if (!isoRes.ok || !echoRes.ok) {
        throw new Error('샘플 오디오를 불러오지 못했습니다.');
      }
      const [isoArr, echoArr] = await Promise.all([isoRes.arrayBuffer(), echoRes.arrayBuffer()]);
      const [isolated, echo] = await Promise.all([ctx.decodeAudioData(isoArr), ctx.decodeAudioData(echoArr)]);
      buffersRef.current = { isolated, echo };
      setDuration(isolated.duration);
      return { ctx, buffers: buffersRef.current };
    } finally {
      setLoading(false);
    }
  }, []);

  const startPlayback = useCallback(
    async (fromOffset: number) => {
      try {
        const { ctx, buffers } = await ensureBuffers();
        stopSources();

        const gainIso = ctx.createGain();
        const gainEcho = ctx.createGain();
        gainIso.gain.setValueAtTime(modeRef.current === 'isolated' ? 1 : 0, ctx.currentTime);
        gainEcho.gain.setValueAtTime(modeRef.current === 'echo' ? 1 : 0, ctx.currentTime);
        gainIso.connect(ctx.destination);
        gainEcho.connect(ctx.destination);
        gainsRef.current = { isolated: gainIso, echo: gainEcho };

        const srcIso = ctx.createBufferSource();
        const srcEcho = ctx.createBufferSource();
        srcIso.buffer = buffers.isolated;
        srcEcho.buffer = buffers.echo;
        srcIso.loop = true;
        srcEcho.loop = true;
        srcIso.connect(gainIso);
        srcEcho.connect(gainEcho);

        const safeOffset = fromOffset % buffers.isolated.duration;
        const startWhen = ctx.currentTime + 0.015;
        srcIso.start(startWhen, safeOffset);
        srcEcho.start(startWhen, safeOffset);

        sourcesRef.current = { isolated: srcIso, echo: srcEcho };
        startedAtRef.current = startWhen - safeOffset;
        setPlaying(true);

        const total = buffers.isolated.duration;
        const tick = () => {
          if (!ctxRef.current || !sourcesRef.current) return;
          const elapsed = (ctxRef.current.currentTime - startedAtRef.current) % total;
          const clamped = elapsed < 0 ? 0 : elapsed;
          offsetRef.current = clamped;
          setProgress(clamped / total);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        setError(err instanceof Error ? err.message : '오디오 재생에 실패했습니다.');
        setPlaying(false);
      }
    },
    [ensureBuffers, stopSources],
  );

  const togglePlay = useCallback(() => {
    if (loading) return;
    if (playing) {
      stopSources();
      setPlaying(false);
    } else {
      void startPlayback(offsetRef.current);
    }
  }, [loading, playing, startPlayback, stopSources]);

  const switchMode = useCallback((next: AudioMode) => {
    setMode(next);
    const ctx = ctxRef.current;
    const gains = gainsRef.current;
    if (ctx && gains) {
      const now = ctx.currentTime;
      gains.isolated.gain.cancelScheduledValues(now);
      gains.echo.gain.cancelScheduledValues(now);
      gains.isolated.gain.setTargetAtTime(next === 'isolated' ? 1 : 0, now, 0.015);
      gains.echo.gain.setTargetAtTime(next === 'echo' ? 1 : 0, now, 0.015);
    }
  }, []);

  useEffect(() => {
    return () => {
      stopSources();
      if (ctxRef.current) {
        void ctxRef.current.close().catch(() => undefined);
        ctxRef.current = null;
      }
    };
  }, [stopSources]);

  const isIsolated = mode === 'isolated';

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-black/[0.08] bg-[#0B0B0E] p-5 text-[#F4F4F6] shadow-[0_20px_50px_rgba(9,9,11,0.14)] sm:p-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] text-zinc-400">
            <Volume2 className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
            <span>오디오 A/B 비교</span>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors',
              isIsolated
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300',
            )}
          >
            {isIsolated ? (
              <>
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>PodRoom 원본 · 48kHz 분리음</span>
              </>
            ) : (
              <>
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                <span>화상회의 녹음 · 울림/먹먹함</span>
              </>
            )}
          </span>
        </div>

        <h3 className="mt-3 text-base font-semibold tracking-tight text-zinc-50 break-keep">
          재생 중에 두 버튼을 번갈아 눌러보세요
        </h3>

        {/* A/B 즉시 전환 스위치 */}
        <div
          role="group"
          aria-label="오디오 비교 모드 선택"
          className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.08] bg-[#141419] p-1"
        >
          <button
            type="button"
            data-testid="audio-mode-echo"
            aria-pressed={!isIsolated}
            onClick={() => switchMode('echo')}
            className={cn(
              'rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
              !isIsolated
                ? 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/35'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            화상회의 녹음 (울림)
          </button>
          <button
            type="button"
            data-testid="audio-mode-isolated"
            aria-pressed={isIsolated}
            onClick={() => switchMode('isolated')}
            className={cn(
              'rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
              isIsolated
                ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/35'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            PodRoom 원본 소스
          </button>
        </div>

        {/* 라이브 플레이헤드가 움직이는 파형 덱 */}
        <div className="relative mt-4 overflow-hidden rounded-xl border border-white/[0.08] bg-[#121217] px-3 py-4">
          <StaticWaveform
            bars={64}
            seed={isIsolated ? 21 : 9}
            speechDensity={isIsolated ? 0.62 : 0.94}
            height={76}
            barWidth={3}
            barGap={2}
            barColor={isIsolated ? '#34D399' : '#A1A1AA'}
            fadeWidth={12}
          />
          {/* 재생 위치 플레이헤드 */}
          <div
            className="pointer-events-none absolute inset-y-2 w-[2px] bg-white shadow-[0_0_12px_rgba(255,255,255,0.75)]"
            style={{ left: `calc(${(progress * 100).toFixed(2)}%)` }}
            aria-hidden="true"
          />
          {/* 재생된 영역 미세 하이라이트 */}
          <div
            className={cn(
              'pointer-events-none absolute inset-y-0 left-0',
              isIsolated ? 'bg-emerald-400/[0.07]' : 'bg-amber-400/[0.06]',
            )}
            style={{ width: `${(progress * 100).toFixed(2)}%` }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* 하단 재생 컨트롤 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
        <button
          type="button"
          data-testid="audio-play-toggle"
          onClick={togglePlay}
          disabled={loading}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-[background-color,transform] hover:bg-white active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : playing ? (
            <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          )}
          <span>{playing ? '재생 정지' : '직접 들어보기'}</span>
        </button>

        <div className="font-mono text-[11px] tabular-nums text-zinc-400">
          {error ? (
            <span className="text-red-300">{error}</span>
          ) : (
            <span>
              {formatSec(progress * duration)} / {formatSec(duration)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
