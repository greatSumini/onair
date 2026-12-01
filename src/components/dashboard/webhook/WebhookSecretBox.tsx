'use client';
// 완료 웹훅 HMAC 서명 시크릿 보기/숨기기 · 클립보드 복사 · 재발급 박스.
import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw } from 'lucide-react';

export interface WebhookSecretBoxProps {
  signingSecret: string;
  rotating: boolean;
  onRotate: () => Promise<boolean>;
  onCopyError: (message: string) => void;
}

export function WebhookSecretBox({
  signingSecret,
  rotating,
  onRotate,
  onCopyError,
}: WebhookSecretBoxProps) {
  const [showSecret, setShowSecret] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const handleRotateClick = async () => {
    const ok = await onRotate();
    if (ok) setShowSecret(true);
  };

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(signingSecret);
      setCopiedSecret(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      onCopyError('시크릿을 복사하지 못했습니다.');
    }
  };

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
          <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
          <span>HMAC 서명 시크릿</span>
          <code className="font-mono text-[11px] text-zinc-500">X-PodRoom-Signature</code>
        </div>
        <button
          type="button"
          onClick={() => void handleRotateClick()}
          disabled={rotating}
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 text-[11px] font-medium text-zinc-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.07] hover:text-zinc-200 disabled:opacity-45"
        >
          <RefreshCw className={`h-3 w-3 ${rotating ? 'animate-spin' : ''}`} />
          <span>재발급</span>
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <code
          data-testid="webhook-secret"
          className="min-w-0 flex-1 truncate rounded-lg border border-white/[0.07] bg-[#141418] px-3 py-1.5 font-mono text-xs text-zinc-200 select-all"
        >
          {showSecret ? signingSecret : 'whsec_••••••••••••••••••••••••••••••••'}
        </code>
        <button
          type="button"
          onClick={() => setShowSecret((v) => !v)}
          aria-label={showSecret ? '시크릿 숨기기' : '시크릿 보기'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.08]"
        >
          {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => void copySecret()}
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
            copiedSecret
              ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
              : 'border-white/[0.09] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
          }`}
        >
          {copiedSecret ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copiedSecret ? '복사됨' : '복사'}</span>
        </button>
      </div>
    </div>
  );
}
