'use client';
// 입장 전 점검 대신 띄우는 안내 화면 — 휴대폰·앱 안 브라우저·지원하지 않는 브라우저로 들어온 사람을 PC나 기본 브라우저로 넘긴다.
// 링크 복사가 막힌 앱 안 브라우저에서도 옮길 수 있게 주소를 그대로 보여 주고, 공유·메일 보내기를 같이 둔다.
import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Mail, Monitor, Share2, TriangleAlert } from 'lucide-react';
import type { BrowserSupport } from '@/client/browser-support';

type Blocked = Exclude<BrowserSupport, { kind: 'supported' }>;

function copyText(text: string, input: HTMLInputElement | null): Promise<boolean> {
  const fallback = () => {
    if (!input) return false;
    input.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  };
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => fallback(),
    );
  }
  return Promise.resolve(fallback());
}

export function BrowserGate({ support }: { support: Blocked }): React.ReactNode {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [input, setInput] = useState<HTMLInputElement | null>(null);

  useEffect(() => {
    setUrl(location.href);
    setCanShare(typeof navigator.share === 'function');
  }, []);

  const copy = async () => {
    if (await copyText(url, input)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const title =
    support.kind === 'mobile'
      ? 'PC에서 열어 주세요'
      : support.kind === 'in-app'
        ? `${support.inApp} 밖에서 열어 주세요`
        : 'Chrome에서 열어 주세요';
  const body =
    support.kind === 'mobile'
      ? '녹화는 컴퓨터에서만 할 수 있어요. 휴대폰은 녹화 중 화면이 꺼지거나 다른 앱으로 넘어가면 녹화가 멈춰요. 아래 링크를 PC로 보내 Chrome·Edge·웨일·Safari에서 열어 주세요.'
      : support.kind === 'in-app'
        ? `${support.inApp} 안에서 열린 화면에서는 카메라·마이크와 녹화 저장이 불안정해요. 기본 브라우저(Chrome·Edge·웨일·Safari)로 열어 주세요.`
        : `${support.reason} Chrome·Edge·웨일·Safari 중 하나로 열어 주세요.`;

  const kakaoExternal =
    support.kind === 'in-app' && support.inApp === '카카오톡' && url
      ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
      : null;

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-10">
      <div
        data-testid="browser-gate"
        data-kind={support.kind}
        className="w-full max-w-[460px] rounded-2xl border border-white/[0.08] bg-[#111114] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.45)] sm:p-7"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/12 text-amber-300">
            {support.kind === 'mobile' ? <Monitor className="h-5 w-5" /> : <TriangleAlert className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-zinc-100">{title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{body}</p>
          </div>
        </div>

        {kakaoExternal && (
          <a
            href={kakaoExternal}
            data-testid="gate-open-external"
            className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] text-sm font-semibold text-[#09090B]"
          >
            <ExternalLink className="h-4 w-4" />
            <span>기본 브라우저로 열기</span>
          </a>
        )}

        <div className="mt-6">
          <label htmlFor="gate-url" className="text-xs font-medium text-zinc-400">
            이 녹화실 링크
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="gate-url"
              ref={setInput}
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#0b0b0e] px-3 font-mono text-xs text-zinc-300"
            />
            <button
              type="button"
              data-testid="gate-copy"
              onClick={() => void copy()}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.06] px-3.5 text-sm font-medium text-zinc-100"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? '복사됨' : '복사'}</span>
            </button>
          </div>
        </div>

        {support.kind === 'mobile' && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {canShare ? (
              <button
                type="button"
                onClick={() => void navigator.share({ title: 'OnAir 녹화실', url }).catch(() => undefined)}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] text-sm text-zinc-200"
              >
                <Share2 className="h-4 w-4" />
                <span>PC로 보내기</span>
              </button>
            ) : (
              <span />
            )}
            <a
              href={`mailto:?subject=${encodeURIComponent('OnAir 녹화실 링크')}&body=${encodeURIComponent(`PC의 Chrome·Edge·웨일·Safari에서 열어 주세요.\n${url}`)}`}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] text-sm text-zinc-200"
            >
              <Mail className="h-4 w-4" />
              <span>메일로 보내기</span>
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
