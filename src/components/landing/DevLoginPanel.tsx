'use client';
// 로컬 개발 환경 전용 로그인 토글 패널 — 프로덕션(devLoginEnabled=false)에서는 렌더링되지 않는다.
// 기존 data-testid 5종(dev-login-toggle/email/secret/submit/admin) 및 동작 계약을 100% 보존한다.
import { useState, type FormEvent } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Terminal } from 'lucide-react';
import { api } from '@/client/api';

export function DevLoginPanel() {
  const [devOpen, setDevOpen] = useState(false);
  const [devEmail, setDevEmail] = useState('dev@podroom.local');
  const [devSecret, setDevSecret] = useState('');
  const [devBusy, setDevBusy] = useState<'user' | 'admin' | null>(null);
  const [devError, setDevError] = useState<string | null>(null);

  const runDevLogin = async (asAdmin: boolean) => {
    const email = devEmail.trim();
    if (!email || devBusy) return;
    setDevBusy(asAdmin ? 'admin' : 'user');
    setDevError(null);
    try {
      const name = asAdmin ? '운영자' : email.split('@')[0] || '개발 호스트';
      await api.devLogin(
        asAdmin ? { email, name, asAdmin: true, approved: true } : { email, name },
        devSecret.trim() || undefined,
      );
      window.location.assign(asAdmin ? '/admin' : '/dashboard');
    } catch (err) {
      setDevError(err instanceof Error ? err.message : '개발용 로그인에 실패했습니다.');
      setDevBusy(null);
    }
  };

  const handleDevSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runDevLogin(false);
  };

  return (
    <div className="mt-5 w-full max-w-[460px]">
      <button
        type="button"
        data-testid="dev-login-toggle"
        onClick={() => setDevOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-white/[0.15] bg-white/[0.025] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400 transition-colors hover:border-white/[0.28] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
      >
        <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>로컬 개발용 로그인</span>
        {devOpen ? (
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {devOpen && (
        <form
          onSubmit={handleDevSubmit}
          className="mt-2.5 rounded-2xl border border-dashed border-white/[0.16] bg-[#121216]/95 p-4 text-left shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
        >
          <p className="text-xs text-zinc-400">
            로컬 개발 환경에서만 표시됩니다. Google OAuth 없이 세션 쿠키를 발급합니다.
          </p>
          <div className="mt-3 space-y-2.5">
            <input
              type="email"
              required
              data-testid="dev-login-email"
              value={devEmail}
              onChange={(e) => setDevEmail(e.target.value)}
              placeholder="dev@podroom.local"
              aria-label="개발용 이메일"
              className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20"
            />
            <input
              type="password"
              autoComplete="off"
              data-testid="dev-login-secret"
              value={devSecret}
              onChange={(e) => setDevSecret(e.target.value)}
              placeholder="DEV_LOGIN_SECRET (설정한 경우만 입력)"
              aria-label="개발용 로그인 시크릿"
              className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20"
            />
          </div>

          {devError && (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{devError}</span>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="submit"
              data-testid="dev-login-submit"
              disabled={!devEmail.trim() || devBusy !== null}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-zinc-200 px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {devBusy === 'user' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>개발용 로그인</span>
            </button>
            <button
              type="button"
              data-testid="dev-login-admin"
              disabled={!devEmail.trim() || devBusy !== null}
              onClick={() => void runDevLogin(true)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {devBusy === 'admin' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>운영자로 로그인</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
