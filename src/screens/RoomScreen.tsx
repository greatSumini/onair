'use client';
// 화면 3 — 녹화실(모두). 16:9 스튜디오 비디오 스테이지 + 타일별 업로드 상태 + 중앙 플로팅 컨트롤 독.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  SlidersHorizontal,
  Square,
  Users,
  Video,
  VideoOff,
  WifiOff,
  X,
} from 'lucide-react';
import type { Peer } from '@/client/call';
import type { Session } from '@/client/session';
import { uploadStatusLabel, type UploadStatusView } from '@/client/upload-status';
import { DeviceSettingsModal } from '@/components/room/DeviceSettingsModal';
import { Avatar } from '@/components/ui/Avatar';
import { Equalizer } from '@/components/ui/Equalizer';
import { TopBar } from '@/components/ui/TopBar';
import { formatDuration } from '@/shared/summary';

export interface RoomScreenProps {
  session: Session;
  onLeave: () => void;
}

function StreamVideo({
  track,
  mirror,
  fit = 'cover',
}: {
  track: MediaStreamTrack;
  mirror?: boolean;
  fit?: 'cover' | 'contain';
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = new MediaStream([track]);
    void element.play().catch(() => undefined);
    return () => {
      element.srcObject = null;
    };
  }, [track]);
  return (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${mirror ? '-scale-x-100' : ''}`}
    />
  );
}

function UploadBadge({ view, recording }: { view: UploadStatusView | null; recording: boolean }) {
  const state = view?.state ?? null;
  const label = view ? uploadStatusLabel(view) : '대기';
  const dotCls =
    state === 'ok'
      ? 'bg-emerald-400'
      : state === 'lagging'
        ? 'bg-amber-400'
        : state === 'offline'
          ? 'bg-red-500'
          : 'bg-zinc-500';
  const pillCls =
    state === 'lagging'
      ? 'border-amber-500/35 bg-amber-950/75 text-amber-200'
      : state === 'offline'
        ? 'border-red-500/35 bg-red-950/75 text-red-200'
        : 'border-white/[0.1] bg-black/55 text-zinc-200';

  return (
    <span
      data-testid="upload-status"
      title={recording ? `업로드 상태: ${label}` : `대기 상태: ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums backdrop-blur-md ${pillCls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />
      <span>{label}</span>
    </span>
  );
}

function PeerTile({
  peer,
  upload,
  recording,
  sizeClass,
}: {
  peer: Peer;
  upload: UploadStatusView | null;
  recording: boolean;
  sizeClass: string;
}) {
  return (
    <div
      data-testid="peer-tile"
      className={`relative aspect-video overflow-hidden rounded-2xl border bg-gradient-to-b from-[#1a1a21] to-[#111115] transition-all duration-200 ${sizeClass} ${
        peer.speaking
          ? 'border-emerald-400/80 ring-2 ring-emerald-400/30 shadow-[0_0_28px_rgba(16,185,129,0.2)]'
          : 'border-white/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.45)]'
      }`}
    >
      {peer.camTrack ? (
        <StreamVideo track={peer.camTrack} mirror={peer.isLocal} fit="cover" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5">
          <Avatar name={peer.displayName} size="lg" />
          <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-400">
            <VideoOff className="h-3 w-3" />
            카메라 꺼짐
          </span>
        </div>
      )}

      {/* 우상단: 참가자별 업로드 상태 */}
      <div className="pointer-events-none absolute top-3 right-3">
        <UploadBadge view={upload} recording={recording} />
      </div>

      {/* 좌하단: 이름표 + 마이크/화자 상태 */}
      <div className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-24px)]">
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/[0.09] bg-black/60 px-2.5 py-1 text-xs font-medium text-zinc-100 backdrop-blur-md">
          {peer.micMuted ? (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-red-400" />
          ) : peer.speaking ? (
            <Equalizer className="shrink-0" />
          ) : null}
          <span className="truncate">{peer.displayName}</span>
          {peer.isLocal && <span className="shrink-0 text-[11px] font-normal text-zinc-400">(나)</span>}
        </span>
      </div>
    </div>
  );
}

function gridTileClass(count: number): string {
  if (count <= 1) return 'room-tile-1';
  if (count === 2) return 'room-tile-2';
  if (count <= 4) return 'room-tile-pyramid';
  return 'room-tile-dense';
}

function recordingSpecLabel(micTrack: MediaStreamTrack | null, camTrack: MediaStreamTrack | null): string {
  const sampleRate = micTrack?.getSettings().sampleRate;
  const height = camTrack?.getSettings().height;
  const parts: string[] = [];
  if (typeof sampleRate === 'number' && sampleRate > 0) parts.push(`${Math.round(sampleRate / 1000)}kHz`);
  if (typeof height === 'number' && height > 0) parts.push(`${height}p`);
  return parts.length > 0 ? `${parts.join(' · ')} 로컬 녹화 중` : '원본 화질 로컬 녹화 중';
}

export function RoomScreen({ session, onLeave }: RoomScreenProps): React.ReactNode {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const take = state.activeTake;
  const shouldWarnUnload = Boolean(state.activeTake) || state.upload.pendingCount > 0;

  useEffect(() => {
    if (!shouldWarnUnload) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [shouldWarnUnload]);

  useEffect(() => {
    if (!take) {
      setElapsedMs(null);
      return;
    }
    const tick = () => setElapsedMs(session.clock.now() - take.startAtMs);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [take, session]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const sharer = state.peers.find((peer) => peer.screenTrack);
  const isHost = state.role === 'host';
  const started = elapsedMs !== null && elapsedMs >= 0;
  const countdownSec = take && elapsedMs !== null && elapsedMs < 0 ? Math.max(1, Math.ceil(-elapsedMs / 1000)) : null;

  // 전체 업로드 요약 계산 (하단 좌측 텔레메트리)
  const peerIssues = state.peers
    .map((peer) => ({ peer, view: state.peerUpload[peer.id] }))
    .filter((item): item is { peer: Peer; view: UploadStatusView } => item.view !== null && item.view !== undefined && item.view.state !== 'ok');
  const firstOffline = peerIssues.find((x) => x.view.state === 'offline');
  const firstLagging = peerIssues.find((x) => x.view.state === 'lagging');
  const anyKnownUpload = state.peers.some((p) => state.peerUpload[p.id] !== null && state.peerUpload[p.id] !== undefined);

  const handleLeaveClick = () => {
    if (take) {
      setConfirmLeave(true);
      return;
    }
    onLeave();
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#09090B]">
      <TopBar
        title={state.episode.name}
        role={state.role}
        live={Boolean(take)}
        right={
          <>
            <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-xs tabular-nums text-zinc-400 sm:inline-flex">
              <Users className="h-3.5 w-3.5" />
              {state.peers.length}
            </span>

            {state.connection !== 'connected' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-300">
                {state.connection === 'reconnecting' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    다시 연결 중
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    연결 끊김
                  </>
                )}
              </span>
            )}

            {take ? (
              <span
                data-testid="rec-indicator"
                className="inline-flex items-center gap-2 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1 text-xs font-semibold text-red-200"
              >
                <span className="h-2 w-2 rounded-full bg-red-500 animate-rec-pulse" />
                <span className="tracking-wider text-red-400">REC</span>
                <span className="font-mono tabular-nums text-zinc-100">
                  {started && elapsedMs !== null ? formatDuration(elapsedMs) : '준비 중'}
                </span>
              </span>
            ) : (
              <span
                data-testid="rec-idle"
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-zinc-400"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                <span>{isHost ? '녹화 대기' : '진행자가 녹화를 시작하면 표시됩니다'}</span>
              </span>
            )}

            {isHost &&
              (take ? (
                <button
                  type="button"
                  data-testid="stop-take"
                  disabled={busy}
                  onClick={() => void run(session.stopTake)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-red-500/45 bg-red-500/15 px-3.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>녹화 정지</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="start-take"
                  disabled={busy}
                  onClick={() => void run(session.startTake)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(220,38,38,0.3)] transition-all hover:bg-[#EF4444] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-white" />
                  <span>녹화 시작</span>
                </button>
              ))}
          </>
        }
      />

      {/* 메인 비디오 스테이지 */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5 py-4">
        {/* 상단 중앙 플로팅 경고·알림 배너 */}
        {(state.lostTracks.length > 0 || state.storageDegraded || state.notice) && (
          <div className="pointer-events-none absolute top-4 left-1/2 z-20 flex w-full max-w-[min(640px,calc(100%-32px))] -translate-x-1/2 flex-col items-center gap-2">
            {state.lostTracks.length > 0 && (
              <div
                data-testid="lost-track-banner"
                role="alert"
                className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-red-500/45 bg-[#200D0F]/95 px-4 py-2.5 text-xs font-medium text-red-100 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                  <span>
                    {state.lostTracks.map((k) => (k === 'mic' ? '마이크' : '카메라')).join(' · ')} 연결이 끊겼습니다.
                    {take ? ' 다시 연결하면 이어서 녹화됩니다.' : ' 장치를 다시 연결해 주세요.'}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="open-device-settings-from-banner"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex h-7 shrink-0 items-center rounded-lg bg-red-500 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                >
                  장치 다시 고르기
                </button>
              </div>
            )}

            {state.storageDegraded && (
              <div
                data-testid="storage-degraded-banner"
                role="alert"
                className="pointer-events-auto flex w-full items-center gap-2 rounded-xl border border-amber-500/40 bg-[#1B140B]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>브라우저 저장소를 쓸 수 없어 메모리에 임시 보관 중입니다. 업로드 완료 전 창을 닫지 마세요.</span>
              </div>
            )}

            {state.notice && (
              <div
                data-testid="notice"
                className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl border border-amber-500/35 bg-[#19150D]/95 py-2 pr-2.5 pl-4 text-xs font-medium text-amber-200 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{state.notice}</span>
                <button
                  type="button"
                  data-testid="dismiss-notice"
                  aria-label="알림 닫기"
                  onClick={session.dismissNotice}
                  className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-amber-300/80 transition-colors hover:bg-amber-500/20 hover:text-amber-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* 녹화 시작 3·2·1 카운트다운 오버레이 */}
        {countdownSec !== null && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
            <div
              key={countdownSec}
              className="animate-countdown-pop flex flex-col items-center rounded-3xl border border-white/[0.12] bg-[#111114]/95 px-10 py-7 shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
            >
              <span className="font-mono text-6xl font-bold tabular-nums text-zinc-100">{countdownSec}</span>
              <span className="mt-2 text-xs font-medium text-zinc-400">잠시 후 녹화가 시작됩니다</span>
            </div>
          </div>
        )}

        {sharer?.screenTrack ? (
          <div className="flex h-full w-full min-h-0 gap-4">
            {/* 공유 화면 메인 프레임 */}
            <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0D10] shadow-[0_16px_48px_rgba(0,0,0,0.5)]">
              <StreamVideo track={sharer.screenTrack} fit="contain" />
              <div className="absolute top-3.5 left-3.5 flex items-center gap-2 rounded-full border border-white/[0.1] bg-black/65 px-3 py-1.5 text-xs font-medium text-zinc-100 backdrop-blur-md">
                <Monitor className="h-3.5 w-3.5 text-emerald-400" />
                <span>화면 공유 · {sharer.displayName}</span>
                {sharer.isLocal && (
                  <button
                    type="button"
                    onClick={() => void session.toggleShare()}
                    className="ml-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/20"
                  >
                    중지
                  </button>
                )}
              </div>
            </div>

            {/* 우측 참가자 16:9 사이드 스트립 */}
            <aside className="flex h-full w-[264px] shrink-0 flex-col justify-center gap-3 overflow-y-auto xl:w-[304px]">
              {state.peers.map((peer) => (
                <PeerTile
                  key={peer.id}
                  peer={peer}
                  upload={state.peerUpload[peer.id] ?? null}
                  recording={Boolean(take)}
                  sizeClass="w-full shrink-0"
                />
              ))}
            </aside>
          </div>
        ) : (
          <div className="flex h-full w-full flex-wrap content-center items-center justify-center gap-4">
            {state.peers.map((peer) => (
              <PeerTile
                key={peer.id}
                peer={peer}
                upload={state.peerUpload[peer.id] ?? null}
                recording={Boolean(take)}
                sizeClass={gridTileClass(state.peers.length)}
              />
            ))}
          </div>
        )}
      </main>

      {/* 하단 스튜디오 컨트롤 독 (76px) */}
      <footer className="flex h-[76px] shrink-0 items-center justify-between gap-4 border-t border-white/[0.07] bg-[#0B0B0E]/95 px-6 backdrop-blur-md">
        {/* 좌측: 전체 업로드 헬스 요약 */}
        <div className="hidden min-w-0 flex-1 items-center lg:flex">
          {firstOffline ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/12 px-3 py-1.5 text-xs font-medium text-red-300">
              <CloudOff className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{firstOffline.peer.displayName} 업로드 끊김</span>
            </span>
          ) : firstLagging ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-300">
              <CloudAlert className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate tabular-nums">
                {firstLagging.peer.displayName} {uploadStatusLabel(firstLagging.view)}
              </span>
            </span>
          ) : anyKnownUpload ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300">
              <CloudCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{state.peers.length}명 모두 정상</span>
            </span>
          ) : (
            <span className="text-xs text-zinc-500">업로드 대기</span>
          )}
        </div>

        {/* 중앙: 하드웨어 감성 컨트롤 독 */}
        <div className="mx-auto flex items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-[#141418] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          <button
            type="button"
            data-testid="toggle-mic"
            onClick={session.toggleMic}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              state.micMuted
                ? 'border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                : 'border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]'
            }`}
          >
            {state.micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            <span>{state.micMuted ? '음소거됨' : '마이크'}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-cam"
            onClick={session.toggleCam}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              state.camOff
                ? 'border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                : 'border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]'
            }`}
          >
            {state.camOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
            <span>{state.camOff ? '카메라 꺼짐' : '카메라'}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-share"
            onClick={() => void session.toggleShare()}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              state.sharing
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]'
            }`}
          >
            {state.sharing ? <MonitorOff className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}
            <span>{state.sharing ? '공유 중지' : '화면 공유'}</span>
          </button>

          <button
            type="button"
            data-testid="open-device-settings"
            onClick={() => setSettingsOpen(true)}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              settingsOpen
                ? 'border-white/[0.18] bg-white/[0.1] text-white'
                : 'border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>장치 설정</span>
          </button>

          <span className="mx-1 h-5 w-px bg-white/[0.1]" aria-hidden="true" />

          <button
            type="button"
            data-testid="leave"
            onClick={handleLeaveClick}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-transparent px-3.5 text-[13px] font-medium text-red-300 transition-colors hover:border-red-500/30 hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/40"
          >
            <PhoneOff className="h-4 w-4" />
            <span>나가기</span>
          </button>
        </div>

        {/* 우측: 스튜디오 로컬 녹화 규격 표시 (중앙 정렬 균형) */}
        <div className="hidden flex-1 items-center justify-end lg:flex">
          <span className="font-mono text-[11px] text-zinc-500">
            {take ? recordingSpecLabel(state.micTrack, state.camTrack) : '로컬 원본 분리 녹화'}
          </span>
        </div>
      </footer>

      {/* 회의 중 장치 설정·테스트 모달 */}
      {settingsOpen && <DeviceSettingsModal session={session} onClose={() => setSettingsOpen(false)} />}

      {/* 녹화 중 나가기 실수 방지 확인 모달 */}
      {confirmLeave && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[380px] rounded-2xl border border-white/[0.1] bg-[#141418] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">녹화 중에 나가시겠습니까?</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              지금 나가면 내 녹화가 중단됩니다. 지금까지 녹화된 조각은 이어지는 화면에서 마저 업로드됩니다.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
              >
                계속 녹화
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeave(false);
                  onLeave();
                }}
                className="inline-flex h-9 items-center rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#EF4444]"
              >
                나가기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
