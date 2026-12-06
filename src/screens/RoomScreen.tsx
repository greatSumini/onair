'use client';
// 화면 3 — 녹화실(모두). 16:9 스튜디오 비디오 스테이지 + 타일별 업로드 상태 + 중앙 플로팅 컨트롤 독.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, Captions, Loader2, MessageSquare, Monitor, Square, Users, WifiOff, X } from 'lucide-react';
import type { Session } from '@/client/session';
import { CaptionPanel } from '@/components/room/CaptionPanel';
import { ChatPanel } from '@/components/room/ChatPanel';
import { ControlDock } from '@/components/room/ControlDock';
import { DeviceSettingsModal } from '@/components/room/DeviceSettingsModal';
import { LeaveConfirmModal } from '@/components/room/LeaveConfirmModal';
import { RecordReminderBubble, useRecordReminder } from '@/components/room/RecordReminder';
import { gridTileClass, PeerTile } from '@/components/room/PeerTile';
import { StreamVideo } from '@/components/room/StreamVideo';
import { TopBar } from '@/components/ui/TopBar';
import { formatDuration } from '@/shared/summary';

export interface RoomScreenProps {
  session: Session;
  onLeave: () => void;
}

const RED_BANNER =
  'pointer-events-auto flex w-full items-center gap-2 rounded-xl border border-red-500/45 bg-[#200D0F]/95 px-4 py-2.5 text-xs font-medium text-red-100 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md';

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
  // 오른쪽 패널은 하나만 연다. 자막을 쓰는 회차면 자막이 기본으로 열린다
  const [sidePanel, setSidePanel] = useState<'captions' | 'chat' | null>('captions');
  // 채팅 패널을 연 채로 본 메시지 수. 그 뒤로 남이 보낸 것만 안 읽음으로 센다
  const [seenChat, setSeenChat] = useState(0);

  const take = state.activeTake;
  const hasUploadError = state.authExpired || state.failedUploads > 0;
  const shouldWarnUnload = Boolean(take) || state.upload.pendingCount > 0 || hasUploadError;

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
    if (sidePanel === 'chat') setSeenChat(state.chat.length);
  }, [sidePanel, state.chat.length]);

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
  // 전사를 쓰지 않는 회차(키 없음·공개 전)에는 자막 패널을 아예 띄우지 않는다
  const captionsAvailable = state.transcript.status !== 'off' && state.transcript.status !== 'disabled' || state.captions.length > 0;
  const captionsOpen = sidePanel === 'captions';
  const showCaptions = captionsAvailable && captionsOpen;
  const chatOpen = sidePanel === 'chat';
  const unreadChat = chatOpen ? 0 : state.chat.slice(seenChat).filter((m) => !m.mine).length;
  const togglePanel = (panel: 'captions' | 'chat') => setSidePanel((v) => (v === panel ? null : panel));
  const isHost = state.role === 'host';
  const reminder = useRecordReminder(isHost && !take, state.peers.some((peer) => peer.speaking && !peer.micMuted));
  const started = elapsedMs !== null && elapsedMs >= 0;
  const countdownSec = take && elapsedMs !== null && elapsedMs < 0 ? Math.max(1, Math.ceil(-elapsedMs / 1000)) : null;
  const hasBanners = state.lostTracks.length > 0 || hasUploadError || state.storageDegraded || Boolean(state.notice);
  const specLabel = take ? recordingSpecLabel(state.micTrack, state.camTrack) : '로컬 원본 분리 녹화';
  const tileSize = sharer?.screenTrack ? 'w-full shrink-0' : gridTileClass(state.peers.length);
  const peerTiles = state.peers.map((peer) => (
    <PeerTile key={peer.id} peer={peer} upload={state.peerUpload[peer.id] ?? null} recording={Boolean(take)} sizeClass={tileSize} />
  ));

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

            {captionsAvailable && (
              <button type="button" data-testid="toggle-captions" aria-pressed={captionsOpen} onClick={() => togglePanel('captions')} className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors ${captionsOpen ? 'border-white/[0.14] bg-white/[0.08] text-zinc-100' : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'}`}>
                <Captions className="h-3.5 w-3.5" />
                자막
              </button>
            )}

            <button type="button" data-testid="toggle-chat" aria-pressed={chatOpen} onClick={() => togglePanel('chat')} className={`relative inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors ${chatOpen ? 'border-white/[0.14] bg-white/[0.08] text-zinc-100' : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'}`}>
              <MessageSquare className="h-3.5 w-3.5" />
              채팅
              {unreadChat > 0 && (
                <span data-testid="chat-unread" className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold tabular-nums text-[#06150F]">
                  {unreadChat > 99 ? '99+' : unreadChat}
                </span>
              )}
            </button>

            {state.connection !== 'connected' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-300">
                {state.connection === 'reconnecting' ? (
                  <><Loader2 className="h-3.5 w-3.5 animate-spin" />다시 연결 중</>
                ) : (
                  <><WifiOff className="h-3.5 w-3.5" />연결 끊김</>
                )}
              </span>
            )}

            {take ? (
              <span data-testid="rec-indicator" className="inline-flex items-center gap-2 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1 text-xs font-semibold text-red-200">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-rec-pulse" />
                <span className="tracking-wider text-red-400">REC</span>
                <span className="font-mono tabular-nums text-zinc-100">
                  {started && elapsedMs !== null ? formatDuration(elapsedMs) : '준비 중'}
                </span>
              </span>
            ) : (
              <span data-testid="rec-idle" className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-zinc-400">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                <span>{isHost ? '녹화 대기' : '진행자가 녹화를 시작하면 표시됩니다'}</span>
              </span>
            )}

            {isHost && (take ? (
              <button type="button" data-testid="stop-take" disabled={busy} onClick={() => void run(session.stopTake)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-red-500/45 bg-red-500/15 px-3.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50 disabled:cursor-not-allowed disabled:opacity-50">
                <Square className="h-3 w-3 fill-current" />
                <span>녹화 정지</span>
              </button>
            ) : (
              <div className="relative">
                <button type="button" data-testid="start-take" disabled={busy} onClick={() => void run(session.startTake)} className={`inline-flex h-9 items-center gap-2 rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(220,38,38,0.3)] transition-all hover:bg-[#EF4444] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 disabled:cursor-not-allowed disabled:opacity-50 ${reminder.show ? 'ring-2 ring-red-400/70 ring-offset-2 ring-offset-[#09090B]' : ''}`}>
                  <span className="h-2.5 w-2.5 rounded-full bg-white" />
                  <span>녹화 시작</span>
                </button>
                {reminder.show && <RecordReminderBubble onDismiss={reminder.dismiss} />}
              </div>
            ))}
          </>
        }
      />

      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5 py-4">
        {hasBanners && (
          <div className="pointer-events-none absolute top-4 left-1/2 z-20 flex w-full max-w-[min(640px,calc(100%-32px))] -translate-x-1/2 flex-col items-center gap-2">
            {state.lostTracks.length > 0 && (
              <div data-testid="lost-track-banner" role="alert" className={`${RED_BANNER} flex-wrap justify-between gap-2.5`}>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                  <span>
                    {state.lostTracks.map((k) => (k === 'mic' ? '마이크' : '카메라')).join(' · ')} 연결이 끊겼습니다.
                    {take ? ' 다시 연결하면 이어서 녹화됩니다.' : ' 장치를 다시 연결해 주세요.'}
                  </span>
                </div>
                <button type="button" data-testid="open-device-settings-from-banner" onClick={() => setSettingsOpen(true)} className="inline-flex h-7 shrink-0 items-center rounded-lg bg-red-500 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300">
                  장치 다시 고르기
                </button>
              </div>
            )}

            {hasUploadError && (
              <div data-testid="upload-error-banner" role="alert" className={RED_BANNER}>
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>
                  {state.authExpired
                    ? '업로드 인증이 만료되어 녹화 조각을 보내지 못하고 있습니다. 녹화본은 이 브라우저에 보관되어 있으니 새로고침해 다시 입장해 주세요.'
                    : `일부 녹화 조각(${state.failedUploads}건)을 업로드하지 못했습니다. 원본은 이 브라우저에 보관되어 있으니 창을 닫지 마세요.`}
                </span>
              </div>
            )}

            {state.storageDegraded && (
              <div data-testid="storage-degraded-banner" role="alert" className="pointer-events-auto flex w-full items-center gap-2 rounded-xl border border-amber-500/40 bg-[#1B140B]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>브라우저 저장소를 쓸 수 없어 메모리에 임시 보관 중입니다. 업로드 완료 전 창을 닫지 마세요.</span>
              </div>
            )}

            {state.notice && (
              <div data-testid="notice" className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl border border-amber-500/35 bg-[#19150D]/95 py-2 pr-2.5 pl-4 text-xs font-medium text-amber-200 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{state.notice}</span>
                <button type="button" data-testid="dismiss-notice" aria-label="알림 닫기" onClick={session.dismissNotice} className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-amber-300/80 transition-colors hover:bg-amber-500/20 hover:text-amber-100">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {countdownSec !== null && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
            <div key={countdownSec} className="animate-countdown-pop flex flex-col items-center rounded-3xl border border-white/[0.12] bg-[#111114]/95 px-10 py-7 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
              <span className="font-mono text-6xl font-bold tabular-nums text-zinc-100">{countdownSec}</span>
              <span className="mt-2 text-xs font-medium text-zinc-400">잠시 후 녹화가 시작됩니다</span>
            </div>
          </div>
        )}

        <div className="flex h-full w-full min-h-0 gap-4">
        <div className="flex h-full min-w-0 flex-1">
        {sharer?.screenTrack ? (
          <div className="flex h-full w-full min-h-0 gap-4">
            <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0D10] shadow-[0_16px_48px_rgba(0,0,0,0.5)]">
              <StreamVideo track={sharer.screenTrack} fit="contain" />
              <div className="absolute top-3.5 left-3.5 flex items-center gap-2 rounded-full border border-white/[0.1] bg-black/65 px-3 py-1.5 text-xs font-medium text-zinc-100 backdrop-blur-md">
                <Monitor className="h-3.5 w-3.5 text-emerald-400" />
                <span>화면 공유 · {sharer.displayName}</span>
                {sharer.isLocal && (
                  <button type="button" onClick={() => void session.toggleShare()} className="ml-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/20">
                    중지
                  </button>
                )}
              </div>
            </div>
            <aside className="flex h-full w-[264px] shrink-0 flex-col justify-center gap-3 overflow-y-auto xl:w-[304px]">{peerTiles}</aside>
          </div>
        ) : (
          <div className="flex h-full w-full flex-wrap content-center items-center justify-center gap-4">{peerTiles}</div>
        )}
        </div>
        {showCaptions && <CaptionPanel state={state} onClose={() => setSidePanel(null)} />}
        {chatOpen && <ChatPanel session={session} state={state} onClose={() => setSidePanel(null)} />}
        </div>
      </main>

      <ControlDock
        session={session}
        state={state}
        specLabel={specLabel}
        onOpenSettings={() => setSettingsOpen(true)}
        onLeaveClick={() => (take ? setConfirmLeave(true) : onLeave())}
      />

      {settingsOpen && <DeviceSettingsModal session={session} onClose={() => setSettingsOpen(false)} />}
      {confirmLeave && (
        <LeaveConfirmModal
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => { setConfirmLeave(false); onLeave(); }}
        />
      )}
    </div>
  );
}
