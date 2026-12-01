'use client';
// 오픈베타 신청서 제출 완료 후 승인 대기 상태 카드.
import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, MessageSquare, Mic, RefreshCw, Users } from 'lucide-react';
import {
  formatFullDateTime,
  formatFullDateTimeWithSeconds,
  formatRelativeTime,
  toIsoString,
} from '@/shared/date';
import type { BetaApplication } from '@/shared/types';

export interface BetaPendingCardProps {
  application: BetaApplication;
  onRefresh?: () => Promise<void> | void;
}

export function BetaPendingCard({ application, onRefresh }: BetaPendingCardProps) {
  const [refreshing, setRefreshing] = useState(false);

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

  return (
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
              접수 시각{' '}
              <time
                dateTime={toIsoString(application.createdAtMs)}
                title={formatFullDateTimeWithSeconds(application.createdAtMs)}
              >
                {formatFullDateTime(application.createdAtMs)}
              </time>
              <span className="ml-1.5 font-sans">({formatRelativeTime(application.createdAtMs)})</span>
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
  );
}
