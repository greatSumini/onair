'use client';
// 운영자 전용 어드민 화면(/admin) — 베타 신청 목록 승인/거절 · 최근 합치기 작업 큐 상태 조회.
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  RefreshCw,
  Shield,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { ApiCallError, api } from '@/client/api';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import {
  formatElapsedKo,
  formatFullDateTime,
  formatFullDateTimeWithSeconds,
  formatRelativeTime,
  formatShortDateTime,
  toIsoString,
} from '@/shared/date';
import type { AdminApplicationsResponse, AssembleJobState, UserStatus } from '@/shared/types';

function UserStatusBadge({ status }: { status: UserStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        <span>승인</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/25 bg-red-500/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-red-300">
        <XCircle className="h-3 w-3" />
        <span>거절</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-amber-300">
      <Clock className="h-3 w-3" />
      <span>대기</span>
    </span>
  );
}

function JobStateBadge({ state }: { state: AssembleJobState }) {
  if (state === 'succeeded') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        <span>succeeded</span>
      </span>
    );
  }
  if (state === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/25 bg-red-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-red-300">
        <XCircle className="h-3 w-3" />
        <span>failed</span>
      </span>
    );
  }
  if (state === 'running') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-sky-300">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>running</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-zinc-300">
      <Clock className="h-3 w-3" />
      <span>queued</span>
    </span>
  );
}

export function AdminScreen(): React.ReactNode {
  const [data, setData] = useState<AdminApplicationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deniedStatus, setDeniedStatus] = useState<401 | 403 | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ userId: string; action: 'approve' | 'reject' } | null>(null);

  const fetchAdminData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
      setActionError(null);
    } else {
      setLoading(true);
      setLoadError(null);
      setDeniedStatus(null);
    }
    try {
      const res = await api.listAdminApplications();
      setData(res);
      setDeniedStatus(null);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiCallError && (err.status === 401 || err.status === 403)) {
        setDeniedStatus(err.status);
        setData(null);
      } else {
        const message = err instanceof Error ? err.message : '어드민 데이터를 불러오지 못했습니다.';
        if (isRefresh) {
          setActionError(message);
        } else {
          setLoadError(message);
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchAdminData(false);
  }, [fetchAdminData]);

  const handleDecide = async (userId: string, action: 'approve' | 'reject') => {
    if (deciding !== null) return;
    setDeciding({ userId, action });
    setActionError(null);
    try {
      const res = await api.decideApplication(userId, { action });
      setData((prev) =>
        prev
          ? {
              ...prev,
              applications: prev.applications.map((row) =>
                row.user.id === res.user.id ? { ...row, user: res.user } : row,
              ),
            }
          : prev,
      );
      if (res.approvalEmail && !res.approvalEmail.sent) {
        setActionError(`승인은 됐지만 안내 메일을 보내지 못했습니다: ${res.approvalEmail.reason ?? '알 수 없는 오류'}`);
      }
    } catch (err) {
      if (err instanceof ApiCallError && (err.status === 401 || err.status === 403)) {
        setDeniedStatus(err.status);
        setData(null);
        return;
      }
      setActionError(err instanceof Error ? err.message : '상태를 변경하지 못했습니다.');
    } finally {
      setDeciding(null);
    }
  };

  const top = (
    <TopBar
      title="OnAir"
      subtitle="운영자 어드민"
      homeHref="/dashboard"
      right={
        <button
          type="button"
          onClick={() => void fetchAdminData(true)}
          disabled={loading || refreshing}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>새로고침</span>
        </button>
      }
    />
  );

  // 1) 초기 로딩
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        {top}
        <StateMessage kind="loading" title="어드민 정보를 불러오는 중…" />
      </div>
    );
  }

  // 2) 401 / 403 접근 불가
  if (deniedStatus !== null) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        {top}
        <StateMessage
          kind="error"
          title="운영자만 접근할 수 있습니다"
          body={
            deniedStatus === 401
              ? '운영자 계정으로 먼저 로그인해 주세요.'
              : '현재 로그인한 계정에는 어드민 권한이 없습니다.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {deniedStatus === 401 ? (
                <a
                  href="/api/auth/google"
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
                >
                  Google로 로그인
                </a>
              ) : (
                <a
                  href="/dashboard"
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
                >
                  대시보드로 돌아가기
                </a>
              )}
              <a
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-white/[0.1] bg-transparent px-4 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.05]"
              >
                홈으로
              </a>
            </div>
          }
        />
      </div>
    );
  }

  // 3) 일반 로드 오류
  if (loadError || data === null) {
    return (
      <div className="flex min-h-screen flex-col bg-[#09090B]">
        {top}
        <StateMessage
          kind="error"
          title="데이터를 불러오지 못했습니다"
          body={loadError ?? '알 수 없는 오류가 발생했습니다.'}
          action={
            <button
              type="button"
              onClick={() => void fetchAdminData(false)}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
            >
              다시 시도
            </button>
          }
        />
      </div>
    );
  }

  const pendingCount = data.applications.filter((row) => row.user.status === 'pending').length;
  const approvedCount = data.applications.filter((row) => row.user.status === 'approved').length;
  const rejectedCount = data.applications.filter((row) => row.user.status === 'rejected').length;

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B]">
      {top}

      <main className="mx-auto w-full max-w-[1160px] flex-1 space-y-10 px-6 py-10">
        {actionError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* 섹션 1 — 베타 신청 및 유저 목록 */}
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-zinc-100">베타 신청 및 유저 목록</h1>
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                  {data.applications.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                승인하면 해당 유저는 즉시 대시보드에서 회차를 만들고 게스트를 초대할 수 있습니다.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
              <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-amber-300">
                대기 {pendingCount}
              </span>
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
                승인 {approvedCount}
              </span>
              <span className="rounded-full border border-red-500/25 bg-red-500/10 px-2.5 py-0.5 text-red-300">
                거절 {rejectedCount}
              </span>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418]">
            {data.applications.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-500">
                  <Users className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-zinc-300">가입된 유저가 아직 없습니다</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[12px] font-medium text-zinc-500">
                      <th className="py-3 pr-4 pl-5 font-medium">상태</th>
                      <th className="px-4 py-3 font-medium">유저</th>
                      <th className="px-4 py-3 font-medium">채널명</th>
                      <th className="px-4 py-3 font-medium">인원 · 빈도</th>
                      <th className="px-4 py-3 font-medium">메모</th>
                      <th className="py-3 pr-5 pl-4 text-right font-medium">결정</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-sm">
                    {data.applications.map((row) => {
                      const isRowBusy = deciding?.userId === row.user.id;
                      const isApproving = isRowBusy && deciding?.action === 'approve';
                      const isRejecting = isRowBusy && deciding?.action === 'reject';
                      return (
                        <tr key={row.user.id} className="align-top transition-colors hover:bg-white/[0.02]">
                          <td className="py-4 pr-4 pl-5">
                            <UserStatusBadge status={row.user.status} />
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-zinc-100">{row.user.name || '(이름 없음)'}</span>
                              {row.user.isAdmin && (
                                <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                  <Shield className="h-2.5 w-2.5" />
                                  운영자
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-zinc-400">{row.user.email}</div>
                            <div className="mt-1 font-mono text-[11px] tabular-nums text-zinc-500">
                              가입{' '}
                              <time dateTime={toIsoString(row.user.createdAtMs)} title={formatFullDateTime(row.user.createdAtMs)}>
                                {formatShortDateTime(row.user.createdAtMs)}
                              </time>
                              <span className="ml-1 font-sans">({formatRelativeTime(row.user.createdAtMs)})</span>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            {row.application ? (
                              <div>
                                <div className="font-medium text-zinc-200">{row.application.channelName}</div>
                                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                                  신청{' '}
                                  <time
                                    dateTime={toIsoString(row.application.createdAtMs)}
                                    title={formatFullDateTime(row.application.createdAtMs)}
                                  >
                                    {formatShortDateTime(row.application.createdAtMs)}
                                  </time>
                                  <span className="ml-1 font-sans">({formatRelativeTime(row.application.createdAtMs)})</span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-500">신청서 미제출</span>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            {row.application ? (
                              <div className="flex flex-col gap-0.5 text-xs">
                                <span className="font-mono tabular-nums text-zinc-200">
                                  {row.application.peopleCount}명
                                </span>
                                <span className="text-zinc-400">{row.application.frequency}</span>
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-600">-</span>
                            )}
                          </td>
                          <td className="max-w-[260px] px-4 py-4 text-xs leading-relaxed text-zinc-300">
                            {row.application?.note ? (
                              <p className="whitespace-pre-wrap">{row.application.note}</p>
                            ) : (
                              <span className="text-zinc-600">-</span>
                            )}
                          </td>
                          <td className="py-4 pr-5 pl-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                data-testid={`approve-${row.user.id}`}
                                disabled={deciding !== null || row.user.status === 'approved'}
                                onClick={() => void handleDecide(row.user.id, 'approve')}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-2.5 text-xs font-medium whitespace-nowrap text-emerald-300 transition-colors hover:border-emerald-500/45 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                {isApproving ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                <span>승인</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`reject-${row.user.id}`}
                                disabled={deciding !== null || row.user.status === 'rejected'}
                                onClick={() => void handleDecide(row.user.id, 'reject')}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 text-xs font-medium whitespace-nowrap text-red-300 transition-colors hover:border-red-500/40 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                {isRejecting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <X className="h-3.5 w-3.5" />
                                )}
                                <span>거절</span>
                              </button>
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

        {/* 섹션 2 — 최근 합치기 작업 큐 */}
        <section>
          <div className="mb-4 flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">최근 합치기 작업 큐</h2>
            <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
              {data.recentJobs.length}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418]">
            {data.recentJobs.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-500">
                  <Cpu className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-zinc-300">최근 합치기 작업이 없습니다</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[12px] font-medium text-zinc-500">
                      <th className="py-3 pr-4 pl-5 font-medium">job ID</th>
                      <th className="px-4 py-3 font-medium">회차 / take</th>
                      <th className="px-4 py-3 font-medium">상태</th>
                      <th className="px-4 py-3 font-medium">시도</th>
                      <th className="px-4 py-3 font-medium">진행 문구</th>
                      <th className="py-3 pr-5 pl-4 font-medium">오류 메시지</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    {data.recentJobs.map((job) => (
                      <tr key={job.id} className="align-top transition-colors hover:bg-white/[0.02]">
                        <td className="py-3.5 pr-4 pl-5 font-mono text-zinc-300">
                          <div className="max-w-[160px] truncate" title={job.id}>
                            {job.id}
                          </div>
                          <div className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
                            <time dateTime={toIsoString(job.createdAtMs)} title={formatFullDateTimeWithSeconds(job.createdAtMs)}>
                              {formatShortDateTime(job.createdAtMs)}
                            </time>
                            <span className="ml-1 font-sans">({formatRelativeTime(job.createdAtMs)})</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono whitespace-nowrap">
                          <a
                            href={`/${job.episodeId}/result`}
                            className="text-zinc-200 underline-offset-4 hover:text-white hover:underline"
                          >
                            {job.episodeId}
                          </a>
                          <span className="mx-1 text-zinc-600">/</span>
                          <span className="text-zinc-400">{job.takeId}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <JobStateBadge state={job.state} />
                        </td>
                        <td className="px-4 py-3.5 font-mono tabular-nums whitespace-nowrap text-zinc-300">
                          <div>{job.attempt}회</div>
                          {job.startedAtMs !== null && job.finishedAtMs !== null && (
                            <div className="mt-0.5 font-sans text-[11px] text-zinc-500">
                              소요 {formatElapsedKo(job.finishedAtMs - job.startedAtMs)}
                            </div>
                          )}
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5 leading-relaxed text-zinc-300">
                          {job.progressText || <span className="text-zinc-600">-</span>}
                        </td>
                        <td className="max-w-[280px] py-3.5 pr-5 pl-4 leading-relaxed">
                          {job.error ? (
                            <span className="break-words text-red-300">{job.error}</span>
                          ) : (
                            <span className="text-zinc-600">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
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
