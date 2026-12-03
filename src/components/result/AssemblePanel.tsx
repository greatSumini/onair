'use client';
// 결과 화면의 서버 합치기(자동 대기 안내 포함) · 결과 다운로드 · 폴더 저장 · 웹훅 재전송 · 강제 합치기 확인 모달 카드.
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderDown,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Webhook,
  X,
} from 'lucide-react';
import type { FolderDownloadProgress } from '@/client/folder-download';
import {
  formatElapsedKo,
  formatFullDateTimeWithSeconds,
  formatRelativeTime,
  formatShortDateTime,
  getRetentionInfo,
  toIsoString,
} from '@/shared/date';
import { formatBytes } from '@/shared/summary';
import type { AssembleStatusResponse, IncompleteTrackReason, Take, TrackKind } from '@/shared/types';
import type { IncompleteModalState, WebhookMessage } from './useAssembleStatus';

export interface AssemblePanelProps {
  episodeName: string;
  take: Take;
  hasIncompleteRows: boolean;
  assemble: AssembleStatusResponse | null;
  assembleError: string | null;
  incompleteModal: IncompleteModalState | null;
  onCloseIncompleteModal: () => void;
  requestingAssemble: boolean;
  savingFolder: boolean;
  saveProgress: FolderDownloadProgress | null;
  saveMessage: string | null;
  canDirDownload: boolean;
  resendingWebhook: boolean;
  webhookMessage: WebhookMessage | null;
  onRequestAssemble: (takeId: string, force?: boolean) => Promise<void>;
  onSaveFolder: (takeId: string, folderName: string) => Promise<void>;
  onResendWebhook: (takeId: string) => Promise<void>;
}

const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };
const INCOMPLETE_REASON_LABEL: Record<IncompleteTrackReason, string> = {
  'meta-missing': '메타 정보 미도착',
  'not-ended': '녹화 종료 미확인',
  'chunks-missing': '일부 조각 업로드 중',
  'track-missing': '트랙 없음',
};

export function AssemblePanel({
  episodeName,
  take,
  hasIncompleteRows,
  assemble,
  assembleError,
  incompleteModal,
  onCloseIncompleteModal,
  requestingAssemble,
  savingFolder,
  saveProgress,
  saveMessage,
  canDirDownload,
  resendingWebhook,
  webhookMessage,
  onRequestAssemble,
  onSaveFolder,
  onResendWebhook,
}: AssemblePanelProps): React.ReactNode {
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
    <>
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
              onClick={() => void onRequestAssemble(take.id)}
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

          {take.stoppedAtMs !== null && job?.state === 'succeeded' && (
            <button
              type="button"
              data-testid="reassemble"
              disabled={requestingAssemble}
              onClick={() => void onRequestAssemble(take.id)}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.22] hover:bg-white/[0.08] disabled:opacity-50"
            >
              {requestingAssemble ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>다시 합치기</span>
            </button>
          )}
        </div>

        {take.stoppedAtMs !== null && hasIncompleteRows && (!job || job.state === 'failed' || job.state === 'succeeded') && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>아직 업로드 중이거나 끊긴 트랙이 있습니다. 모든 참가자의 업로드가 끝난 뒤 합치는 것을 권장합니다.</span>
          </div>
        )}

        {assembleError && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{assembleError}</span>
          </div>
        )}

        {take.stoppedAtMs === null && (
          <p className="mt-4 text-xs text-zinc-500">녹화가 끝나면 업로드를 마치는 대로 결과를 자동으로 만듭니다.</p>
        )}

        {take.stoppedAtMs !== null && !job && assemble?.autoAssembleAtMs ? (
          <div
            data-testid="auto-assemble-pending"
            className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-3.5"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-300" />
            <div className="min-w-0 flex-1 text-xs">
              <div className="font-medium text-zinc-100">업로드가 끝나면 자동으로 결과를 만듭니다</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                {formatShortDateTime(assemble.autoAssembleAtMs)}까지 끝나지 않은 트랙은 빼고 합칩니다. 지금 바로 합치려면 결과
                만들기를 누르세요.
              </div>
            </div>
          </div>
        ) : null}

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
                  합치기 완료 · 파일 {readyFiles.length}개 ({formatBytes(readyFiles.reduce((s, f) => s + f.size, 0))})
                  {assembleElapsed ? ` · 소요 ${assembleElapsed}` : ''}
                </span>
              </div>
              {canDirDownload && (
                <button
                  type="button"
                  data-testid="save-folder"
                  disabled={savingFolder}
                  onClick={() => void onSaveFolder(take.id, `${episodeName}-${take.id}`)}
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
                {formatBytes(saveProgress.receivedBytes)} / {formatBytes(saveProgress.totalBytes)}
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
                    <div className="font-mono text-[11px] text-zinc-500">{formatBytes(file.size)}</div>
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
                  onClick={() => void onResendWebhook(take.id)}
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
                  href="/dashboard/settings#webhook"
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

      {/* 업로드 미완료 상태 강제 합치기 확인 모달 */}
      {incompleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="incomplete-assemble-title"
          data-testid="incomplete-assemble-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseIncompleteModal();
          }}
        >
          <div className="w-full max-w-[480px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#141418] shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <h2 id="incomplete-assemble-title" className="text-sm font-semibold text-zinc-100">
                  아직 업로드가 끝나지 않은 트랙이 있습니다
                </h2>
              </div>
              <button
                type="button"
                aria-label="닫기"
                onClick={onCloseIncompleteModal}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-zinc-400">
                {incompleteModal.message || '업로드가 끝나지 않은 상태로 합치면 일부 참가자의 음성·영상이 누락될 수 있습니다.'}
              </p>

              {incompleteModal.tracks.length > 0 && (
                <div className="max-h-[240px] divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0B0E]">
                  {incompleteModal.tracks.map((item) => (
                    <div
                      key={`${item.participantId}/${item.trackId}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-zinc-100">
                          {item.displayName}{' '}
                          <span className="font-normal text-zinc-400">
                            · {KIND_LABEL[item.kind]} ({item.trackId})
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {item.expectedChunks !== null
                            ? `${item.uploadedChunks} / ${item.expectedChunks} 조각`
                            : `${item.uploadedChunks}조각 올라옴`}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        {INCOMPLETE_REASON_LABEL[item.reason] ?? item.reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCloseIncompleteModal}
                  className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
                >
                  업로드 기다리기
                </button>
                <button
                  type="button"
                  data-testid="confirm-force-assemble"
                  disabled={requestingAssemble}
                  onClick={() => void onRequestAssemble(incompleteModal.takeId, true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#EF4444] disabled:opacity-50"
                >
                  {requestingAssemble && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>불완전한 상태로 강제 합치기</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
