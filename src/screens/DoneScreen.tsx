'use client';
// 화면 4 — 녹화 끝 / 업로드(모두). 업로드가 끝날 때까지 창을 닫지 말라고 알리고, 끝나면 초록 완료 상태로 전환한다.
import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Mic,
  Monitor,
  RotateCcw,
  UploadCloud,
  Video,
  WifiOff,
} from 'lucide-react';
import { TopBar } from '@/components/ui/TopBar';
import { formatBytes } from '@/shared/summary';
import type { TrackKind, TrackProgress, UploadState } from '@/shared/types';

export interface DoneScreenProps {
  episodeName: string;
  tracks: TrackProgress[];
  /** 모든 트랙이 done */
  allDone: boolean;
  uploadState: UploadState;
  /** 진행자에게만 보이는 [회차 결과 보기] 경로. 게스트는 null */
  resultPath: string | null;
  /** 통화방에서 이미 나간 상태면 true(끊긴 방으로 돌아가지 않고 전체 페이지 이동으로 재입장) */
  hasLeft?: boolean;
  /** OPFS를 쓸 수 없어 메모리에 임시 보관 중이면 true */
  storageDegraded?: boolean;
  /** 영구 4xx 오류로 재시도를 멈춘 업로드 항목 수 */
  failedUploads?: number;
  /** 참가자 업로드 인증(participantToken) 만료·무효로 업로드가 중단됐으면 true */
  authExpired?: boolean;
  /** [녹화실로 돌아가기] — 통화는 계속 이어져 있다 */
  onBack: () => void;
}

const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };

function TrackIcon({ kind }: { kind: TrackKind }) {
  if (kind === 'mic') return <Mic className="h-4 w-4" />;
  if (kind === 'cam') return <Video className="h-4 w-4" />;
  return <Monitor className="h-4 w-4" />;
}

/** mic-01 → '마이크', mic-02 → '마이크 2', screen-01 → '화면 공유 1' */
function trackLabel(track: TrackProgress): string {
  const n = Number(track.trackId.split('-')[1]) || 1;
  const name = KIND_LABEL[track.kind];
  if (track.kind === 'screen') return `${name} ${n}`;
  return n === 1 ? name : `${name} ${n}`;
}

function percent(uploaded: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((uploaded / total) * 100));
}

function trackPercent(track: TrackProgress): number {
  if (track.done) return 100;
  return track.totalBytes > 0
    ? percent(track.uploadedBytes, track.totalBytes)
    : percent(track.uploadedChunks, track.totalChunks);
}

export function DoneScreen({
  episodeName,
  tracks,
  allDone,
  uploadState,
  resultPath,
  hasLeft = false,
  storageDegraded = false,
  failedUploads = 0,
  authExpired = false,
  onBack,
}: DoneScreenProps): React.ReactNode {
  const done = allDone && !authExpired && failedUploads === 0;

  // 업로드가 남아 있으면 창 닫기 전에 확인을 띄운다
  useEffect(() => {
    if (done) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [done]);

  const handleReenter = () => {
    if (
      !done &&
      !window.confirm(
        '아직 업로드가 끝나지 않았습니다. 페이지를 새로고침해 다시 입장할까요? (브라우저 저장소가 정상이면 다시 들어온 뒤 이어 올립니다)',
      )
    ) {
      return;
    }
    window.location.assign(window.location.href);
  };

  const multiTake = new Set(tracks.map((t) => t.takeId)).size > 1;
  const totalBytes = tracks.reduce((sum, t) => sum + t.totalBytes, 0);
  const uploadedBytes = tracks.reduce((sum, t) => sum + (t.done ? t.totalBytes : t.uploadedBytes), 0);
  const overall = done ? 100 : percent(uploadedBytes, totalBytes);

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar title={episodeName} subtitle="녹화 끝" />

      <main className="mx-auto flex w-full max-w-[580px] flex-1 flex-col justify-center px-6 py-12">
        {/* 상태 히어로 */}
        <div className="text-center">
          {done ? (
            <>
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-400 shadow-[0_0_32px_rgba(16,185,129,0.16)]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 data-testid="upload-done" className="text-2xl font-semibold tracking-tight text-zinc-100">
                {tracks.length === 0 ? '올릴 것이 없습니다 — 창을 닫아도 됩니다' : '업로드 완료 — 창을 닫아도 됩니다'}
              </h1>
              {tracks.length > 0 && (
                <p className="mt-2 text-sm text-zinc-400">모든 로컬 녹화 조각이 안전하게 서버에 저장되었습니다.</p>
              )}
            </>
          ) : (
            <>
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/12 text-amber-400 shadow-[0_0_32px_rgba(245,158,11,0.16)]">
                <UploadCloud className="h-7 w-7 animate-pulse" />
              </div>
              <h1 data-testid="uploading" className="text-2xl font-semibold tracking-tight text-amber-300">
                업로드 중 — 창을 닫지 마세요
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                남은 녹화 조각을 올리는 중입니다. 완료되기 전에 창을 닫으면 녹화가 유실될 수 있습니다.
              </p>
              {(uploadState === 'offline' || authExpired || failedUploads > 0 || storageDegraded) && (
                <div className="mt-5 flex flex-col items-center gap-3">
                  {uploadState === 'offline' && (
                    <div className="inline-flex items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-2.5 text-left text-xs font-medium text-amber-200">
                      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>인터넷 연결이 끊겼습니다. 창을 그대로 두시면 연결 복구 시 자동으로 이어서 올립니다.</span>
                    </div>
                  )}
                  {authExpired && (
                    <div
                      data-testid="auth-expired-banner"
                      role="alert"
                      className="inline-flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-left text-xs font-medium leading-relaxed text-red-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <span>
                        업로드 인증이 만료되어 전송이 중단되었습니다. 원본 녹화 조각은 브라우저에 안전하게 보관되어 있으니 새로고침해 다시 입장하면 이어서 올라갑니다.
                      </span>
                    </div>
                  )}
                  {failedUploads > 0 && (
                    <div
                      data-testid="failed-uploads-banner"
                      role="alert"
                      className="inline-flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-left text-xs font-medium leading-relaxed text-red-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <span>
                        일부 녹화 조각({failedUploads}건)을 업로드하지 못했습니다. 원본 조각은 브라우저 저장소에 보존되어 있으니 창을 닫지 말고 진행자에게 알려 주세요.
                      </span>
                    </div>
                  )}
                  {storageDegraded && (
                    <div
                      data-testid="storage-degraded-banner"
                      role="alert"
                      className="inline-flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-left text-xs font-medium leading-relaxed text-red-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <span>
                        브라우저 저장소를 쓸 수 없어 메모리에 임시 보관 중입니다. 업로드 완료 전 창을 닫거나 이동하면 녹화분이 사라집니다.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* 전체 및 트랙별 진행 카드 */}
        {tracks.length > 0 && (
          <div className="mt-8 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114] shadow-[0_20px_56px_rgba(0,0,0,0.4)]">
            <div className="p-6">
              <div className="mb-2.5 flex items-baseline justify-between gap-4">
                <span className="text-sm font-medium text-zinc-200">전체 업로드</span>
                <span className="font-mono text-xs tabular-nums text-zinc-300">
                  <span className={done ? 'font-semibold text-emerald-400' : 'font-semibold text-zinc-100'}>{overall}%</span>
                  <span className="mx-1.5 text-zinc-600">·</span>
                  <span>
                    {formatBytes(done ? totalBytes : uploadedBytes)} / {formatBytes(totalBytes)}
                  </span>
                </span>
              </div>

              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className={`relative h-full overflow-hidden rounded-full transition-all duration-300 ${
                    done ? 'bg-emerald-400' : 'bg-zinc-100'
                  }`}
                  style={{ width: `${overall}%` }}
                >
                  {!done && (
                    <span className="animate-upload-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
                  )}
                </div>
              </div>
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {tracks.map((track) => {
                const p = trackPercent(track);
                return (
                  <div key={`${track.takeId}/${track.trackId}`} className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                          track.done
                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                            : 'border-white/[0.08] bg-white/[0.04] text-zinc-300'
                        }`}
                      >
                        <TrackIcon kind={track.kind} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                          {multiTake && (
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                              {track.takeId}
                            </span>
                          )}
                          <span>{trackLabel(track)}</span>
                        </div>
                      </div>
                      {track.done ? (
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs tabular-nums text-zinc-500">{formatBytes(track.totalBytes)}</span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                            <Check className="h-3 w-3" />
                            완료
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-xs tabular-nums text-zinc-300">
                          {p}% · {formatBytes(track.uploadedBytes)} / {formatBytes(track.totalBytes)}
                        </span>
                      )}
                    </div>
                    {!track.done && (
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full bg-zinc-200 transition-all duration-300"
                          style={{ width: `${p}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 하단 액션: 진행자는 결과 보기가 Primary CTA */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {hasLeft ? (
            <button
              type="button"
              data-testid="reenter-room"
              onClick={handleReenter}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#16161B] px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-[#1E1E25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              <RotateCcw className="h-4 w-4" />
              <span>다시 입장하기</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#16161B] px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-[#1E1E25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>녹화실로 돌아가기</span>
            </button>
          )}
          {resultPath && (
            <a
              href={resultPath}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.2)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <span>회차 결과 보기</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>
      </main>
    </div>
  );
}
