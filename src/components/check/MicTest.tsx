'use client';
// "5초 녹음해 듣기" — 마이크를 5초 녹음해 바로 들려준다(입장 전 점검).
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Mic, RotateCcw, Volume2 } from 'lucide-react';
import { Equalizer } from '@/components/ui/Equalizer';

export interface MicTestProps {
  track: MediaStreamTrack | null;
  /** 녹화실 등에서 음소거 상태일 때 무음 녹음을 막는다 */
  muted?: boolean;
}

const SECONDS = 5;
const MIME = 'audio/webm;codecs=opus';

type Phase =
  | { kind: 'idle' }
  | { kind: 'recording'; left: number }
  | { kind: 'playing' }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

export function MicTest({ track, muted = false }: MicTestProps): React.ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    setPhase({ kind: 'idle' });
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [track]);

  const start = () => {
    if (!track || track.readyState !== 'live' || muted) return;
    cleanupRef.current?.();

    let alive = true;
    const clone = track.clone();
    let recorder: MediaRecorder;
    try {
      const options = MediaRecorder.isTypeSupported(MIME) ? { mimeType: MIME } : undefined;
      recorder = new MediaRecorder(new MediaStream([clone]), options);
    } catch (err) {
      clone.stop();
      setPhase({ kind: 'error', message: `녹음을 시작하지 못했습니다${err instanceof Error && err.message ? `: ${err.message}` : '.'}` });
      return;
    }

    const chunks: Blob[] = [];
    let audio: HTMLAudioElement | null = null;
    let url: string | null = null;
    let left = SECONDS;
    const releaseAudio = () => {
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio = null;
      }
      if (url) {
        URL.revokeObjectURL(url);
        url = null;
      }
    };
    const timer = setInterval(() => {
      left -= 1;
      if (left > 0) setPhase({ kind: 'recording', left });
      else if (recorder.state !== 'inactive') recorder.stop();
    }, 1000);

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      clearInterval(timer);
      clone.stop();
      if (!alive) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size === 0) {
        setPhase({ kind: 'error', message: '녹음된 소리가 없습니다. 마이크를 확인해 주세요.' });
        return;
      }
      url = URL.createObjectURL(blob);
      audio = new Audio(url);
      audio.onended = () => {
        releaseAudio();
        if (alive) setPhase({ kind: 'done' });
      };
      audio.onerror = () => {
        releaseAudio();
        if (alive) setPhase({ kind: 'error', message: '녹음한 소리를 재생하지 못했습니다.' });
      };
      setPhase({ kind: 'playing' });
      audio.play().catch((err: unknown) => {
        releaseAudio();
        if (alive) setPhase({ kind: 'error', message: `재생하지 못했습니다${err instanceof Error && err.message ? `: ${err.message}` : '.'}` });
      });
    };

    cleanupRef.current = () => {
      alive = false;
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
      clone.stop();
      releaseAudio();
    };

    recorder.start();
    setPhase({ kind: 'recording', left });
  };

  const usable = track !== null && track.readyState === 'live' && !muted;
  const busy = phase.kind === 'recording' || phase.kind === 'playing';

  const iconBox =
    phase.kind === 'recording'
      ? 'border-red-500/35 bg-red-500/15 text-red-400'
      : phase.kind === 'playing' || phase.kind === 'done'
        ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400'
        : phase.kind === 'error'
          ? 'border-red-500/30 bg-red-500/12 text-red-400'
          : 'border-white/[0.08] bg-white/[0.04] text-zinc-400';

  const progress = phase.kind === 'recording' ? ((SECONDS - phase.left) / SECONDS) * 100 : 0;

  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${iconBox}`}>
        {phase.kind === 'recording' ? (
          <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-rec-pulse" />
        ) : phase.kind === 'playing' ? (
          <Volume2 className="h-4 w-4" />
        ) : phase.kind === 'done' ? (
          <Check className="h-4 w-4" />
        ) : phase.kind === 'error' ? (
          <AlertCircle className="h-4 w-4" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[13.5px] font-medium text-zinc-100">
          <span>5초 녹음해서 들어 보기</span>
          {phase.kind === 'playing' && <Equalizer />}
        </div>
        <div className="mt-0.5 text-xs leading-snug text-zinc-400">
          {muted ? (
            '음소거를 해제하면 시험할 수 있습니다'
          ) : !usable ? (
            '마이크가 연결되면 시험할 수 있습니다'
          ) : phase.kind === 'recording' ? (
            <span className="text-zinc-200">녹음 중입니다. 평소처럼 말해 보세요</span>
          ) : phase.kind === 'playing' ? (
            <span className="text-emerald-400">방금 녹음한 목소리를 재생하는 중</span>
          ) : phase.kind === 'done' ? (
            <span className="text-emerald-400">목소리가 잘 들리면 준비 완료</span>
          ) : phase.kind === 'error' ? (
            <span className="text-red-400">{phase.message}</span>
          ) : (
            '실제 녹음 음질과 울림을 미리 확인합니다'
          )}
        </div>
        {phase.kind === 'recording' && (
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-red-500 transition-[width] duration-1000 ease-linear"
              style={{ width: `${Math.max(12, progress)}%` }}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        data-testid="mic-test"
        disabled={!usable || busy}
        onClick={start}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1A20] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-[#24242C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {phase.kind === 'recording' ? (
          <span className="tabular-nums text-red-300">{phase.left}초 남음</span>
        ) : phase.kind === 'playing' ? (
          <span className="text-emerald-300">재생 중</span>
        ) : phase.kind === 'done' || phase.kind === 'error' ? (
          <>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>다시</span>
          </>
        ) : (
          <span>녹음</span>
        )}
      </button>
    </div>
  );
}
