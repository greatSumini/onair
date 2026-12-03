'use client';
// 진행자 대시보드(/dashboard) — 회차 목록(녹화 전 · 녹화 완료)과 새 회차 만들기.
// 줄마다 주 버튼 하나와 ⋯ 메뉴만 둔다. 캘린더 연결 · 웹훅 · API 키는 /dashboard/settings.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Hash,
  Link2,
  Loader2,
  LogIn,
  MoreHorizontal,
  Plus,
  Radio,
  RefreshCw,
  X,
} from 'lucide-react';
import { pick, useEnglish } from '@/client/display-lang';
import { api } from '@/client/api';
import { CalendarEventModal } from '@/components/dashboard/CalendarEventModal';
import { CreateEpisodeForm } from '@/components/dashboard/CreateEpisodeForm';
import { HostShell, type HostContext } from '@/components/dashboard/HostShell';
import { DropdownMenu, menuItemClass } from '@/components/ui/DropdownMenu';
import { FormErrorBanner } from '@/components/ui/form';
import { formatFullDateTime, formatRelativeTime, formatShortDate, toIsoString } from '@/shared/date';
import type { EpisodeWithLinks } from '@/shared/types';

export function DashboardScreen(): React.ReactNode {
  return <HostShell tab="episodes">{(ctx) => <EpisodesView ctx={ctx} />}</HostShell>;
}

type Target = { id: string; name: string };

const PRIMARY_BTN =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';
const ROW_MAIN_BTN =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium whitespace-nowrap text-zinc-100 transition-colors hover:border-white/[0.2] hover:bg-white/[0.11]';
const ROW_SOFT_BTN =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors';
const KEBAB_BTN =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100 aria-expanded:bg-white/[0.07] aria-expanded:text-zinc-100';

function EpisodesView({ ctx }: { ctx: HostContext }) {
  const { quota, setQuota, onUnauthorized, apiErrorMessage } = ctx;
  const [origin, setOrigin] = useState('');
  const [episodes, setEpisodes] = useState<EpisodeWithLinks[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [created, setCreated] = useState<EpisodeWithLinks | null>(null);
  const [rotateTarget, setRotateTarget] = useState<Target | null>(null);
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [rotateNotice, setRotateNotice] = useState<string | null>(null);
  const [calendarTarget, setCalendarTarget] = useState<Target | null>(null);
  const L = pick(useEnglish());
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

  const showError = useCallback(
    (err: unknown) => {
      const message = apiErrorMessage(err);
      if (message) setError(message);
    },
    [apiErrorMessage],
  );

  useEffect(() => {
    let cancelled = false;
    api.listEpisodes().then(
      (res) => {
        if (cancelled) return;
        setEpisodes([...res.episodes].sort((a, b) => b.episode.createdAtMs - a.episode.createdAtMs));
        if (res.quota) setQuota(() => res.quota ?? null);
      },
      (err: unknown) => {
        if (!cancelled) showError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [setQuota, showError]);

  const handleEpisodeCreated = useCallback(
    (res: EpisodeWithLinks) => {
      setError(null);
      setCreated(res);
      setEpisodes((prev) => [res, ...(prev ?? []).filter((x) => x.episode.id !== res.episode.id)]);
      setQuota((prev) => (prev ? { ...prev, usedThisMonth: prev.usedThisMonth + 1 } : prev));
    },
    [setQuota],
  );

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

  const openCreate = () => {
    setCreated(null);
    setCreateOpen(true);
  };
  const closeCreate = () => {
    setCreateOpen(false);
    setCreated(null);
  };

  const openRotateModal = (target: Target) => {
    setRotateError(null);
    setRotateTarget(target);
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
      setCopied((prev) => (prev === `guest-${target.id}` ? null : prev));
      setRotateTarget(null);
      setRotateNotice(`"${target.name}" 회차의 게스트 링크를 재발급했습니다. 새 링크를 공유해 주세요.`);
    } catch (err) {
      const message = apiErrorMessage(err);
      if (message === null) {
        setRotateTarget(null);
        return;
      }
      setRotateError(message || '게스트 링크를 재발급하지 못했습니다.');
    } finally {
      setRotating(false);
    }
  };

  const maxParticipants = quota?.maxParticipants ?? 4;
  const pending = episodes?.filter((x) => x.episode.takes.length === 0) ?? [];
  const recorded = episodes?.filter((x) => x.episode.takes.length > 0) ?? [];

  const renderRow = ({ episode, hostPath, guestPath }: EpisodeWithLinks) => {
    const takes = episode.takes.length;
    const isCopied = copied === `guest-${episode.id}`;
    const target = { id: episode.id, name: episode.name };
    const copyGuest = () => void copy(`guest-${episode.id}`, full(guestPath));
    const copyButton = (
      <button
        type="button"
        data-testid={`copy-guest-${episode.id}`}
        onClick={copyGuest}
        className={`${ROW_SOFT_BTN} ${
          isCopied
            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
            : 'border-white/[0.08] bg-transparent text-zinc-300 hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-zinc-100'
        }`}
      >
        {isCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
        <span>{isCopied ? '복사됨' : '게스트 링크'}</span>
      </button>
    );

    return (
      <li key={episode.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-5 py-3.5">
        <div className="min-w-[12rem] flex-1">
          <div className="text-sm font-medium break-keep text-zinc-100">{episode.name}</div>
          <div className="mt-0.5 text-xs text-zinc-500">
            <time dateTime={toIsoString(episode.createdAtMs)} title={formatFullDateTime(episode.createdAtMs)}>
              {formatShortDate(episode.createdAtMs)} · {formatRelativeTime(episode.createdAtMs)}
            </time>
            {takes > 0 && <span> · 녹화 {takes}회</span>}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {takes === 0 ? (
            <>
              {copyButton}
              <a href={hostPath} className={ROW_MAIN_BTN}>
                <span>입장</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </>
          ) : (
            <a href={`/${episode.id}/result`} className={ROW_MAIN_BTN}>
              <BarChart3 className="h-3.5 w-3.5" />
              <span>결과 보기</span>
            </a>
          )}
          <DropdownMenu
            label={`${episode.name} 메뉴`}
            triggerTestId={`menu-${episode.id}`}
            trigger={<MoreHorizontal className="h-4 w-4" />}
            triggerClassName={KEBAB_BTN}
          >
            {(close) => (
              <>
                {takes > 0 && (
                  <>
                    <a href={hostPath} role="menuitem" className={menuItemClass}>
                      <LogIn className="h-3.5 w-3.5 text-zinc-400" />
                      <span>진행자로 입장</span>
                    </a>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        copyGuest();
                      }}
                      className={menuItemClass}
                    >
                      <Link2 className="h-3.5 w-3.5 text-zinc-400" />
                      <span>게스트 링크 복사</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`calendar-${episode.id}`}
                  onClick={() => {
                    close();
                    setCalendarTarget(target);
                  }}
                  className={menuItemClass}
                >
                  <CalendarPlus className="h-3.5 w-3.5 text-zinc-400" />
                  <span>{L('캘린더에 추가', 'Add to calendar')}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`rotate-invite-${episode.id}`}
                  onClick={() => {
                    close();
                    openRotateModal(target);
                  }}
                  className={menuItemClass}
                >
                  <RefreshCw className="h-3.5 w-3.5 text-zinc-400" />
                  <span>게스트 링크 재발급</span>
                </button>
                <div className="my-1 h-px bg-white/[0.07]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    void copy(`id-${episode.id}`, episode.id);
                  }}
                  className={menuItemClass}
                >
                  <Hash className="h-3.5 w-3.5 text-zinc-400" />
                  <span className="flex-1">회차 ID 복사</span>
                  <span className="font-mono text-[10px] text-zinc-500">{episode.id}</span>
                </button>
              </>
            )}
          </DropdownMenu>
        </div>
      </li>
    );
  };

  const renderSection = (title: string, items: EpisodeWithLinks[], testId: string) =>
    items.length > 0 && (
      <section className="mt-8" data-testid={testId}>
        <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-500">
          <span>{title}</span>
          <span className="font-mono tabular-nums text-zinc-600">{items.length}</span>
        </h2>
        <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#141418]">
          {items.map(renderRow)}
        </ul>
      </section>
    );

  return (
    <>
      <main className="mx-auto w-full max-w-[820px] flex-1 px-6 py-10">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">회차</h1>
          <button type="button" data-testid="new-episode" onClick={openCreate} className={PRIMARY_BTN}>
            <Plus className="h-3.5 w-3.5" />
            <span>새 회차</span>
          </button>
        </div>

        <FormErrorBanner message={error} className="mt-4 px-3 py-2" />

        {copied?.startsWith('id-') && (
          <p className="mt-4 text-xs text-emerald-300">회차 ID를 복사했습니다.</p>
        )}

        {rotateNotice && (
          <div
            data-testid="rotate-invite-notice"
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200"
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

        {episodes === null ? (
          <div className="mt-8 flex items-center justify-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#141418] px-6 py-12 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>회차 목록을 불러오는 중…</span>
          </div>
        ) : episodes.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#141418] px-6 py-14 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-500">
              <Radio className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-300">아직 만든 회차가 없습니다</p>
            <p className="mt-1 text-xs text-zinc-500">
              진행자는 로그인한 계정으로 바로 입장하고, 게스트는 초대 링크만으로 로그인·설치 없이 참여합니다.
            </p>
            <button type="button" onClick={openCreate} className={`${PRIMARY_BTN} mt-5`}>
              <Plus className="h-3.5 w-3.5" />
              <span>첫 회차 만들기</span>
            </button>
          </div>
        ) : (
          <>
            {renderSection('녹화 전', pending, 'section-pending')}
            {renderSection('녹화 완료', recorded, 'section-recorded')}
          </>
        )}
      </main>

      {/* 새 회차 만들기 → 만들면 같은 창에서 입장 · 게스트 링크를 보여 준다 */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-episode-title"
          data-testid="create-episode-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCreate();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeCreate();
          }}
        >
          <div className="w-full max-w-[520px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#141418] shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <h2 id="create-episode-title" className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                {created ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>회차가 준비되었습니다</span>
                  </>
                ) : (
                  <span>새 회차</span>
                )}
              </h2>
              <button
                type="button"
                aria-label="닫기"
                onClick={closeCreate}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {created ? (
              <div className="space-y-5 p-5">
                <div>
                  <div className="text-sm font-medium text-zinc-100">{created.episode.name}</div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    게스트는 로그인 없이 아래 링크로 입장합니다 (7일 유효 · 최대 {maxParticipants}명)
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div
                      data-testid="guest-link"
                      className="min-w-0 flex-1 truncate rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-300 select-all"
                    >
                      {full(created.guestPath)}
                    </div>
                    <button
                      type="button"
                      onClick={() => void copy('new-guest', full(created.guestPath))}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        copied === 'new-guest'
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/[0.14] bg-[#1C1C22] text-zinc-100 hover:bg-[#26262E]'
                      }`}
                    >
                      {copied === 'new-guest' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied === 'new-guest' ? '복사됨' : '복사'}</span>
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    data-testid="calendar-created"
                    onClick={() => {
                      const target = { id: created.episode.id, name: created.episode.name };
                      closeCreate();
                      setCalendarTarget(target);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-transparent px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.06]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>{L('캘린더에 추가', 'Add to calendar')}</span>
                  </button>
                  <a href={created.hostPath} data-testid="host-link" className={PRIMARY_BTN}>
                    <span>진행자로 바로 입장</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <CreateEpisodeForm
                className="p-5"
                autoFocus
                onCreated={handleEpisodeCreated}
                onUnauthorized={onUnauthorized}
              />
            )}
          </div>
        </div>
      )}

      {/* 캘린더에 추가 */}
      {calendarTarget && (
        <CalendarEventModal
          episode={calendarTarget}
          onClose={() => setCalendarTarget(null)}
          onUnauthorized={(err) => {
            setCalendarTarget(null);
            showError(err);
          }}
        />
      )}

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
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] px-3.5 py-2.5 text-xs font-medium text-zinc-100">
                {rotateTarget.name}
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
    </>
  );
}
