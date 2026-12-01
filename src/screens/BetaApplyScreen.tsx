'use client';
// 로그인 후 미승인(pending/rejected) 유저에게 보이는 오픈베타 신청서 · 승인 대기 화면.
import { useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';
import { BetaApplyForm } from '@/components/beta/BetaApplyForm';
import { BetaPendingCard } from '@/components/beta/BetaPendingCard';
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

export function BetaApplyScreen({
  user,
  application,
  onSubmitted,
  onLogout,
  onRefresh,
}: BetaApplyScreenProps): React.ReactNode {
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  const top = (
    <TopBar
      title="PodRoom"
      subtitle="오픈베타 신청"
      homeHref="/"
      right={
        <>
          <span title={user.email} className="hidden max-w-[220px] truncate text-xs text-zinc-400 sm:inline">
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
        <BetaPendingCard application={application} onRefresh={onRefresh} />
      </div>
    );
  }

  // 3) 베타 신청서 입력 폼
  return (
    <div className="flex min-h-screen flex-col bg-[#09090B]">
      {top}
      <BetaApplyForm onSubmitted={onSubmitted} />
    </div>
  );
}
