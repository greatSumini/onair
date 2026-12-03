'use client';
// 녹화실 오른쪽 실시간 자막 패널. 각자 자기 마이크를 전사하므로 말한 사람이 정확히 붙는다.
import { useEffect, useRef } from 'react';
import { AlertTriangle, Loader2, MicOff, X } from 'lucide-react';
import type { CaptionLine, SessionState } from '@/client/session';
import { formatDuration } from '@/shared/summary';

export interface CaptionPanelProps {
  state: SessionState;
  onClose: () => void;
}

function StatusChip({ status }: { status: SessionState['transcript']['status'] }): React.ReactNode {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-rec-pulse" />
        전사 중
      </span>
    );
  }
  if (status === 'connecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
        <Loader2 className="h-3 w-3 animate-spin" />
        연결 중
      </span>
    );
  }
  if (status === 'paused') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
        <MicOff className="h-3 w-3" />
        음소거 중
      </span>
    );
  }
  if (status === 'error') {
    return <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">다시 연결 중</span>;
  }
  return null;
}

function Line({ line, startAt }: { line: CaptionLine; startAt: number }): React.ReactNode {
  return (
    <li data-testid={line.final ? 'caption-line' : 'caption-live'} className="flex flex-col gap-0.5">
      <div className="flex items-baseline gap-2">
        <span className="text-xs font-semibold text-zinc-200">{line.speaker}</span>
        <span className="font-mono text-[10px] tabular-nums text-zinc-500">{formatDuration(Math.max(0, line.startMs - startAt))}</span>
      </div>
      <p className={line.final ? 'text-[13px] leading-relaxed text-zinc-300 break-keep' : 'text-[13px] leading-relaxed text-zinc-500 italic break-keep'}>
        {line.text}
      </p>
    </li>
  );
}

export function CaptionPanel({ state, onClose }: CaptionPanelProps): React.ReactNode {
  const listRef = useRef<HTMLUListElement>(null);
  const stickRef = useRef(true);
  const { status, overflow } = state.transcript;
  const isHost = state.role === 'host';

  useEffect(() => {
    const el = listRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [state.captions]);

  return (
    <aside data-testid="caption-panel" className="flex h-full w-[320px] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0D10]/95 shadow-[0_16px_48px_rgba(0,0,0,0.5)] xl:w-[360px]">
      <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-zinc-100">실시간 자막</span>
          <StatusChip status={status} />
        </div>
        <button type="button" aria-label="자막 닫기" onClick={onClose} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200">
          <X className="h-4 w-4" />
        </button>
      </header>

      {isHost && overflow && status !== 'quota_exceeded' && (
        <div className="mx-3 mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
          이번 달 무료 전사 시간을 넘겼어요. 이 회의는 최대 2시간 더 기록됩니다.
        </div>
      )}
      {status === 'quota_exceeded' && (
        <div data-testid="transcript-quota-exceeded" className="mx-3 mt-3 flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              {isHost
                ? '이번 달 무료 전사 시간을 다 썼어요. 녹화는 그대로 계속되고, 자막은 다음 달 1일에 다시 열려요.'
                : '진행자의 이번 달 전사 시간이 끝나 자막이 멈췄어요. 녹화는 그대로 계속됩니다.'}
            </span>
          </div>
          {isHost && (
            <a href="mailto:support@onair.so?subject=OnAir%20%EC%A0%84%EC%82%AC%20%EC%8B%9C%EA%B0%84%20%EC%B6%94%EA%B0%80" className="self-start rounded-md bg-amber-400/90 px-2.5 py-1 text-[11px] font-semibold text-[#1B140B] transition-colors hover:bg-amber-300">
              더 필요해요
            </a>
          )}
        </div>
      )}

      <ul
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3"
      >
        {state.captions.length === 0 ? (
          <li className="py-8 text-center text-xs text-zinc-500">
            {status === 'off' ? '녹화를 시작하면 말한 내용이 여기에 적힙니다' : '말하면 여기에 적힙니다'}
          </li>
        ) : (
          state.captions.map((line) => <Line key={line.key} line={line} startAt={0} />)
        )}
      </ul>

      <footer className="border-t border-white/[0.06] px-4 py-2 text-[10px] leading-relaxed text-zinc-500">
        녹화 중 각자의 음성은 전사를 위해 AssemblyAI로 전송됩니다 ·{' '}
        <a href="/privacy#transcription" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-zinc-300">
          개인정보처리방침
        </a>
      </footer>
    </aside>
  );
}
