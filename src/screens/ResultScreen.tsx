'use client';
// 화면 5 — 회차 결과(진행자). KPI 요약 · 참가자×트랙 표 · 서버 합치기(Mac mini 워커) & 웹 스트리밍 다운로드.
import { useEffect, useState } from 'react';
import { api } from '@/client/api';
import { Activity, AlertTriangle, ArrowLeft, Clock, HardDrive } from 'lucide-react';
import { AssemblePanel } from '@/components/result/AssemblePanel';
import { TakeTabs } from '@/components/result/TakeTabs';
import { TrackMatrix } from '@/components/result/TrackMatrix';
import { TranscriptPanel } from '@/components/result/TranscriptPanel';
import { useAssembleStatus } from '@/components/result/useAssembleStatus';
import { useEpisodeStatus } from '@/components/result/useEpisodeStatus';
import { ValueSurveyCard } from '@/components/survey/ValueSurveyCard';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import { buildTakeRows, deriveTakeSummary, formatBytes, formatDuration } from '@/shared/summary';
import type { TrackKind } from '@/shared/types';

export interface ResultScreenProps {
  episodeId: string;
  token?: string;
}

/** 25fps 1프레임. 이 안이면 시각 맞춤이 정상 */
const SKEW_OK_MS = 40;
const KINDS: TrackKind[] = ['mic', 'cam', 'screen'];

export function ResultScreen({ episodeId, token }: ResultScreenProps): React.ReactNode {
  const { status, error } = useEpisodeStatus(episodeId, token);
  const [pickedTakeId, setPickedTakeId] = useState<string | null>(null);
  // 가치 설문: 로그인한 진행자가 아직 답하지 않았을 때만. 조회에 실패하면 띄우지 않는다
  const [valueSurveyPending, setValueSurveyPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.me().then(
      (me) => {
        if (!cancelled) setValueSurveyPending(me.user !== null && !me.answeredSurveys.includes('value'));
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedTakeId =
    status?.episode.takes.find((t) => t.id === pickedTakeId)?.id ?? status?.episode.takes.at(-1)?.id ?? null;

  const {
    assemble,
    assembleError,
    incompleteModal,
    closeIncompleteModal,
    requestingAssemble,
    savingFolder,
    saveProgress,
    saveMessage,
    canDirDownload,
    resendingWebhook,
    webhookMessage,
    handleRequestAssemble,
    handleSaveFolder,
    handleResendWebhook,
  } = useAssembleStatus(episodeId, selectedTakeId, status?.role === 'host');

  const top = (
    <TopBar
      title={status?.episode.name ?? '회차 결과'}
      subtitle="결과"
      role="host"
      homeHref="/dashboard"
      right={
        <>
          {status && status.role === 'host' && (
            <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              실시간 갱신
            </span>
          )}
          <a
            href="/dashboard"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>대시보드</span>
          </a>
        </>
      }
    />
  );

  if (!status) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        {error ? (
          <StateMessage kind="error" title="결과를 열 수 없습니다" body={error} />
        ) : (
          <StateMessage kind="loading" title="회차 결과를 불러오는 중" body="트랙 업로드 현황을 확인하고 있습니다." />
        )}
      </div>
    );
  }

  if (status.role !== 'host') {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        <StateMessage kind="error" title="진행자 계정으로 열어 주세요" body="회차 결과는 회차를 만든 진행자만 볼 수 있습니다." />
      </div>
    );
  }

  const takes = status.episode.takes;
  if (takes.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        <StateMessage
          kind="empty"
          title="아직 녹화가 없습니다"
          body="녹화실에서 녹화를 시작하면 참가자별 원본 트랙이 이곳에 쌓입니다."
        />
      </div>
    );
  }

  const take = takes.find((t) => t.id === pickedTakeId) ?? takes[takes.length - 1];
  const summary = deriveTakeSummary(take, status.tracks);
  const rows = buildTakeRows(status, take);
  const totalTrackCount = status.tracks.filter((t) => t.takeId === take.id).length;
  const skewOk = summary.maxSkewMs !== null && summary.maxSkewMs <= SKEW_OK_MS;
  const hasIncompleteRows = rows.some((row) => KINDS.some((kind) => row.cells[kind] && row.cells[kind]!.state !== 'done'));

  return (
    <div className="flex min-h-screen flex-col">
      {top}

      <main className="mx-auto w-full max-w-[980px] flex-1 space-y-7 px-6 py-10">
        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>새로 불러오지 못했습니다: {error}</span>
          </div>
        )}

        <TakeTabs takes={takes} selectedTakeId={take.id} onSelect={setPickedTakeId} />

        {/* 3열 KPI 스탯 카드 */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>녹화 길이</span>
              <Clock className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tabular-nums tracking-tight text-zinc-100">
              {summary.durationMs === null ? '녹화 중' : formatDuration(summary.durationMs)}
            </div>
            <div className="mt-1.5 text-xs text-zinc-500">
              {summary.durationMs === null ? '현재 녹화가 진행 중입니다' : `테이크 ${take.id} 완료`}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>최대 시작 어긋남</span>
              <Activity className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${
                  summary.maxSkewMs === null ? 'text-zinc-500' : skewOk ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {summary.maxSkewMs === null ? '—' : `${Math.round(summary.maxSkewMs)}ms`}
              </span>
              {summary.maxSkewMs !== null && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    skewOk
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/30 bg-amber-500/12 text-amber-300'
                  }`}
                >
                  {skewOk ? '정상' : '자동 보정'}
                </span>
              )}
            </div>
            <div className="mt-1.5 text-xs text-zinc-500">목표 ≤{SKEW_OK_MS}ms · 합치기 시 0초 자동 정렬</div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>전체 용량</span>
              <HardDrive className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tabular-nums tracking-tight text-zinc-100">
              {formatBytes(summary.totalBytes)}
            </div>
            <div className="mt-1.5 text-xs tabular-nums text-zinc-500">
              참가자 {rows.length}명 · 트랙 {totalTrackCount}개
            </div>
          </div>
        </section>

        <TranscriptPanel episodeId={episodeId} takeId={take.id} episodeName={status.episode.name} />

        <AssemblePanel
          episodeName={status.episode.name}
          take={take}
          hasIncompleteRows={hasIncompleteRows}
          assemble={assemble}
          assembleError={assembleError}
          incompleteModal={incompleteModal}
          onCloseIncompleteModal={closeIncompleteModal}
          requestingAssemble={requestingAssemble}
          savingFolder={savingFolder}
          saveProgress={saveProgress}
          saveMessage={saveMessage}
          canDirDownload={canDirDownload}
          resendingWebhook={resendingWebhook}
          webhookMessage={webhookMessage}
          onRequestAssemble={handleRequestAssemble}
          onSaveFolder={handleSaveFolder}
          onResendWebhook={handleResendWebhook}
        />

        {valueSurveyPending && assemble?.job?.state === 'succeeded' && (
          <ValueSurveyCard onDone={() => setValueSurveyPending(false)} />
        )}

        <TrackMatrix status={status} take={take} />
      </main>
    </div>
  );
}
