'use client';
// 화면 5 — 회차 결과(진행자). KPI 요약 · 참가자×트랙 표 · 서버 합치기(Mac mini 워커) & 웹 스트리밍 다운로드 · CLI fallback.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FolderDown,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Terminal,
  Webhook,
} from 'lucide-react';
import { api } from '@/client/api';
import {
  saveResultFolder,
  supportsDirectoryDownload,
  type FolderDownloadProgress,
} from '@/client/folder-download';
import { Avatar } from '@/components/ui/Avatar';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import {
  formatElapsedKo,
  formatFullDateTimeWithSeconds,
  formatRelativeTime,
  formatShortDateTime,
  getRetentionInfo,
  toIsoString,
} from '@/shared/date';
import { deriveTakeSummary, formatBytes, formatDuration } from '@/shared/summary';
import type { AssembleStatusResponse, EpisodeStatus, Take, TrackKind, TrackStatus } from '@/shared/types';

export interface ResultScreenProps {
  episodeId: string;
  token?: string;
}

const POLL_MS = 4_000;
/** 정지 직후에는 마지막 조각·meta가 아직 올라오는 중이다. 이 시간이 지나도 meta가 없으면 끊김으로 본다 */
const STOP_GRACE_MS = 30_000;
/** 25fps 1프레임. 이 안이면 시각 맞춤이 정상 */
const SKEW_OK_MS = 40;

const KINDS: TrackKind[] = ['mic', 'cam', 'screen'];
const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };

type CellState = 'done' | 'uploading' | 'broken';
const STATE_STYLE: Record<CellState, { text: string; pill: string; dot: string }> = {
  done: {
    text: '완료',
    pill: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  uploading: {
    text: '올리는 중',
    pill: 'border-amber-500/30 bg-amber-500/12 text-amber-300',
    dot: 'bg-amber-400',
  },
  broken: {
    text: '끊김',
    pill: 'border-red-500/30 bg-red-500/12 text-red-300',
    dot: 'bg-red-400',
  },
};
const STATE_RANK: Record<CellState, number> = { done: 0, uploading: 1, broken: 2 };

function trackKind(track: TrackStatus): TrackKind {
  return track.meta?.kind ?? (track.trackId.split('-')[0] as TrackKind);
}

function trackState(track: TrackStatus, take: Take, serverNowMs: number): CellState {
  const chunkCount = track.meta?.chunkCount ?? null;
  if (chunkCount !== null && track.uploadedChunks >= chunkCount) return 'done';
  if (chunkCount === null && take.stoppedAtMs !== null && serverNowMs - take.stoppedAtMs > STOP_GRACE_MS) return 'broken';
  return 'uploading';
}

interface Cell {
  state: CellState;
  pieces: number;
  chunks: number;
  bytes: number;
}

interface Row {
  participantId: string;
  name: string;
  skewMs: number | null;
  cells: Partial<Record<TrackKind, Cell>>;
}

function buildRows(status: EpisodeStatus, take: Take): Row[] {
  const names = new Map(status.participants.map((p) => [p.id, p.displayName]));
  const order = new Map(status.participants.map((p, i) => [p.id, i]));
  const rows = new Map<string, Row>();
  for (const track of status.tracks) {
    if (track.takeId !== take.id) continue;
    let row = rows.get(track.participantId);
    if (!row) {
      row = { participantId: track.participantId, name: names.get(track.participantId) ?? track.participantId, skewMs: null, cells: {} };
      rows.set(track.participantId, row);
    }
    const kind = trackKind(track);
    const state = trackState(track, take, status.serverNowMs);
    const prev = row.cells[kind];
    row.cells[kind] = prev
      ? {
          state: STATE_RANK[state] > STATE_RANK[prev.state] ? state : prev.state,
          pieces: prev.pieces + 1,
          chunks: prev.chunks + track.uploadedChunks,
          bytes: prev.bytes + track.bytes,
        }
      : { state, pieces: 1, chunks: track.uploadedChunks, bytes: track.bytes };
  }
  for (const row of rows.values()) {
    const first = (kind: TrackKind) =>
      status.tracks.find((t) => t.takeId === take.id && t.participantId === row.participantId && t.trackId === `${kind}-01` && t.meta);
    const base = first('mic') ?? first('cam');
    row.skewMs = base?.meta ? base.meta.startedAtMs - take.startAtMs : null;
  }
  return [...rows.values()].sort(
    (a, b) => (order.get(a.participantId) ?? Infinity) - (order.get(b.participantId) ?? Infinity),
  );
}

const fmtBytes = (n: number) => (n > 0 ? formatBytes(n) : '0KB');
const fmtSkew = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(Math.round(ms))}ms`;

export function ResultScreen({ episodeId, token }: ResultScreenProps): React.ReactNode {
  const [status, setStatus] = useState<EpisodeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickedTakeId, setPickedTakeId] = useState<string | null>(null);
  const [assemble, setAssemble] = useState<AssembleStatusResponse | null>(null);
  const [assembleError, setAssembleError] = useState<string | null>(null);
  const [requestingAssemble, setRequestingAssemble] = useState(false);
  const [savingFolder, setSavingFolder] = useState(false);
  const [saveProgress, setSaveProgress] = useState<FolderDownloadProgress | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [canDirDownload, setCanDirDownload] = useState(false);
  const [resendingWebhook, setResendingWebhook] = useState(false);
  const [webhookMessage, setWebhookMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setCanDirDownload(supportsDirectoryDownload());
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = async () => {
      try {
        const next = await api.episodeStatus(episodeId, token || undefined);
        if (cancelled) return;
        setStatus(next);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
      }
      if (!cancelled) timer = setTimeout(load, POLL_MS);
    };
    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, [episodeId, token]);

  const activeTakeId = status?.episode.takes.find((t) => t.id === pickedTakeId)?.id ?? status?.episode.takes.at(-1)?.id ?? null;

  const loadAssemble = useCallback(async (takeId: string) => {
    try {
      const res = await api.assembleStatus(episodeId, takeId);
      setAssemble(res);
      setAssembleError(null);
    } catch (e) {
      setAssembleError(e instanceof Error ? e.message : String(e));
    }
  }, [episodeId]);

  useEffect(() => {
    if (!status || status.role !== 'host' || !activeTakeId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      if (cancelled) return;
      await loadAssemble(activeTakeId);
      if (!cancelled) timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [status?.role, activeTakeId, loadAssemble]);

  const handleRequestAssemble = async (takeId: string) => {
    if (requestingAssemble) return;
    setRequestingAssemble(true);
    setAssembleError(null);
    try {
      const res = await api.requestAssemble(episodeId, { takeId });
      setAssemble(res);
    } catch (e) {
      setAssembleError(e instanceof Error ? e.message : '합치기를 시작하지 못했습니다.');
    } finally {
      setRequestingAssemble(false);
    }
  };

  const handleSaveFolder = async (folderName: string) => {
    if (!assemble || assemble.files.length === 0 || savingFolder) return;
    setSavingFolder(true);
    setSaveProgress(null);
    setSaveMessage(null);
    setAssembleError(null);
    try {
      const result = await saveResultFolder(folderName, assemble.files, (p) => setSaveProgress(p));
      if (result.cancelled) setSaveMessage('폴더 선택이 취소되었습니다.');
      else setSaveMessage(`${result.savedCount}개 파일을 로컬 폴더에 저장했습니다.`);
    } catch (e) {
      setAssembleError(e instanceof Error ? e.message : '폴더 저장에 실패했습니다.');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleResendWebhook = async (takeId: string) => {
    if (resendingWebhook) return;
    setResendingWebhook(true);
    setWebhookMessage(null);
    try {
      const { delivery } = await api.resendAssembleWebhook(episodeId, { takeId });
      setAssemble((prev) =>
        prev
          ? {
              ...prev,
              webhookConfigured: true,
              webhookDeliveries: [delivery, ...(prev.webhookDeliveries ?? [])].slice(0, 5),
            }
          : prev,
      );
      setWebhookMessage(
        delivery.state === 'succeeded'
          ? { ok: true, text: `웹훅을 전송했습니다 (HTTP ${delivery.httpStatus ?? 200}).` }
          : {
              ok: false,
              text: `웹훅 전송 실패${delivery.httpStatus ? ` (HTTP ${delivery.httpStatus})` : ''}: ${delivery.error ?? '알 수 없는 오류'}`,
            },
      );
    } catch (e) {
      setWebhookMessage({
        ok: false,
        text: e instanceof Error ? e.message : '웹훅을 다시 보내지 못했습니다.',
      });
    } finally {
      setResendingWebhook(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('복사하지 못했습니다. 명령을 직접 선택해 복사해 주세요.');
    }
  };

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
  const rows = buildRows(status, take);
  const totalTrackCount = status.tracks.filter((t) => t.takeId === take.id).length;
  const skewOk = summary.maxSkewMs !== null && summary.maxSkewMs <= SKEW_OK_MS;
  const command = `pnpm cli pull ${episodeId}${takes.length > 1 ? ` --take ${take.id}` : ''}`;
  const job = assemble?.job ?? null;
  const readyFiles = assemble?.files ?? [];
  const latestWebhook = assemble?.webhookDeliveries?.[0] ?? null;
  const webhookConfigured = assemble?.webhookConfigured ?? false;
  const retention =
    job?.state === 'succeeded' && job.finishedAtMs !== null && assemble
      ? getRetentionInfo(job.finishedAtMs, assemble.retentionDays)
      : null;
  const assembleElapsed =
    job && job.startedAtMs !== null && job.finishedAtMs !== null
      ? formatElapsedKo(job.finishedAtMs - job.startedAtMs)
      : null;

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

        {/* 멀티 테이크 세그먼트 탭 */}
        {takes.length > 1 && (
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#111114] p-1">
            {takes.map((t, i) => {
              const active = t.id === take.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setPickedTakeId(t.id);
                    setWebhookMessage(null);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#F4F4F6] font-semibold text-[#09090B]'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                  }`}
                >
                  <span>{i + 1}번째 녹화</span>
                  <span className={`font-mono text-[11px] ${active ? 'text-zinc-600' : 'text-zinc-500'}`}>{t.id}</span>
                </button>
              );
            })}
          </div>
        )}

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
                  summary.maxSkewMs === null
                    ? 'text-zinc-500'
                    : skewOk
                      ? 'text-emerald-400'
                      : 'text-amber-300'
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
              {fmtBytes(summary.totalBytes)}
            </div>
            <div className="mt-1.5 text-xs tabular-nums text-zinc-500">
              참가자 {rows.length}명 · 트랙 {totalTrackCount}개
            </div>
          </div>
        </section>

        {/* 서버 합치기 & 웹 결과 다운로드 카드 */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <FolderDown className="h-4 w-4 text-zinc-300" />
                <h2>편집용 결과 폴더 만들기</h2>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Mac mini 미디어 워커가 사람별 <code className="font-mono text-zinc-300">mic.wav</code> ·{' '}
                <code className="font-mono text-zinc-300">cam.mp4</code> ·{' '}
                <code className="font-mono text-zinc-300">manifest.json</code>을 0초 싱크에 맞춰 합칩니다.
                {retention ? (
                  <>
                    {' '}
                    <span title={`만료 예정: ${formatFullDateTimeWithSeconds(retention.expiresAtMs)}`}>
                      {retention.expired
                        ? `보관 기간이 만료되었습니다 (${retention.expiresDateLabel}).`
                        : `${retention.expiresDateLabel}까지 보관 (${retention.remainingLabel}).`}
                    </span>
                  </>
                ) : assemble ? (
                  ` 완성본은 ${assemble.retentionDays}일간 보관됩니다.`
                ) : (
                  ''
                )}
              </p>
            </div>

            {take.stoppedAtMs !== null && (!job || job.state === 'failed') && (
              <button
                type="button"
                data-testid="request-assemble"
                disabled={requestingAssemble}
                onClick={() => void handleRequestAssemble(take.id)}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-50"
              >
                {requestingAssemble ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : job?.state === 'failed' ? (
                  <RefreshCw className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>{job?.state === 'failed' ? '다시 합치기' : '결과 만들기'}</span>
              </button>
            )}
          </div>

          {assembleError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{assembleError}</span>
            </div>
          )}

          {take.stoppedAtMs === null && (
            <p className="mt-4 text-xs text-zinc-500">녹화가 끝난 뒤에 결과 만들기를 시작할 수 있습니다.</p>
          )}

          {job && (job.state === 'queued' || job.state === 'running') && (
            <div
              data-testid="assemble-status"
              className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-3.5"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-300" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-zinc-100">
                  {job.state === 'queued'
                    ? assemble && assemble.queuePosition > 0
                      ? `대기 중 · 앞에 ${assemble.queuePosition}건 처리 중`
                      : '대기 중 · 워커 시작을 기다리고 있습니다'
                    : job.progressText || 'ffmpeg로 합치는 중…'}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                  job {job.id} · 시도 {job.attempt}회
                </div>
              </div>
            </div>
          )}

          {job && job.state === 'failed' && job.error && (
            <div className="mt-4 rounded-xl border border-red-500/25 bg-red-500/8 px-4 py-3 text-xs text-red-200">
              마지막 합치기 실패: {job.error}
            </div>
          )}

          {job && job.state === 'succeeded' && readyFiles.length > 0 && (
            <div data-testid="assemble-done" className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    합치기 완료 · 파일 {readyFiles.length}개 ({fmtBytes(readyFiles.reduce((s, f) => s + f.size, 0))})
                    {assembleElapsed ? ` · 소요 ${assembleElapsed}` : ''}
                  </span>
                </div>
                {canDirDownload && (
                  <button
                    type="button"
                    data-testid="save-folder"
                    disabled={savingFolder}
                    onClick={() => void handleSaveFolder(`${status.episode.name}-${take.id}`)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-50"
                  >
                    {savingFolder ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderDown className="h-3.5 w-3.5" />}
                    <span>{savingFolder ? '저장 중…' : '결과 폴더로 저장'}</span>
                  </button>
                )}
              </div>

              {saveProgress && savingFolder && (
                <div className="rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-2.5 text-xs text-zinc-300">
                  저장 중 ({saveProgress.completedFiles}/{saveProgress.totalFiles}):{' '}
                  <span className="font-mono text-zinc-100">{saveProgress.currentPath}</span> ·{' '}
                  {fmtBytes(saveProgress.receivedBytes)} / {fmtBytes(saveProgress.totalBytes)}
                </div>
              )}
              {saveMessage && <p className="text-xs text-emerald-300">{saveMessage}</p>}

              <div
                data-testid="result-file-list"
                className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090B]"
              >
                {readyFiles.map((file) => (
                  <div key={file.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-zinc-200">{file.path}</div>
                      <div className="font-mono text-[11px] text-zinc-500">{fmtBytes(file.size)}</div>
                    </div>
                    {file.downloadUrl && (
                      <a
                        href={file.downloadUrl}
                        download={file.path.split('/').pop()}
                        data-testid="result-file-link"
                        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/[0.2] hover:bg-white/[0.09]"
                      >
                        <Download className="h-3 w-3" />
                        <span>다운로드</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 완료/실패 시 웹훅 전송 상태 & 수동 재전송 */}
          {job && (job.state === 'succeeded' || job.state === 'failed') && (
            <div
              data-testid="result-webhook-bar"
              className="mt-4 rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <Webhook className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  {latestWebhook ? (
                    <span className="truncate text-zinc-300">
                      {latestWebhook.state === 'succeeded' ? (
                        <>
                          <span className="font-medium text-emerald-300">
                            웹훅 전송 완료 (HTTP {latestWebhook.httpStatus ?? 200})
                          </span>
                          <time
                            dateTime={toIsoString(latestWebhook.createdAtMs)}
                            title={formatFullDateTimeWithSeconds(latestWebhook.createdAtMs)}
                            className="ml-2 font-mono text-[11px] tabular-nums text-zinc-500"
                          >
                            {formatShortDateTime(latestWebhook.createdAtMs)}
                            <span className="ml-1 font-sans">({formatRelativeTime(latestWebhook.createdAtMs)})</span>
                          </time>
                        </>
                      ) : (
                        <>
                          <span className="font-medium text-red-300">
                            웹훅 전송 실패
                            {latestWebhook.httpStatus ? ` (HTTP ${latestWebhook.httpStatus})` : ''}
                          </span>
                          <time
                            dateTime={toIsoString(latestWebhook.createdAtMs)}
                            title={formatFullDateTimeWithSeconds(latestWebhook.createdAtMs)}
                            className="ml-2 font-mono text-[11px] tabular-nums text-zinc-500"
                          >
                            {formatShortDateTime(latestWebhook.createdAtMs)}
                            <span className="ml-1 font-sans">({formatRelativeTime(latestWebhook.createdAtMs)})</span>
                          </time>
                          {latestWebhook.error && (
                            <span className="ml-2 text-zinc-400">{latestWebhook.error}</span>
                          )}
                        </>
                      )}
                    </span>
                  ) : webhookConfigured ? (
                    <span className="text-zinc-400">
                      이 작업의 웹훅 전송 기록이 아직 없습니다. 새 24시간 다운로드 링크로 바로 보낼 수 있습니다.
                    </span>
                  ) : (
                    <span className="text-zinc-400">
                      대시보드에서 웹훅을 등록하면 완료 시 AI 에이전트로 자동 전달할 수 있습니다.
                    </span>
                  )}
                </div>

                {webhookConfigured || latestWebhook ? (
                  <button
                    type="button"
                    data-testid="resend-webhook"
                    disabled={resendingWebhook}
                    onClick={() => void handleResendWebhook(take.id)}
                    className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/[0.2] hover:bg-white/[0.1] disabled:opacity-50"
                  >
                    {resendingWebhook ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Send className="h-3 w-3" />
                    )}
                    <span>{latestWebhook ? '웹훅 다시 보내기' : '웹훅 보내기'}</span>
                  </button>
                ) : (
                  <a
                    href="/dashboard#webhook"
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
                  >
                    <span>웹훅 설정 →</span>
                  </a>
                )}
              </div>

              {webhookMessage && (
                <p
                  data-testid="result-webhook-message"
                  className={`mt-2 text-[11px] ${webhookMessage.ok ? 'text-emerald-300' : 'text-red-300'}`}
                >
                  {webhookMessage.text}
                </p>
              )}
            </div>
          )}
        </section>

        {/* 참가자 × 트랙 테이블 */}
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-100">트랙 현황</h2>
            <span className="text-xs text-zinc-500">재입장 시 같은 종류 트랙은 한 칸에 합산됩니다</span>
          </div>

          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">아직 올라온 트랙이 없습니다.</p>
          ) : (
            <div className="overflow-x-auto">
              <table data-testid="result-table" className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[12px] text-zinc-500">
                    <th className="py-3 pr-4 pl-5 font-medium">참가자</th>
                    <th className="px-4 py-3 font-medium">어긋남</th>
                    {KINDS.map((kind) => (
                      <th key={kind} className="px-4 py-3 font-medium">
                        {KIND_LABEL[kind]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {rows.map((row) => {
                    const rowSkewOk = row.skewMs !== null && Math.abs(row.skewMs) <= SKEW_OK_MS;
                    return (
                      <tr key={row.participantId} className="transition-colors hover:bg-white/[0.02]">
                        <td className="py-4 pr-4 pl-5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={row.name} size="sm" />
                            <span className="font-medium text-zinc-100">{row.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-4 font-mono text-xs tabular-nums">
                          {row.skewMs === null ? (
                            <span className="text-zinc-600">—</span>
                          ) : (
                            <span className={rowSkewOk ? 'text-emerald-400' : 'text-zinc-300'}>{fmtSkew(row.skewMs)}</span>
                          )}
                        </td>
                        {KINDS.map((kind) => {
                          const cell = row.cells[kind];
                          if (!cell) {
                            return (
                              <td key={kind} className="px-4 py-4 text-zinc-600">
                                —
                              </td>
                            );
                          }
                          const st = STATE_STYLE[cell.state];
                          return (
                            <td key={kind} className="px-4 py-4">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.pill}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                                {st.text}
                              </span>
                              <div className="mt-1.5 font-mono text-[11px] tabular-nums text-zinc-500">
                                {cell.pieces > 1 && `${cell.pieces}개 · `}
                                {cell.chunks}조각 · {fmtBytes(cell.bytes)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* CLI 수동 fallback */}
        <details className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-zinc-400 hover:text-zinc-200">
            <Terminal className="h-3.5 w-3.5 text-zinc-500" />
            <span>운영자 로컬 CLI로 직접 받기 (비상 fallback)</span>
          </summary>
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-[#09090B] py-2 pr-2 pl-3.5">
            <span className="select-none font-mono text-sm text-zinc-600" aria-hidden="true">
              $
            </span>
            <code
              data-testid="pull-command"
              className="flex-1 overflow-x-auto whitespace-nowrap font-mono text-[13px] text-zinc-100 select-all"
            >
              {command}
            </code>
            <button
              type="button"
              onClick={() => void copy(command)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                copied
                  ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                  : 'bg-[#F4F4F6] text-[#09090B] hover:bg-white'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? '복사됨' : '복사'}</span>
            </button>
          </div>
        </details>
      </main>
    </div>
  );
}
