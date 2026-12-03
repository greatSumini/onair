'use client';
// 진행자 화면 껍데기 — 계정 확인(로딩 · 오류 · 미로그인 · 차단 · 온보딩 설문)과 상단 바(회차 · 연동 설정 탭, 월 사용량, 계정 메뉴).
// /dashboard와 /dashboard/settings가 같이 쓴다.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, LogIn, LogOut, Shield } from 'lucide-react';
import { identifyUser, resetAnalyticsUser } from '@/client/analytics';
import { ApiCallError, api } from '@/client/api';
import { pick, useEnglish } from '@/client/display-lang';
import { OnboardingSurvey } from '@/components/survey/OnboardingSurvey';
import { Avatar } from '@/components/ui/Avatar';
import { DropdownMenu, menuItemClass } from '@/components/ui/DropdownMenu';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import type { MeResponse, User } from '@/shared/types';

export type QuotaInfo = NonNullable<MeResponse['quota']>;

export interface HostContext {
  user: User;
  quota: QuotaInfo | null;
  setQuota: (update: (prev: QuotaInfo | null) => QuotaInfo | null) => void;
  /** API가 401을 돌려주면 부른다 — 로그인 화면으로 돌아간다 */
  onUnauthorized: () => void;
  /** 401이면 로그인 화면, 아니면 메시지를 돌려준다 */
  apiErrorMessage: (err: unknown) => string | null;
}

export type HostTab = 'episodes' | 'settings';

const LOGGED_OUT: MeResponse = { user: null, quota: null, answeredSurveys: [], devLoginEnabled: false };

export function HostShell({ tab, children }: { tab: HostTab; children: (ctx: HostContext) => ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [meLoading, setMeLoading] = useState(true);
  const [meError, setMeError] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const L = pick(useEnglish());

  const loadMe = useCallback(async () => {
    setMeError(null);
    try {
      const res = await api.me();
      setMe(res);
      if (res.user) identifyUser(res.user.id);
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

  const onUnauthorized = useCallback(() => {
    setQuota(null);
    setMe((prev) => (prev ? { ...prev, user: null, quota: null, answeredSurveys: [] } : LOGGED_OUT));
  }, []);

  const apiErrorMessage = useCallback(
    (err: unknown) => {
      if (err instanceof ApiCallError && err.status === 401) {
        onUnauthorized();
        return null;
      }
      return err instanceof Error ? err.message : '알 수 없는 오류가 났습니다.';
    },
    [onUnauthorized],
  );

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await api.logout();
      resetAnalyticsUser();
      onUnauthorized();
    } catch (err) {
      setLogoutError(err instanceof Error ? err.message : '로그아웃하지 못했습니다.');
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut, onUnauthorized]);

  const bare = (body: ReactNode) => (
    <div className="flex min-h-screen flex-col bg-[#09090B]">
      <TopBar title="OnAir" subtitle="진행자 대시보드" homeHref="/" />
      {body}
    </div>
  );

  // 1) 세션 확인 로딩 중
  if (meLoading) return bare(<StateMessage kind="loading" title="계정 정보를 확인하는 중…" />);

  // 2) 세션 조회 오류
  if (meError) {
    return bare(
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
      />,
    );
  }

  // 3) 미로그인 상태
  if (!me || me.user === null) {
    return bare(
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
      </main>,
    );
  }

  // 4) 운영자가 차단한 계정
  if (me.user.status !== 'approved') {
    return bare(
      <StateMessage
        kind="error"
        title="이용이 제한된 계정입니다"
        body="운영 기준에 따라 이 계정의 OnAir 사용이 제한되었습니다. 문의는 support@onair.so로 보내 주세요."
        action={
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-transparent px-4 text-xs font-medium text-zinc-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-45"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>다른 계정으로 로그인</span>
          </button>
        }
      />,
    );
  }

  // 5) 가입 직후 한 번: 온보딩 설문 (답하거나 건너뛰면 다시 안 보인다)
  if (!me.answeredSurveys.includes('onboarding')) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        <TopBar title="OnAir" subtitle="진행자 대시보드" role="host" homeHref="/" />
        <OnboardingSurvey
          userName={me.user.name}
          onDone={() =>
            setMe((prev) => (prev ? { ...prev, answeredSurveys: [...prev.answeredSurveys, 'onboarding'] } : prev))
          }
        />
      </div>
    );
  }

  // 6) 진행자 화면
  const user = me.user;
  const quotaReached = quota !== null && quota.usedThisMonth >= quota.monthlyLimit;
  const tabClass = (active: boolean) =>
    `inline-flex h-8 items-center rounded-lg px-2.5 whitespace-nowrap text-[13px] font-medium transition-colors ${
      active ? 'bg-white/[0.07] text-zinc-100' : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B]">
      <TopBar
        title="OnAir"
        homeHref="/"
        nav={
          <>
            <a href="/dashboard" data-testid="tab-episodes" className={tabClass(tab === 'episodes')}>
              {L('회차', 'Sessions')}
            </a>
            <a href="/dashboard/settings" data-testid="tab-settings" className={tabClass(tab === 'settings')}>
              {L('연동 설정', 'Integrations')}
            </a>
          </>
        }
        right={
          <>
            {quota && (
              <span
                title="이번 달에 만든 회차 수 / 월 한도"
                className={`inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-[11px] font-medium tabular-nums ${
                  quotaReached
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-white/[0.09] bg-white/[0.04] text-zinc-300'
                }`}
              >
                <span className="hidden sm:inline">이번 달&nbsp;</span>
                {quota.usedThisMonth}/{quota.monthlyLimit}회
              </span>
            )}
            <DropdownMenu
              label="계정 메뉴"
              triggerTestId="account-menu"
              trigger={<Avatar name={user.name || user.email} size="sm" />}
              triggerClassName="inline-flex rounded-full transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              width="w-60"
            >
              {(close) => (
                <>
                  <div className="border-b border-white/[0.07] px-2.5 pt-1.5 pb-2.5">
                    {user.name && <div className="truncate text-xs font-medium text-zinc-100">{user.name}</div>}
                    <div className="truncate text-[11px] text-zinc-500">{user.email}</div>
                  </div>
                  <div className="pt-1">
                    {user.isAdmin && (
                      <a href="/admin" role="menuitem" className={menuItemClass}>
                        <Shield className="h-3.5 w-3.5 text-amber-400" />
                        <span>어드민</span>
                      </a>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={loggingOut}
                      onClick={() => {
                        close();
                        void handleLogout();
                      }}
                      className={`${menuItemClass} disabled:opacity-45`}
                    >
                      <LogOut className="h-3.5 w-3.5 text-zinc-400" />
                      <span>로그아웃</span>
                    </button>
                  </div>
                </>
              )}
            </DropdownMenu>
          </>
        }
      />
      {logoutError && (
        <div className="mx-auto mt-4 w-full max-w-[820px] px-6 text-xs text-red-300">{logoutError}</div>
      )}
      {children({ user, quota, setQuota, onUnauthorized, apiErrorMessage })}
    </div>
  );
}
