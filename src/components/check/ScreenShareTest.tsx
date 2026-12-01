'use client';
// 화면 공유 시험 — 입장 전에 창 하나를 골라 보게 해서 맥의 화면 기록 권한을 미리 받는다.
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, MonitorUp } from 'lucide-react';
import { pickScreen, type PickedScreen } from '@/client/screen-share';

const PREVIEW_MS = 3000;

type Phase =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'preview' }
  | { kind: 'ok' }
  | { kind: 'warn'; message: string };

export function ScreenShareTest(): React.ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const pickedRef = useRef<PickedScreen | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const release = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pickedRef.current?.stop();
    pickedRef.current = null;
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      release();
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const picked = pickedRef.current;
    if (phase.kind !== 'preview' || !video || !picked) return;
    video.srcObject = new MediaStream([picked.video]);
    return () => {
      video.srcObject = null;
    };
  }, [phase.kind]);

  const start = async () => {
    release();
    setPhase({ kind: 'picking' });
    let picked: PickedScreen | null;
    try {
      picked = await pickScreen();
    } catch (err) {
      if (aliveRef.current) setPhase({ kind: 'warn', message: err instanceof Error ? err.message : String(err) });
      return;
    }
    if (!aliveRef.current) {
      picked?.stop();
      return;
    }
    if (!picked) {
      setPhase({ kind: 'warn', message: '창이나 탭을 골라 주세요' });
      return;
    }
    pickedRef.current = picked;
    const finish = () => {
      if (pickedRef.current !== picked) return;
      release();
      if (aliveRef.current) setPhase({ kind: 'ok' });
    };
    picked.onEnded(finish);
    timerRef.current = setTimeout(finish, PREVIEW_MS);
    setPhase({ kind: 'preview' });
  };

  const iconBox =
    phase.kind === 'ok' || phase.kind === 'preview'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400'
      : phase.kind === 'warn'
        ? 'border-amber-500/30 bg-amber-500/12 text-amber-400'
        : 'border-white/[0.08] bg-white/[0.04] text-zinc-400';

  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${iconBox}`}>
        {phase.kind === 'ok' ? (
          <Check className="h-4 w-4" />
        ) : phase.kind === 'warn' ? (
          <AlertTriangle className="h-4 w-4" />
        ) : (
          <MonitorUp className="h-4 w-4" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium text-zinc-100">
          {phase.kind === 'ok' ? '화면 공유 준비됨' : '화면 공유 시험'}
        </div>
        {phase.kind === 'preview' ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="mt-2 aspect-video w-36 rounded-lg border border-white/[0.12] bg-black object-contain"
          />
        ) : (
          <div className="mt-0.5 text-xs leading-snug text-zinc-400">
            {phase.kind === 'picking' ? (
              '공유할 창이나 탭을 선택해 주세요'
            ) : phase.kind === 'ok' ? (
              <span className="text-emerald-400">권한이 정상 확인되었습니다</span>
            ) : phase.kind === 'warn' ? (
              <span className="text-amber-300">{phase.message}</span>
            ) : (
              '미리 권한을 확인하면 녹화 중 방해가 없습니다'
            )}
          </div>
        )}
      </div>

      {phase.kind === 'ok' ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
          확인됨
        </span>
      ) : (
        <button
          type="button"
          data-testid="screen-share-test"
          disabled={phase.kind === 'picking' || phase.kind === 'preview'}
          onClick={() => void start()}
          className="inline-flex h-8 shrink-0 items-center rounded-lg border border-white/[0.1] bg-[#1A1A20] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-[#24242C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {phase.kind === 'preview' ? '확인 중…' : '시험'}
        </button>
      )}
    </div>
  );
}
