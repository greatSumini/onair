// 녹화실의 한 사람분 동작을 묶는 곳: 통화 연결 + 트랙별 녹화기 + 업로드 큐 + 녹화 시작·정지 신호. 화면은 이 객체의 상태만 그린다.
import { trackIdOf } from '@/shared/keys';
import { MAX_CHAT_LENGTH, TIMESLICE_MS, type Signal } from '@/shared/signals';
import type { Episode, Role, Take, TrackBackground, TrackId, TrackKind, TrackMeta, UploadSnapshot } from '@/shared/types';
import { api, getSavedParticipantToken, saveParticipantToken } from './api';
import { connectCall, type BackgroundMode, type Call, type CallConnectionState, type Peer } from './call';
import { openChunkStore } from './chunk-store';
import { syncClock, type ServerClock } from './clock';
import { openCam, openMic, type CheckResult } from './devices';
import { createTrackRecorder, type TrackRecorder } from './recorder';
import { pickScreen, type PickedScreen } from './screen-share';
import { createPeerStatusBoard, deriveUploadStatus, type UploadStatusView } from './upload-status';
import { createUploader } from './uploader';
import { startLiveTranscriber, type LiveTranscriber, type TranscriberStatus } from './stt';
import { transcriptApi } from './transcript-api';
import type { TranscriptSegmentInput } from '@/shared/transcript';

export interface SessionState {
  episode: Episode;
  role: Role;
  participantId: string;
  connection: CallConnectionState;
  peers: Peer[];
  /** 지금 녹화 중인 take. 없으면 null */
  activeTake: Take | null;
  /** 이 방문에서 마지막으로 끝난 take */
  finishedTake: Take | null;
  micMuted: boolean;
  camOff: boolean;
  sharing: boolean;
  /** 현재 사용 중인 로컬 트랙(설정 모달 프리뷰·레벨 미터·테스트용). 나가면 null */
  micTrack: MediaStreamTrack | null;
  camTrack: MediaStreamTrack | null;
  micDeviceId: string | null;
  camDeviceId: string | null;
  upload: UploadSnapshot;
  /** 참가자 id → 업로드 상태. 보고가 없으면 null */
  peerUpload: Record<string, UploadStatusView | null>;
  /** 녹화 중(또는 입장 후) 입력이 끊긴 마이크·카메라 종류 */
  lostTracks: ('mic' | 'cam')[];
  /** OPFS를 열지 못했거나 쓰기에 실패해 메모리 저장소로 폴백됨 */
  storageDegraded: boolean;
  /** 영구 4xx 오류로 재시도를 멈춘 업로드 항목 수 */
  failedUploads: number;
  /** participantToken 만료/무효로 업로드가 중단됐으면 true */
  authExpired: boolean;
  /** 화면에 띄울 오류 한 줄 */
  notice: string | null;
  /** 실시간 자막(최근 것부터 최대 MAX_CAPTIONS개, 시간순) */
  captions: CaptionLine[];
  /** 내 실시간 전사 상태. 'off'는 녹화 중이 아니거나 이 회차에서 쓰지 않음 */
  transcript: { status: TranscriberStatus | 'off'; overflow: boolean };
  /** 통화로 내보내는 카메라 배경(녹화 파일은 원본). backgroundBusy는 처리 모델을 불러오거나 바꾸는 중 */
  background: BackgroundMode;
  backgroundBusy: boolean;
  /** 이 방문에서 오간 채팅(오래된 것부터, 최대 MAX_CHAT_MESSAGES개). 저장하지 않는다 */
  chat: ChatMessage[];
}

export interface ChatMessage {
  id: string;
  participantId: string;
  speaker: string;
  text: string;
  /** 서버 시계 기준 보낸 시각 */
  sentAtMs: number;
  mine: boolean;
  /** 내가 보낸 것 중 전송에 실패한 것 */
  failed?: boolean;
}

export interface CaptionLine {
  /** participantId + startMs(임시 문장은 participantId + ':live') */
  key: string;
  participantId: string;
  speaker: string;
  text: string;
  startMs: number;
  final: boolean;
}

const MAX_CAPTIONS = 300;
const CAPTION_FLUSH_MS = 2000;
const PARTIAL_SIGNAL_MS = 300;
const MAX_CHAT_MESSAGES = 500;
const BACKGROUND_KEY = 'podcast-room:bg';

export interface Session {
  readonly clock: ServerClock;
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  toggleMic(): void;
  toggleCam(): void;
  toggleShare(): Promise<void>;
  /** 회의 중 마이크·카메라 교체. 녹화 중이면 기존 녹화기를 닫고 새 트랙으로 이어서 녹화한다 */
  switchMic(deviceId: string): Promise<void>;
  switchCam(deviceId: string): Promise<void>;
  /** 통화로 내보내는 카메라 배경을 바꾸고 다음 입장 때도 쓰도록 기억한다. 실패하면 'off'로 돌리고 notice를 띄운다 */
  setBackground(mode: BackgroundMode): Promise<void>;
  /** 채팅을 보낸다. 앞뒤 공백을 지우고 MAX_CHAT_LENGTH자로 자른다. 비었으면 무시한다 */
  sendChat(text: string): Promise<void>;
  /** 진행자만 */
  startTake(): Promise<void>;
  stopTake(): Promise<void>;
  /** 상단 알림 배너 닫기 */
  dismissNotice(): void;
  /** 통화에서 나가고 장치를 닫는다. 남은 업로드는 계속된다 */
  leave(): Promise<void>;
}

export interface SessionDeps {
  syncClock: typeof syncClock;
  join: typeof api.join;
  openChunkStore: typeof openChunkStore;
  connectCall: typeof connectCall;
  createUploader: typeof createUploader;
}

export interface StartSessionOptions {
  episodeId: string;
  token: string;
  check: CheckResult;
  deps?: Partial<SessionDeps>;
}

interface RunningRecorder {
  recorder: TrackRecorder;
  takeId: string;
  /** 시작 때 올린 meta. 종료 때 endedAtMs·chunkCount를 채워 다시 올린다 */
  meta: TrackMeta | null;
  started: Promise<void>;
  /** 카메라: 이 녹화기가 도는 동안 마지막으로 켠 배경 처리. 종료 meta에 적어 합치기가 사본을 만들게 한다 */
  background?: TrackBackground;
}

const STATUS_INTERVAL_MS = 2000;
const RECONCILE_INTERVAL_MS = 5000;

const LOST_NOTICE: Record<'mic' | 'cam', string> = {
  mic: '마이크 연결이 끊겼습니다. 장치를 다시 연결해 주세요.',
  cam: '카메라 연결이 끊겼습니다. 장치를 다시 연결해 주세요.',
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const hasBrowserStorage = () => typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function';

export async function startSession(options: StartSessionOptions): Promise<Session> {
  const { episodeId, token, check } = options;
  const deps: SessionDeps = {
    syncClock: options.deps?.syncClock ?? syncClock,
    join: options.deps?.join ?? api.join,
    openChunkStore: options.deps?.openChunkStore ?? openChunkStore,
    connectCall: options.deps?.connectCall ?? connectCall,
    createUploader: options.deps?.createUploader ?? createUploader,
  };

  if (typeof navigator !== 'undefined') {
    void navigator.storage?.persist?.().catch(() => undefined);
  }

  let initialized = false;
  let initialDegraded = false;
  let set: (patch: Partial<SessionState>) => void = () => {};

  const savedToken = hasBrowserStorage() ? getSavedParticipantToken(episodeId) : null;
  const [clock, joined, store] = await Promise.all([
    deps.syncClock(),
    deps.join(episodeId, {
      token: token || undefined,
      participantToken: savedToken || undefined,
      displayName: check.displayName,
    }),
    deps.openChunkStore({
      onDegraded: () => {
        if (initialized) {
          if (!state.storageDegraded) set({ storageDegraded: true });
        } else {
          initialDegraded = true;
        }
      },
    }),
  ]);
  const { participantId, participantToken } = joined;
  if (participantToken && hasBrowserStorage()) saveParticipantToken(episodeId, participantToken);

  const listeners = new Set<() => void>();
  const board = createPeerStatusBoard();
  const recorders = new Map<TrackKind, RunningRecorder>();
  const memorySegCounts = new Map<string, number>();
  let micTrack: MediaStreamTrack = check.mic;
  let camTrack: MediaStreamTrack = check.cam;
  const switching = new Set<'mic' | 'cam'>();
  let screen: PickedScreen | null = null;
  let startTimer: ReturnType<typeof setTimeout> | null = null;
  let left = false;

  const uploader = deps.createUploader({
    episodeId,
    participantId,
    participantToken,
    store,
    onChange: (upload) =>
      set({
        upload,
        failedUploads: upload.failedCount,
        authExpired: upload.authExpired,
      }),
  });

  const initialUpload = uploader.snapshot();
  let state: SessionState = {
    episode: joined.episode,
    role: joined.role,
    participantId,
    connection: 'connecting',
    peers: [],
    activeTake: null,
    finishedTake: null,
    micMuted: !micTrack.enabled,
    camOff: !camTrack.enabled,
    sharing: false,
    micTrack,
    camTrack,
    micDeviceId: micTrack.getSettings().deviceId ?? null,
    camDeviceId: camTrack.getSettings().deviceId ?? null,
    upload: initialUpload,
    peerUpload: {},
    lostTracks: [],
    storageDegraded: store.degraded || initialDegraded,
    failedUploads: initialUpload.failedCount,
    authExpired: initialUpload.authExpired,
    notice: null,
    captions: [],
    transcript: { status: 'off', overflow: false },
    background: 'off',
    backgroundBusy: false,
    chat: [],
  };

  set = (patch: Partial<SessionState>): void => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  initialized = true;

  function markTrackLost(kind: 'mic' | 'cam'): void {
    if (left) return;
    const lostTracks = state.lostTracks.includes(kind) ? state.lostTracks : [...state.lostTracks, kind];
    const notice = LOST_NOTICE[kind];
    if (lostTracks === state.lostTracks && state.notice === notice) return;
    set({ lostTracks, notice });
  }

  const onMicEnded = () => {
    markTrackLost('mic');
  };
  const onCamEnded = () => {
    markTrackLost('cam');
  };

  function refreshPeerUpload(peers: Peer[] = state.peers): Record<string, UploadStatusView | null> {
    const mine = deriveUploadStatus(uploader.snapshot());
    return Object.fromEntries(peers.map((peer) => [peer.id, peer.isLocal ? mine : board.get(peer.id)]));
  }

  // ── 녹화기 ────────────────────────────────────────────────

  /** 같은 take 안에서 종류별로 몇 번째 녹화기인지. 탭이 죽었다 다시 들어와도 이어서 세도록 localStorage에 둔다 */
  function nextTrackId(takeId: string, kind: TrackKind): TrackId {
    const key = `podcast-room:seg:${episodeId}:${takeId}:${kind}`;
    if (hasBrowserStorage()) {
      const index = Number(localStorage.getItem(key) ?? '0') + 1;
      localStorage.setItem(key, String(index));
      return trackIdOf(kind, index);
    }
    const index = (memorySegCounts.get(key) ?? 0) + 1;
    memorySegCounts.set(key, index);
    return trackIdOf(kind, index);
  }

  const putMeta = (meta: TrackMeta) =>
    uploader.enqueue(meta.takeId, meta.trackId, meta.kind, 'meta', new Blob([JSON.stringify(meta)]));

  function startRecorder(take: Take, kind: TrackKind, tracks: MediaStreamTrack[]): void {
    if (recorders.has(kind)) return;
    const trackId = nextTrackId(take.id, kind);
    let running: RunningRecorder | null = null;
    const recorder = createTrackRecorder({
      kind,
      trackId,
      tracks,
      clock,
      onChunk: (seq, blob) => {
        void uploader.enqueue(take.id, trackId, kind, seq, blob);
      },
      onError: (error) => set({ notice: `녹화 오류(${kind}): ${error.message}` }),
      onEnded:
        kind === 'mic' || kind === 'cam'
          ? (stopInfo) => {
              if (!running || recorders.get(kind) !== running) return;
              const current = running;
              recorders.delete(kind);
              markTrackLost(kind);
              void (async () => {
                await current.started;
                try {
                  if (current.meta) {
                    await putMeta({
                      ...current.meta,
                      endedAtMs: Math.round(stopInfo.endedAtMs),
                      chunkCount: stopInfo.chunkCount,
                      ...(current.background ? { background: current.background } : {}),
                    });
                  }
                } catch (error) {
                  set({ notice: `녹화 종료 오류(${kind}): ${errorText(error)}` });
                }
                uploader.markTrackEnded(current.takeId, current.recorder.trackId);
              })();
            }
          : undefined,
    });
    running = {
      recorder,
      takeId: take.id,
      meta: null,
      started: Promise.resolve(),
      background: kind === 'cam' && state.background !== 'off' ? state.background : undefined,
    };
    const current = running;
    current.started = recorder
      .start()
      .then((info) => {
        current.meta = {
          episodeId,
          takeId: take.id,
          participantId,
          trackId,
          kind,
          mimeType: info.mimeType,
          startedAtMs: Math.round(info.startedAtMs),
          endedAtMs: null,
          chunkCount: null,
          timesliceMs: TIMESLICE_MS,
          hasAudio: info.hasAudio,
          width: info.width,
          height: info.height,
          ...(current.background ? { background: current.background } : {}),
        };
        return putMeta(current.meta);
      })
      .catch((error) => {
        if (recorders.get(kind) === current) recorders.delete(kind);
        set({ notice: `녹화를 시작하지 못했습니다(${kind}): ${errorText(error)}` });
      });
    recorders.set(kind, current);
  }

  async function stopRecorder(kind: TrackKind): Promise<void> {
    const running = recorders.get(kind);
    if (!running) return;
    recorders.delete(kind);
    await running.started;
    try {
      const info = await running.recorder.stop();
      if (running.meta) {
        await putMeta({
          ...running.meta,
          endedAtMs: Math.round(info.endedAtMs),
          chunkCount: info.chunkCount,
          ...(running.background ? { background: running.background } : {}),
        });
      }
    } catch (error) {
      set({ notice: `녹화 종료 오류(${kind}): ${errorText(error)}` });
    }
    uploader.markTrackEnded(running.takeId, running.recorder.trackId);
  }

  // ── 실시간 전사 ──────────────────────────────────────────

  let transcriber: LiveTranscriber | null = null;
  let transcriberTakeId: string | null = null;
  let pendingSegments: TranscriptSegmentInput[] = [];
  let lastPartialSentAt = 0;
  let partialStartMs: number | null = null;

  const speakerName = (id: string) =>
    state.peers.find((p) => p.id === id)?.displayName ?? (id === participantId ? '나' : '참가자');

  function upsertCaption(line: CaptionLine): void {
    const liveKey = `${line.participantId}:live`;
    let captions = state.captions.filter((c) => c.key !== liveKey && c.key !== line.key);
    if (line.text) captions.push(line);
    captions.sort((a, b) => a.startMs - b.startMs);
    if (captions.length > MAX_CAPTIONS) captions = captions.slice(-MAX_CAPTIONS);
    set({ captions });
  }

  function onCaption(fromId: string, text: string, startMs: number, final: boolean): void {
    upsertCaption({
      key: final ? `${fromId}:${startMs}` : `${fromId}:live`,
      participantId: fromId,
      speaker: speakerName(fromId),
      text,
      startMs,
      final,
    });
  }

  async function flushSegments(): Promise<void> {
    if (!transcriberTakeId || pendingSegments.length === 0) return;
    const batch = pendingSegments.slice(0, 50);
    try {
      await transcriptApi.save({ participantToken, takeId: transcriberTakeId, segments: batch });
      pendingSegments = pendingSegments.slice(batch.length);
    } catch (error) {
      // 4xx는 다시 보내도 안 되므로 버린다(5xx·네트워크는 다음 주기에 재시도)
      const status = (error as { status?: number }).status ?? 0;
      if (status >= 400 && status < 500) pendingSegments = pendingSegments.slice(batch.length);
    }
  }

  async function startTranscript(take: Take): Promise<void> {
    if (transcriber || left || micTrack.readyState === 'ended') return;
    transcriberTakeId = take.id;
    try {
      // 이 회차에서 전사를 쓰는지 먼저 본다(안 쓰면 마이크 처리도 열지 않는다). 늦게 들어왔으면 지난 자막도 채운다
      const { enabled, segments } = await transcriptApi.list({ participantToken, takeId: take.id });
      if (!enabled || transcriberTakeId !== take.id || left) return;
      for (const seg of segments) onCaption(seg.participantId, seg.text, seg.startMs, true);
      if (transcriber) return;
      set({ transcript: { status: 'connecting', overflow: false } });
      const started = await startLiveTranscriber({
        track: micTrack,
        participantToken,
        takeId: take.id,
        takeNowMs: () => clock.now() - take.startAtMs,
        muted: !micTrack.enabled,
        onFinal: (segment) => {
          pendingSegments.push(segment);
          onCaption(participantId, segment.text, segment.startMs, true);
          void call.sendSignal({ type: 'caption', text: segment.text, startMs: segment.startMs, final: true }).catch(() => undefined);
        },
        onPartial: (text) => {
          // 말하는 중인 문장은 처음 들린 시각에 고정한다(끝나면 다시 비운다)
          if (text === null) partialStartMs = null;
          else partialStartMs ??= Math.max(0, Math.round(clock.now() - take.startAtMs));
          const startMs = partialStartMs ?? Math.max(0, Math.round(clock.now() - take.startAtMs));
          onCaption(participantId, text ?? '', startMs, false);
          const now = Date.now();
          if (text !== null && now - lastPartialSentAt < PARTIAL_SIGNAL_MS) return;
          lastPartialSentAt = now;
          void call.sendSignal({ type: 'caption', text: text ?? '', startMs, final: false }).catch(() => undefined);
        },
        onState: (next) => set({ transcript: next }),
      });
      if (transcriberTakeId !== take.id || left) {
        await started.stop();
        return;
      }
      transcriber = started;
    } catch {
      set({ transcript: { status: 'error', overflow: false } });
    }
  }

  async function stopTranscript(): Promise<void> {
    const current = transcriber;
    transcriber = null;
    await current?.stop();
    // 세션을 닫으며 확정된 마지막 문장을 기다렸다가 올린다
    await new Promise((r) => setTimeout(r, 1500));
    await flushSegments();
    transcriberTakeId = null;
    set({ transcript: { status: 'off', overflow: false } });
  }

  function beginTake(take: Take): void {
    if (left || take.stoppedAtMs !== null) return;
    if (state.activeTake?.id === take.id) return;
    set({ activeTake: take, notice: null });
    const startNow = () => {
      startTimer = null;
      if (state.activeTake?.id !== take.id) return;
      if (micTrack.readyState !== 'ended') startRecorder(take, 'mic', [micTrack]);
      else markTrackLost('mic');
      if (camTrack.readyState !== 'ended') startRecorder(take, 'cam', [camTrack]);
      else markTrackLost('cam');
      if (screen) startRecorder(take, 'screen', screenTracks(screen));
      void startTranscript(take);
    };
    const wait = clock.msUntil(take.startAtMs);
    if (wait > 0) startTimer = setTimeout(startNow, wait);
    else startNow();
  }

  async function endTake(take: Take): Promise<void> {
    if (state.activeTake?.id !== take.id) return;
    if (startTimer) {
      clearTimeout(startTimer);
      startTimer = null;
    }
    set({ activeTake: null, finishedTake: take });
    await Promise.all([...recorders.keys()].map(stopRecorder).concat(stopTranscript()));
  }

  const screenTracks = (picked: PickedScreen) => (picked.audio ? [picked.video, picked.audio] : [picked.video]);

  // ── 통화 ──────────────────────────────────────────────────

  function onSignal(signal: Signal, fromId: string, fromRole: Role | null): void {
    if (signal.type === 'take-start') {
      if (fromRole !== 'host') return;
      beginTake(signal.take);
    } else if (signal.type === 'take-stop') {
      if (fromRole !== 'host') return;
      void endTake(signal.take);
    } else if (signal.type === 'caption') {
      if (typeof signal.text === 'string' && Number.isFinite(signal.startMs)) {
        onCaption(fromId, signal.text.slice(0, 2000), signal.startMs, signal.final === true);
      }
    } else if (signal.type === 'chat') {
      if (typeof signal.id !== 'string' || typeof signal.text !== 'string' || !Number.isFinite(signal.sentAtMs)) return;
      const text = signal.text.trim().slice(0, MAX_CHAT_LENGTH);
      if (!text || state.chat.some((m) => m.id === signal.id)) return;
      appendChat({ id: signal.id.slice(0, 100), participantId: fromId, speaker: speakerName(fromId), text, sentAtMs: signal.sentAtMs, mine: false });
    } else if (signal.type === 'upload-status') {
      board.report(fromId, { state: signal.state, lagSec: signal.lagSec });
      set({ peerUpload: refreshPeerUpload() });
    }
  }

  function appendChat(message: ChatMessage): void {
    set({ chat: [...state.chat, message].slice(-MAX_CHAT_MESSAGES) });
  }

  let knownPeerIds = new Set<string>();
  let connectedCall: Call | null = null;
  try {
    connectedCall = await deps.connectCall({
      url: joined.livekitUrl,
      token: joined.livekitToken,
      onPeersChange: (peers) => {
        const ids = new Set(peers.map((p) => p.id));
        for (const id of knownPeerIds) if (!ids.has(id)) board.markLeft(id);
        knownPeerIds = ids;
        set({ peers, peerUpload: refreshPeerUpload(peers) });
      },
      onSignal,
      onConnectionChange: (connection) => set({ connection }),
    });
    set({ connection: 'connected', peers: connectedCall.peers() });
    await connectedCall.publishMic(micTrack);
    await connectedCall.publishCam(camTrack);
    set({ peers: connectedCall.peers(), peerUpload: refreshPeerUpload(connectedCall.peers()) });
  } catch (error) {
    uploader.dispose();
    await connectedCall?.disconnect().catch(() => undefined);
    throw error;
  }
  const call: Call = connectedCall;

  micTrack.addEventListener('ended', onMicEnded);
  camTrack.addEventListener('ended', onCamEnded);
  if (micTrack.readyState === 'ended') markTrackLost('mic');
  if (camTrack.readyState === 'ended') markTrackLost('cam');

  let testHook: PodroomTestHook | null = null;
  if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
    testHook = {
      endTrack(kind) {
        const t = kind === 'mic' ? micTrack : camTrack;
        const deviceId = t.getSettings().deviceId ?? null;
        t.stop();
        t.dispatchEvent(new Event('ended'));
        return { readyState: t.readyState, deviceId };
      },
      camState: () => ({ readyState: camTrack.readyState, enabled: camTrack.enabled, height: camTrack.getSettings().height ?? null }),
    };
    window.__podroomTest = testHook;
  }

  // 이전 방문에서 못 올린 조각을 이어 올린다
  void uploader.resumePending().catch(() => undefined);

  // 녹화 중에 들어왔으면 바로 녹화를 시작한다
  const openTake = joined.episode.takes.find((t) => t.stoppedAtMs === null);
  if (openTake) beginTake(openTake);

  const captionTimer = setInterval(() => void flushSegments(), CAPTION_FLUSH_MS);

  const statusTimer = setInterval(() => {
    const upload = uploader.snapshot();
    const mine = deriveUploadStatus(upload);
    void call.sendSignal({ type: 'upload-status', state: mine.state, lagSec: mine.lagSec }).catch(() => undefined);
    // 재시도 대기 중에는 업로드 큐가 알림을 드물게 주므로 여기서 다시 읽는다(밀린 초가 계속 갱신되게)
    set({
      upload,
      failedUploads: upload.failedCount,
      authExpired: upload.authExpired,
      peerUpload: refreshPeerUpload(),
    });
  }, STATUS_INTERVAL_MS);

  // 신호를 놓쳤을 때를 대비해 서버 기록과 맞춘다(episode.json이 원본)
  const reconcileTimer = setInterval(async () => {
    try {
      const { episode } = await api.episodeStatus(episodeId, token || undefined, { light: true });
      if (left) return;
      set({ episode });
      const open = episode.takes.find((t) => t.stoppedAtMs === null);
      if (open) beginTake(open);
      else if (state.activeTake) {
        const stopped = episode.takes.find((t) => t.id === state.activeTake?.id);
        if (stopped && stopped.stoppedAtMs !== null) await endTake(stopped);
      }
    } catch {
      // 다음 주기에 다시 본다
    }
  }, RECONCILE_INTERVAL_MS);

  // ── 배경 ──────────────────────────────────────────────────

  // 처리기 교체가 겹치지 않게 차례로 건다
  let backgroundQueue: Promise<void> = Promise.resolve();

  function setBackground(mode: BackgroundMode): Promise<void> {
    const run = async () => {
      if (left) return;
      set({ background: mode, backgroundBusy: true });
      try {
        await call.setCamBackground(mode);
        if (hasBrowserStorage()) localStorage.setItem(BACKGROUND_KEY, mode);
        // 녹화 중에 켰으면 합치기가 이 처리로 사본을 만들도록 표시해 둔다(끈 것은 지우지 않는다 — 원본은 늘 있다)
        const camRecorder = recorders.get('cam');
        if (camRecorder && mode !== 'off') camRecorder.background = mode;
      } catch (error) {
        await call.setCamBackground('off').catch(() => undefined);
        if (hasBrowserStorage()) localStorage.setItem(BACKGROUND_KEY, 'off');
        set({ background: 'off', notice: `배경을 바꾸지 못했습니다: ${errorText(error)}` });
      } finally {
        set({ backgroundBusy: false });
      }
    };
    backgroundQueue = backgroundQueue.then(run, run);
    return backgroundQueue;
  }

  // 지난번에 고른 배경을 다시 건다(입장을 막지 않게 기다리지 않는다)
  const savedBackground = hasBrowserStorage() ? localStorage.getItem(BACKGROUND_KEY) : null;
  if (savedBackground === 'blur' || savedBackground === 'hide') void setBackground(savedBackground);

  // ── 화면 공유 ─────────────────────────────────────────────

  async function stopShare(): Promise<void> {
    const picked = screen;
    if (!picked) return;
    screen = null;
    set({ sharing: false });
    await stopRecorder('screen');
    await call.unpublishScreen().catch(() => undefined);
    picked.stop();
  }

  async function startShare(): Promise<void> {
    let picked: PickedScreen | null;
    try {
      picked = await pickScreen();
    } catch (error) {
      set({ notice: errorText(error) });
      return;
    }
    // 사용자가 고르기 창을 닫았다
    if (!picked) return;
    screen = picked;
    picked.onEnded(() => void stopShare());
    set({ sharing: true, notice: null });
    await call.publishScreen(picked.video, picked.audio);
    const take = state.activeTake;
    if (take && clock.msUntil(take.startAtMs) <= 0) startRecorder(take, 'screen', screenTracks(picked));
  }

  // ── 장치 교체 ─────────────────────────────────────────────

  async function switchDevice(kind: 'mic' | 'cam', deviceId: string): Promise<void> {
    if (left || !deviceId) return;
    const current = kind === 'mic' ? micTrack : camTrack;
    if (current.readyState !== 'ended' && !state.lostTracks.includes(kind) && current.getSettings().deviceId === deviceId) {
      return;
    }
    if (switching.has(kind)) return;

    switching.add(kind);
    let next: MediaStreamTrack | null = null;
    try {
      // 새 장치를 먼저 열어 실패해도 기존 통화·녹화가 끊기지 않게 한다
      next = kind === 'mic' ? await openMic(deviceId) : await openCam(deviceId);
      if (left) {
        next.stop();
        return;
      }

      const isOff = kind === 'mic' ? state.micMuted : state.camOff;
      next.enabled = !isOff;

      if (kind === 'mic') {
        await call.publishMic(next);
        if (state.micMuted) await call.setMicMuted(true);
      } else {
        await call.publishCam(next);
        if (state.camOff) await call.setCamOff(true);
      }

      if (left) {
        next.stop();
        return;
      }

      const prev = kind === 'mic' ? micTrack : camTrack;
      if (recorders.has(kind)) {
        await stopRecorder(kind);
      }

      const nextLostTracks = state.lostTracks.filter((item) => item !== kind);
      const nextNotice =
        state.notice === LOST_NOTICE[kind]
          ? nextLostTracks.length > 0
            ? LOST_NOTICE[nextLostTracks[0]]
            : null
          : state.notice;

      if (kind === 'mic') {
        prev.removeEventListener('ended', onMicEnded);
        micTrack = next;
        next.addEventListener('ended', onMicEnded);
        if (hasBrowserStorage()) localStorage.setItem('podcast-room:mic', deviceId);
        set({
          micTrack: next,
          micDeviceId: next.getSettings().deviceId ?? deviceId,
          lostTracks: nextLostTracks,
          notice: nextNotice,
        });
      } else {
        prev.removeEventListener('ended', onCamEnded);
        camTrack = next;
        next.addEventListener('ended', onCamEnded);
        if (hasBrowserStorage()) localStorage.setItem('podcast-room:cam', deviceId);
        set({
          camTrack: next,
          camDeviceId: next.getSettings().deviceId ?? deviceId,
          lostTracks: nextLostTracks,
          notice: nextNotice,
        });
      }

      const active = state.activeTake;
      if (active && !left && clock.msUntil(active.startAtMs) <= 0) {
        startRecorder(active, kind, [next]);
      }
      // 전사기도 새 마이크로 갈아 끼운다(같은 take의 자막은 이어진다)
      if (kind === 'mic' && transcriber && active && !left) {
        const old = transcriber;
        transcriber = null;
        void old.stop();
        void startTranscript(active);
      }

      // 이전 녹화기가 마지막 조각을 정리한 뒤에 이전 트랙을 닫는다
      if (prev !== next) prev.stop();
      next = null;
    } catch (error) {
      if (next) next.stop();
      throw error;
    } finally {
      switching.delete(kind);
    }
  }

  return {
    clock,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggleMic() {
      micTrack.enabled = !micTrack.enabled;
      set({ micMuted: !micTrack.enabled });
      transcriber?.setMuted(!micTrack.enabled);
      void call.setMicMuted(!micTrack.enabled).catch(() => undefined);
    },
    toggleCam() {
      camTrack.enabled = !camTrack.enabled;
      set({ camOff: !camTrack.enabled });
      void call.setCamOff(!camTrack.enabled).catch(() => undefined);
    },
    toggleShare: () => (screen ? stopShare() : startShare()),
    switchMic: (deviceId) => switchDevice('mic', deviceId),
    switchCam: (deviceId) => switchDevice('cam', deviceId),
    setBackground,
    async sendChat(raw) {
      const text = raw.trim().slice(0, MAX_CHAT_LENGTH);
      if (!text || left) return;
      const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${participantId}-${Date.now()}`;
      const sentAtMs = Math.round(clock.now());
      appendChat({ id, participantId, speaker: speakerName(participantId), text, sentAtMs, mine: true });
      try {
        await call.sendSignal({ type: 'chat', id, text, sentAtMs });
      } catch {
        set({ chat: state.chat.map((m) => (m.id === id ? { ...m, failed: true } : m)) });
      }
    },
    async startTake() {
      try {
        const { take, episode } = await api.take(episodeId, { token: token || undefined, action: 'start' });
        set({ episode });
        await call.sendSignal({ type: 'take-start', take });
        beginTake(take);
      } catch (error) {
        set({ notice: `녹화를 시작하지 못했습니다: ${errorText(error)}` });
      }
    },
    async stopTake() {
      try {
        const { take, episode } = await api.take(episodeId, { token: token || undefined, action: 'stop' });
        set({ episode });
        await call.sendSignal({ type: 'take-stop', take });
        await endTake(take);
      } catch (error) {
        set({ notice: `녹화를 멈추지 못했습니다: ${errorText(error)}` });
      }
    },
    dismissNotice() {
      set({ notice: null });
    },
    async leave() {
      if (left) return;
      left = true;
      if (typeof window !== 'undefined' && testHook && window.__podroomTest === testHook) {
        delete window.__podroomTest;
      }
      clearInterval(statusTimer);
      clearInterval(captionTimer);
      clearInterval(reconcileTimer);
      if (startTimer) clearTimeout(startTimer);
      const take = state.activeTake;
      // 녹화 중에 나가면 내 녹화기만 닫는다(다른 사람의 녹화는 계속된다)
      await Promise.all([...recorders.keys()].map(stopRecorder).concat(stopTranscript()));
      if (screen) {
        screen.stop();
        screen = null;
      }
      await call.disconnect().catch(() => undefined);
      micTrack.removeEventListener('ended', onMicEnded);
      camTrack.removeEventListener('ended', onCamEnded);
      micTrack.stop();
      camTrack.stop();
      set({
        activeTake: null,
        finishedTake: take ?? state.finishedTake,
        sharing: false,
        connection: 'disconnected',
        micTrack: null,
        camTrack: null,
      });
    },
  };
}
