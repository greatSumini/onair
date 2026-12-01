'use client';
// 로그인 후 미승인(pending/rejected) 유저에게 보이는 오픈베타 신청서 · 승인 대기 화면.
import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  MessageSquare,
  Mic,
  RefreshCw,
  Users,
} from 'lucide-react';
import { api } from '@/client/api';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import type { BetaApplication, User } from '@/shared/types';

export interface BetaApplyScreenProps {
  user: User;
  application: BetaApplication | null;
  onSubmitted: (application: BetaApplication) => void;
  onLogout: () => Promise<void>;
  onRefresh?: () => Promise<void> | void;
}

const PEOPLE_OPTIONS = [2, 3, 4, 5, 6] as const;
const FREQUENCY_OPTIONS = ['주 1회', '격주', '월 1~2회', '수시'] as const;

function formatDateTime(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

export function BetaApplyScreen({
  user,
  application,
  onSubmitted,
  onLogout,
  onRefresh,
}: BetaApplyScreenProps): React.ReactNode {
  const [channelName, setChannelName] = useState('');
  const [peopleCount, setPeopleCount] = useState<number>(3);
  const [frequency, setFrequency] = useState<string>(FREQUENCY_OPTIONS[0]);
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleRefreshClick = async () => {
    if (refreshing) return;
    if (!onRefresh) {
      window.location.reload();
      return;
    }
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedChannel = channelName.trim();
    if (!trimmedChannel || trimmedChannel.length > 80 || submitting) {
      if (!trimmedChannel) setError('채널 또는 팟캐스트 이름을 입력해 주세요.');
      return;
    }
    const trimmedNote = note.trim();
    if (trimmedNote.length > 500) {
      setError('메모는 500자 이내로 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.applyBeta({
        channelName: trimmedChannel,
        peopleCount,
        frequency,
        note: trimmedNote || undefined,
        website,
      });
      onSubmitted(res.application);
    } catch (err) {
      setError(err instanceof Error ? err.message : '신청서를 제출하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const top = (
    <TopBar
      title="podroom.now"
      subtitle="오픈베타 신청"
      homeHref="/"
      right={
        <>
          <span
            title={user.email}
            className="hidden max-w-[220px] truncate text-xs text-zinc-400 sm:inline"
          >
            {user.email}
          </span>
          <button
            type="button"
            onClick={() => void handleLogoutClick()}
            disabled={loggingOut}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loggingOut ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
            <span>로그아웃</span>
          </button>
        </>
      }
    />
  );

  // 1) 운영자에 의해 거절/보류된 계정
  if (user.status === 'rejected') {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        {top}
        <StateMessage
          kind="error"
          title="오픈베타 참여가 보류되었습니다"
          body="현재 오픈베타 정원 및 운영 기준으로 신청이 승인되지 않았습니다. 추후 모집이 열리면 다시 안내드리겠습니다."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <a
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-semibold text-zinc-100 transition-colors hover:border-white/[0.2] hover:bg-white/[0.11]"
              >
                홈으로 돌아가기
              </a>
              <button
                type="button"
                onClick={() => void handleLogoutClick()}
                disabled={loggingOut}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-transparent px-4 text-xs font-medium text-zinc-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-45"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>다른 계정으로 로그인</span>
              </button>
            </div>
          }
        />
      </div>
    );
  }

  // 2) 베타 신청서 제출 완료 → 승인 대기 상태
  if (application !== null) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        {top}
        <main className="flex flex-1 items-center justify-center px-6 py-12">
          <div
            data-testid="beta-pending"
            className="w-full max-w-[520px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418] shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
          >
            <div className="border-b border-white/[0.07] p-7">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>승인 대기 중</span>
                </span>
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-100">베타 신청이 접수되었습니다</h1>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                승인 후 이 페이지를 새로고침하면 바로 회차를 만들 수 있습니다
              </p>
            </div>

            <div className="space-y-3.5 p-7">
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <dl className="divide-y divide-white/[0.06] text-sm">
                  <div className="flex items-start justify-between gap-4 pb-3">
                    <dt className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                      <Mic className="h-3.5 w-3.5" />
                      <span>채널명</span>
                    </dt>
                    <dd className="text-right font-medium text-zinc-100">{application.channelName}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                      <Users className="h-3.5 w-3.5" />
                      <span>평균 녹화 인원</span>
                    </dt>
                    <dd className="font-mono text-xs tabular-nums text-zinc-200">{application.peopleCount}명</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>녹화 빈도</span>
                    </dt>
                    <dd className="text-xs font-medium text-zinc-200">{application.frequency}</dd>
                  </div>
                  {application.note && (
                    <div className="flex items-start justify-between gap-4 pt-3">
                      <dt className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>메모</span>
                      </dt>
                      <dd className="max-w-[300px] text-right text-xs leading-relaxed whitespace-pre-wrap text-zinc-300">
                        {application.note}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                  접수 시각 {formatDateTime(application.createdAtMs)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRefreshClick()}
                  disabled={refreshing}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? '확인 중…' : '상태 새로고침'}</span>
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 3) 베타 신청서 입력 폼
  return (
    <div className="flex min-h-screen flex-col bg-[#09090B]">
      {top}
      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-6 py-12">
        <div className="mb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
            OPEN BETA
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-100">오픈베타 신청</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
            간단한 녹화 정보를 남겨주시면 확인 후 승인해 드립니다. 승인되면 바로 회차를 만들고 게스트를 초대할 수 있습니다.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="relative rounded-2xl border border-white/[0.08] bg-[#141418] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.45)] sm:p-7"
        >
          {/* 봇 차단용 숨김 필드 (honeypot) */}
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            aria-hidden="true"
            autoComplete="off"
            className="sr-only"
          />

          <div className="space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="beta-channel" className="text-xs font-medium text-zinc-300">
                  채널 / 팟캐스트 이름 <span className="text-zinc-500">*</span>
                </label>
                <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                  {channelName.length}/80
                </span>
              </div>
              <input
                id="beta-channel"
                data-testid="beta-channel"
                type="text"
                required
                minLength={1}
                maxLength={80}
                placeholder="예: 바이브마피아 팟캐스트"
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="beta-people" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  평균 녹화 인원
                </label>
                <select
                  id="beta-people"
                  data-testid="beta-people"
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(Number(e.target.value))}
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 text-sm text-zinc-100 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
                >
                  {PEOPLE_OPTIONS.map((count) => (
                    <option key={count} value={count}>
                      {count}명
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="beta-frequency" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  녹화 빈도
                </label>
                <select
                  id="beta-frequency"
                  data-testid="beta-frequency"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 text-sm text-zinc-100 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
                >
                  {FREQUENCY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="beta-note" className="text-xs font-medium text-zinc-300">
                  메모 / 용도 <span className="text-zinc-500">(선택)</span>
                </label>
                <span className="font-mono text-[11px] tabular-nums text-zinc-500">{note.length}/500</span>
              </div>
              <textarea
                id="beta-note"
                data-testid="beta-note"
                rows={3}
                maxLength={500}
                placeholder="진행 방식이나 녹화 환경, 기대하는 점 등을 자유롭게 적어 주세요."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              data-testid="beta-submit"
              disabled={!channelName.trim() || submitting}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.2)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>제출하는 중…</span>
                </>
              ) : (
                <>
                  <span>베타 신청 제출</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
