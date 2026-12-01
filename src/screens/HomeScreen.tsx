'use client';
// 화면 1 — 회차 만들기(진행자 대시보드).
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Lock,
  Plus,
  Radio,
  Shield,
  Users,
} from 'lucide-react';
import { ApiCallError, api } from '@/client/api';
import { TopBar } from '@/components/ui/TopBar';
import type { EpisodeWithLinks } from '@/shared/types';

const ADMIN_KEY = 'podcast-room:admin-key';

/** `/id?t=…` → `/id/result?t=…` */
function resultPath(hostPath: string): string {
  const url = new URL(hostPath, 'http://x');
  return `${url.pathname.replace(/\/$/, '')}/result${url.search}`;
}

function shortDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function HomeScreen(): React.ReactNode {
  const [mounted, setMounted] = useState(false);
  const [origin, setOrigin] = useState('');
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<EpisodeWithLinks | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeWithLinks[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOrigin(location.origin);
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get('key');
    if (fromUrl) {
      localStorage.setItem(ADMIN_KEY, fromUrl);
      params.delete('key');
      const query = params.toString();
      history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
    }
    setAdminKey(fromUrl || localStorage.getItem(ADMIN_KEY));
    setMounted(true);
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  const handleError = useCallback((err: unknown) => {
    if (err instanceof ApiCallError && err.status === 401) {
      localStorage.removeItem(ADMIN_KEY);
      setAdminKey(null);
      setEpisodes(null);
      setCreated(null);
      setError('관리 키가 맞지 않습니다. 다시 입력해 주세요.');
      return;
    }
    setError(err instanceof Error ? err.message : '알 수 없는 오류가 났습니다.');
  }, []);

  useEffect(() => {
    if (!adminKey) return;
    let cancelled = false;
    api.listEpisodes(adminKey).then(
      (res) => {
        if (cancelled) return;
        setEpisodes([...res.episodes].sort((a, b) => b.episode.createdAtMs - a.episode.createdAtMs));
      },
      (err: unknown) => {
        if (!cancelled) handleError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [adminKey, handleError]);

  const submitKey = (e: React.FormEvent) => {
    e.preventDefault();
    const key = keyInput.trim();
    if (!key) return;
    localStorage.setItem(ADMIN_KEY, key);
    setKeyInput('');
    setError(null);
    setAdminKey(key);
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!adminKey || !trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.createEpisode(adminKey, { name: trimmed });
      setCreated(res);
      setName('');
      setEpisodes((prev) => [res, ...(prev ?? []).filter((x) => x.episode.id !== res.episode.id)]);
    } catch (err) {
      handleError(err);
    } finally {
      setCreating(false);
    }
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(null), 1800);
    } catch {
      setError('복사하지 못했습니다. 주소를 직접 선택해 복사해 주세요.');
    }
  };

  const full = (path: string) => `${origin}${path}`;
  const top = <TopBar title="녹화실" subtitle="스튜디오" role="host" />;

  if (!mounted) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
      </div>
    );
  }

  if (!adminKey) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        <main className="flex flex-1 items-center justify-center px-6 py-12">
          <div className="w-full max-w-[420px] rounded-2xl border border-white/[0.08] bg-[#111114] p-7 shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-200">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">스튜디오 관리 키</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              회차를 만들고 링크를 발급하려면 관리 키가 필요합니다. 키는 이 브라우저에만 저장됩니다.
            </p>
            <form className="mt-6 space-y-4" onSubmit={submitKey}>
              <div>
                <label htmlFor="admin-key" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  관리 키
                </label>
                <div className="relative">
                  <input
                    id="admin-key"
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="키를 입력하세요"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] pr-10 pl-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '키 숨기기' : '키 보기'}
                    className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 transition-colors hover:text-zinc-200"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {error && (
                <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={!keyInput.trim()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] text-sm font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span>확인</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {top}
      <main className="mx-auto w-full max-w-[920px] flex-1 px-6 py-10">
        {/* 새 회차 만들기 */}
        <section>
          <div className="mb-5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">새 회차</h1>
            <p className="mt-1 text-sm text-zinc-400">링크만으로 바로 입장합니다. 게스트 로그인이나 프로그램 설치가 필요 없습니다.</p>
          </div>

          <form
            onSubmit={create}
            className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
          >
            <label htmlFor="episode-name" className="mb-2 block text-xs font-medium text-zinc-300">
              회차 이름
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="episode-name"
                data-testid="episode-name"
                placeholder="EP03 · AI 커닝페이퍼 (조명근)"
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
              />
              <button
                type="submit"
                data-testid="create-episode"
                disabled={!name.trim() || creating}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.2)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>만드는 중…</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>회차 만들기</span>
                  </>
                )}
              </button>
            </div>
            {error && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </form>
        </section>

        {/* 방금 만든 회차 링크 카드 */}
        {created && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#101312] shadow-[0_12px_36px_rgba(0,0,0,0.35)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>회차가 준비되었습니다</span>
                <span className="text-zinc-500">·</span>
                <span className="text-zinc-300">{created.episode.name}</span>
              </div>
              <a
                href={created.hostPath}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#F4F4F6] px-3 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
              >
                <span>진행자로 바로 입장</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {/* 게스트 초대 링크 — 가장 자주 공유하므로 우선 강조 */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-zinc-300" />
                    <span className="text-sm font-semibold text-zinc-100">게스트 링크</span>
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[11px] text-zinc-300">
                      공유용
                    </span>
                    <span className="text-xs text-zinc-500">게스트 모두 같은 링크로 입장</span>
                  </div>
                  <div
                    data-testid="guest-link"
                    className="mt-2 truncate rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-300 select-all"
                  >
                    {full(created.guestPath)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copy('new-guest', full(created.guestPath))}
                  className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors sm:self-end ${
                    copied === 'new-guest'
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/[0.14] bg-[#1C1C22] text-zinc-100 hover:bg-[#26262E]'
                  }`}
                >
                  {copied === 'new-guest' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied === 'new-guest' ? '복사됨' : '게스트 링크 복사'}</span>
                </button>
              </div>

              {/* 진행자 링크 */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-sm font-semibold text-zinc-100">진행자 링크</span>
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                      진행자 전용
                    </span>
                    <span className="text-xs text-zinc-500">녹화 시작·정지 권한</span>
                  </div>
                  <div
                    data-testid="host-link"
                    className="mt-2 truncate rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-400 select-all"
                  >
                    {full(created.hostPath)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copy('new-host', full(created.hostPath))}
                  className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors sm:self-end ${
                    copied === 'new-host'
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/[0.09] bg-transparent text-zinc-300 hover:border-white/[0.16] hover:bg-white/[0.05]'
                  }`}
                >
                  {copied === 'new-host' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied === 'new-host' ? '복사됨' : '복사'}</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 지난 회차 목록 */}
        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-200">지난 회차</h2>
              {episodes !== null && (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                  {episodes.length}
                </span>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
            {episodes === null ? (
              <div className="flex items-center justify-center gap-2.5 px-6 py-12 text-sm text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>회차 목록을 불러오는 중…</span>
              </div>
            ) : episodes.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-500">
                  <Radio className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-zinc-300">아직 만든 회차가 없습니다</p>
                <p className="mt-1 text-xs text-zinc-500">위에서 첫 회차 이름을 입력해 녹화실 링크를 만들어 보세요.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[12px] font-medium text-zinc-500">
                      <th className="py-3 pr-4 pl-5 font-medium">회차</th>
                      <th className="px-4 py-3 font-medium">만든 날짜</th>
                      <th className="px-4 py-3 font-medium">녹화</th>
                      <th className="py-3 pr-5 pl-4 text-right font-medium">동작</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-sm">
                    {episodes.map(({ episode, hostPath, guestPath }) => {
                      const hasTakes = episode.takes.length > 0;
                      const isCopied = copied === `guest-${episode.id}`;
                      return (
                        <tr key={episode.id} className="transition-colors hover:bg-white/[0.02]">
                          <td className="py-3.5 pr-4 pl-5">
                            <div className="font-medium text-zinc-100">{episode.name}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">{episode.id}</div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-zinc-400">
                            {shortDate(episode.createdAtMs)}
                          </td>
                          <td className="px-4 py-3.5">
                            {hasTakes ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium tabular-nums text-emerald-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                {episode.takes.length}회
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-xs text-zinc-400">
                                대기
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 pr-5 pl-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <a
                                href={hostPath}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.2] hover:bg-white/[0.11]"
                              >
                                <span>진행자로 입장</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => void copy(`guest-${episode.id}`, full(guestPath))}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                                  isCopied
                                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                                    : 'border-white/[0.08] bg-transparent text-zinc-300 hover:border-white/[0.16] hover:bg-white/[0.05]'
                                }`}
                              >
                                {isCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                                <span>{isCopied ? '복사됨' : '게스트 링크'}</span>
                              </button>
                              <a
                                href={resultPath(hostPath)}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                                  hasTakes
                                    ? 'border-white/[0.08] bg-transparent text-zinc-300 hover:border-white/[0.16] hover:bg-white/[0.05]'
                                    : 'border-transparent text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300'
                                }`}
                              >
                                <BarChart3 className="h-3.5 w-3.5" />
                                <span>결과</span>
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
