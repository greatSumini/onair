// 로딩 · 입장 중 · 오류 · 빈 상태의 공통 중앙 뷰.
import type { ReactNode } from 'react';
import { AlertCircle, Loader2, Radio } from 'lucide-react';

export interface StateMessageProps {
  kind?: 'loading' | 'error' | 'empty';
  title: string;
  body?: string;
  action?: ReactNode;
}

export function StateMessage({ kind = 'empty', title, body, action }: StateMessageProps) {
  return (
    <div className="flex min-h-[calc(100vh-56px)] items-center justify-center px-6 py-16">
      <div className="w-full max-w-[420px] rounded-2xl border border-white/[0.08] bg-[#111114] p-8 text-center shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
        <div
          className={
            kind === 'error'
              ? 'mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-400'
              : 'mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-zinc-300'
          }
        >
          {kind === 'loading' ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : kind === 'error' ? (
            <AlertCircle className="h-5 w-5" />
          ) : (
            <Radio className="h-5 w-5" />
          )}
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-100">{title}</h1>
        {body && <p className="mt-2 text-sm leading-relaxed text-zinc-400">{body}</p>}
        {action && <div className="mt-6 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}
