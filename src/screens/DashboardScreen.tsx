'use client';
// 승인된 진행자 대시보드(/dashboard) — 새 회차 생성 · 진행자 입장 · 게스트 초대 링크 복사 · 내 회차 목록 · 월간 한도.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  Radio,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { ApiCallError, api } from '@/client/api';
import { WebhookSettingsCard } from '@/components/dashboard/WebhookSettingsCard';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import { formatDateTime } from '@/shared/summary';
import type { BetaApplication, EpisodeWithLinks, MeResponse } from '@/shared/types';
import { BetaApplyScreen } from './BetaApplyScreen';

type QuotaInfo = NonNullable<MeResponse['quota']>;

export function DashboardScreen(): React.ReactNode {
  const [origin, setOrigin] = useState('');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [meLoading, setMeLoading] = useState(true);
  const [meError, setMeError] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);

  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<EpisodeWithLinks | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeWithLinks[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [rotateTarget, setRotateTarget] = useState<{ id: string; name: string } | null>(null);
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [rotateNotice, setRotateNotice] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOrigin(location.origin);
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!rotateTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !rotating) setRotateTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rotateTarget, rotating]);

  const loadMe = useCallback(async () => {
    setMeError(null);
    try {
      const res = await api.me();
      setMe(res);
      setQuota(res.quota);
    } catch (err) {
      setMeError(err instanceof Error ? err.message : '계정 정보를 불러오지 못했습니다.');
    } finally {
      setMeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const approvedUserId = me?.user?.status === 'approved' ? me.user.id : null;

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof ApiCallError && err.status === 401) {
      setEpisodes(null);
      setCreated(null);
      setQuota(null);
      setMe((prev) =>
        prev
          ? { ...prev, user: null, application: null, quota: null }
          : { user: null, application: null, quota: null, devLoginEnabled: false },
      );
      return;
    }
    setError(err instanceof Error ? err.message : '알 수 없는 오류가 났습니다.');
  }, []);

  useEffect(() => {
    if (!approvedUserId) {
      setEpisodes(null);
      return;
    }
    let cancelled = false;
    api.listEpisodes().then(
      (res) => {
        if (cancelled) return;
        setEpisodes([...res.episodes].sort((a, b) => b.episode.createdAtMs - a.episode.createdAtMs));
        if (res.quota) setQuota(res.quota);
      },
      (err: unknown) => {
        if (!cancelled) handleApiError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [approvedUserId, handleApiError]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.logout();
      setEpisodes(null);
      setCreated(null);
      setError(null);
      setQuota(null);
      setRotateTarget(null);
      setRotateError(null);
      setRotateNotice(null);
      setMe((prev) =>
        prev
          ? { ...prev, user: null, application: null, quota: null }
          : { user: null, application: null, quota: null, devLoginEnabled: false },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그아웃하지 못했습니다.');
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut]);

  const handleBetaSubmitted = useCallback((application: BetaApplication) => {
    setMe((prev) => (prev ? { ...prev, application } : prev));
  }, []);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.createEpisode({ name: trimmed });
      setCreated(res);
      setName('');
      setEpisodes((prev) => [res, ...(prev ?? []).filter((x) => x.episode.id !== res.episode.id)]);
      setQuota((prev) => (prev ? { ...prev, usedThisMonth: prev.usedThisMonth + 1 } : prev));
    } catch (err) {
      handleApiError(err);
    } finally {
      setCreating(false);
    }
  };

  const full = (path: string) => `${origin || (typeof window !== 'undefined' ? window.location.origin : '')}${path}`;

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

  const openRotateModal = (id: string, episodeName: string) => {
    setRotateError(null);
    setRotateTarget({ id, name: episodeName });
  };

  const handleConfirmRotate = async () => {
    if (!rotateTarget || rotating) return;
    const target = rotateTarget;
    setRotating(true);
    setRotateError(null);
    try {
      const res = await api.rotateInvite(target.id);
      setEpisodes((prev) =>
        prev ? prev.map((item) => (item.episode.id === target.id ? { ...item, guestPath: res.guestPath } : item)) : prev,
      );
      setCreated((prev) => (prev && prev.episode.id === target.id ? { ...prev, guestPath: res.guestPath } : prev));
      setCopied((prev) => (prev === `guest-${target.id}` || prev === 'new-guest' ? null : prev));
      setRotateTarget(null);
      setRotateNotice(`"${target.name}" 회차의 게스트 링크를 재발급했습니다. 새 링크를 공유해 주세요.`);
    } catch (err) {
      if (err instanceof ApiCallError && err.status === 401) {
        setRotateTarget(null);
        handleApiError(err);
        return;
      }
      setRotateError(err instanceof Error ? err.message : '게스트 링크를 재발급하지 못했습니다.');
    } finally {
      setRotating(false);
    }
  };

  // 1) 세션 확인 로딩 중
  if (meLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        <TopBar title="PodRoom" subtitle="진행자 대시보드" homeHref="/" />
        <StateMessage kind="loading" title="계정 정보를 확인하는 중…" />
      </div>
    );
  }

  // 2) 세션 조회 오류
  if (meError) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        <TopBar title="PodRoom" subtitle="진행자 대시보드" homeHref="/" />
        <StateMessage
          kind="error"
          title="계정 정보를 불러오지 못했습니다"
          body={meError}
          action={
            <button
              type="button"
              onClick={() => {
                setMeLoading(true);
                void loadMe();
              }}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
            >
              다시 시도
            </button>
          }
        />
      </div>
    );
  }

  // 3) 미로그인 상태
  if (!me || me.user === null) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        <TopBar title="PodRoom" subtitle="진행자 대시보드" homeHref="/" />
        <main className="flex flex-1 items-center justify-center px-6 py-12">
          <div className="w-full max-w-[420px] rounded-2xl border border-white/[0.08] bg-[#141418] p-7 text-center shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
            <div className="mx-auto mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-200">
              <LogIn className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">로그인이 필요합니다</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              회차를 만들고 게스트 초대 링크를 발급하려면 Google 계정으로 로그인해 주세요.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href="/api/auth/google"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] text-sm font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <span>Google로 로그인</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="/"
                className="flex h-10 w-full items-center justify-center rounded-xl border border-white/[0.08] bg-transparent text-xs font-medium text-zinc-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-zinc-200"
              >
                홈으로 돌아가기
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 4) 미승인 유저 → 베타 신청서 / 대기 화면
  if (me.user.status !== 'approved') {
    return (
      <BetaApplyScreen
        user={me.user}
        application={me.application}
        onSubmitted={handleBetaSubmitted}
        onLogout={handleLogout}
        onRefresh={loadMe}
      />
    );
  }

  // 5) 승인된 진행자 대시보드
  const user = me.user;
  const maxParticipants = quota?.maxParticipants ?? 4;
  const quotaReached = quota !== null && quota.usedThisMonth >= quota.monthlyLimit;

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B]">
      <TopBar
        title="PodRoom"
        subtitle="진행자 대시보드"
        role="host"
        homeHref="/"
        right={
          <>
            {quota && (
              <span
                className={`inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-[11px] font-medium tabular-nums ${
                  quotaReached
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-white/[0.09] bg-white/[0.04] text-zinc-300'
                }`}
              >
                이번 달 {quota.usedThisMonth}/{quota.monthlyLimit}회
              </span>
            )}
            {user.isAdmin && (
              <a
                href="/admin"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
              >
                <Shield className="h-3.5 w-3.5 text-amber-400" />
                <span>어드민</span>
              </a>
            )}
            <div className="hidden items-center gap-1.5 text-xs text-zinc-400 md:flex" title={user.email}>
              <span className="max-w-[140px] truncate font-medium text-zinc-200">{user.name || user.email}</span>
              {user.name && user.email !== user.name && (
                <span className="max-w-[180px] truncate text-zinc-500">({user.email})</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loggingOut ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
              <span>로그아웃</span>
            </button>
          </>
        }
      />

      <main className="mx-auto w-full max-w-[920px] flex-1 px-6 py-10">
        {/* 새 회차 만들기 */}
        <section>
          <div className="mb-5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">새 회차</h1>
            <p className="mt-1 text-sm text-zinc-400">
              진행자는 로그인된 계정으로 바로 입장하고, 게스트는 초대 링크만으로 로그인·설치 없이 참여합니다.
            </p>
          </div>

          <form
            onSubmit={(e) => void create(e)}
            className="rounded-2xl border border-white/[0.08] bg-[#141418] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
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
                maxLength={80}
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

        {/* 방금 만든 회차 카드 */}
        {created && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#111614] shadow-[0_12px_36px_rgba(0,0,0,0.35)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>회차가 준비되었습니다</span>
                <span className="text-zinc-500">·</span>
                <span className="text-zinc-300">{created.episode.name}</span>
              </div>
              <span className="font-mono text-[11px] text-zinc-500">{created.episode.id}</span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {/* 진행자 입장 (세션 인증 — 별도 링크 없음) */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-sm font-semibold text-zinc-100">진행자 입장</span>
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                      진행자 전용
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    로그인한 본인 계정으로 바로 입장합니다 (별도 진행자 링크 없음)
                  </p>
                </div>
                <a
                  href={created.hostPath}
                  data-testid="host-link"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99]"
                >
                  <span>진행자로 바로 입장</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* 게스트 초대 링크 */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-zinc-300" />
                    <span className="text-sm font-semibold text-zinc-100">게스트 초대 링크</span>
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[11px] text-zinc-300">
                      공유용
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    게스트는 로그인 없이 이 링크로 입장합니다 (7일 유효 · 최대 {maxParticipants}명)
                  </p>
                  <div
                    data-testid="guest-link"
                    className="mt-2 truncate rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-300 select-all"
                  >
                    {full(created.guestPath)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:self-end">
                  <button
                    type="button"
                    onClick={() => void copy('new-guest', full(created.guestPath))}
                    className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                      copied === 'new-guest'
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/[0.14] bg-[#1C1C22] text-zinc-100 hover:bg-[#26262E]'
                    }`}
                  >
                    {copied === 'new-guest' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied === 'new-guest' ? '복사됨' : '복사'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="rotate-invite-created"
                    onClick={() => openRotateModal(created.episode.id, created.episode.name)}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-transparent px-3 text-xs font-medium whitespace-nowrap text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.06] hover:text-zinc-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>게스트 링크 재발급</span>
                  </button>
                </div>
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

          {rotateNotice && (
            <div
              data-testid="rotate-invite-notice"
              className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{rotateNotice}</span>
              </div>
              <button
                type="button"
                aria-label="알림 닫기"
                onClick={() => setRotateNotice(null)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-emerald-300/80 transition-colors hover:bg-emerald-500/20 hover:text-emerald-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418]">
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
                <p className="mt-1 text-xs text-zinc-500">위에서 첫 회차 이름을 입력해 녹화실을 열어 보세요.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[12px] font-medium text-zinc-500">
                      <th className="py-3 pr-4 pl-5 font-medium">회차</th>
                      <th className="px-4 py-3 font-medium">날짜</th>
                      <th className="px-4 py-3 font-medium">녹화 수</th>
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
                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap text-zinc-400">
                            {formatDateTime(episode.createdAtMs)}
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
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium whitespace-nowrap text-zinc-100 transition-colors hover:border-white/[0.2] hover:bg-white/[0.11]"
                              >
                                <span>진행자로 입장</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => void copy(`guest-${episode.id}`, full(guestPath))}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                                  isCopied
                                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                                    : 'border-white/[0.08] bg-transparent text-zinc-300 hover:border-white/[0.16] hover:bg-white/[0.05]'
                                }`}
                              >
                                {isCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                                <span>{isCopied ? '복사됨' : '게스트 링크 복사'}</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`rotate-invite-${episode.id}`}
                                onClick={() => openRotateModal(episode.id, episode.name)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-transparent px-2.5 text-xs font-medium whitespace-nowrap text-zinc-300 transition-colors hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-zinc-100"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>게스트 링크 재발급</span>
                              </button>
                              <a
                                href={`/${episode.id}/result`}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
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

        {/* 완료 웹훅 (AI 에이전트 연동) */}
        <WebhookSettingsCard />
      </main>

      {/* 게스트 초대 링크 재발급 확인 모달 */}
      {rotateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rotate-invite-title"
          data-testid="rotate-invite-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget && !rotating) setRotateTarget(null);
          }}
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#141418] shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <h2 id="rotate-invite-title" className="text-sm font-semibold text-zinc-100">
                  게스트 링크를 재발급할까요?
                </h2>
              </div>
              <button
                type="button"
                aria-label="닫기"
                disabled={rotating}
                onClick={() => setRotateTarget(null)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] px-3.5 py-2.5 text-xs">
                <div className="font-medium text-zinc-100">{rotateTarget.name}</div>
                <div className="mt-0.5 font-mono text-[11px] text-zinc-500">{rotateTarget.id}</div>
              </div>

              <div className="space-y-2 text-xs leading-relaxed text-zinc-400">
                <p>
                  재발급하면 <strong className="font-medium text-zinc-200">기존 게스트 초대 링크는 즉시 무효화</strong>
                  되어 더 이상 새 게스트가 입장할 수 없습니다.
                </p>
                <p>
                  단, <strong className="font-medium text-zinc-200">이미 입장해 녹화 중인 참가자의 세션</strong>은
                  만료 전까지 유지됩니다. 재발급 후 새 링크를 게스트에게 다시 전달해 주세요.
                </p>
              </div>

              {rotateError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{rotateError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={rotating}
                  onClick={() => setRotateTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] disabled:opacity-45"
                >
                  취소
                </button>
                <button
                  type="button"
                  data-testid="confirm-rotate-invite"
                  disabled={rotating}
                  onClick={() => void handleConfirmRotate()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-50"
                >
                  {rotating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  <span>{rotating ? '재발급 중…' : '게스트 링크 재발급'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
