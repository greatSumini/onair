// 녹화실의 한 사람분 동작을 묶는 곳: 통화 연결 + 트랙별 녹화기 + 업로드 큐 + 녹화 시작·정지 신호. 화면은 이 객체의 상태만 그린다.
import type { CheckResult } from '@/screens/CheckScreen';
import { trackIdOf } from '@/shared/keys';
import type { Signal } from '@/shared/signals';
import type { Episode, Role, Take, TrackId, TrackKind, TrackMeta, UploadSnapshot } from '@/shared/types';
import { api, getParticipantId } from './api';
import { connectCall, type Call, type CallConnectionState, type Peer } from './call';
import { openChunkStore } from './chunk-store';
import { syncClock, type ServerClock } from './clock';
import { createTrackRecorder, type TrackRecorder } from './recorder';
import { pickScreen, type PickedScreen } from './screen-share';
import { createPeerStatusBoard, deriveUploadStatus, type UploadStatusView } from './upload-status';
import { createUploader } from './uploader';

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
  upload: UploadSnapshot;
  /** 참가자 id → 업로드 상태. 보고가 없으면 null */
  peerUpload: Record<string, UploadStatusView | null>;
  /** 화면에 띄울 오류 한 줄 */
  notice: string | null;
}

export interface Session {
  readonly clock: ServerClock;
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  toggleMic(): void;
  toggleCam(): void;
  toggleShare(): Promise<void>;
  /** 진행자만 */
  startTake(): Promise<void>;
  stopTake(): Promise<void>;
  /** 통화에서 나가고 장치를 닫는다. 남은 업로드는 계속된다 */
  leave(): Promise<void>;
}

export interface StartSessionOptions {
  episodeId: string;
  token: string;
  check: CheckResult;
}

interface RunningRecorder {
  recorder: TrackRecorder;
  takeId: string;
  /** 시작 때 올린 meta. 종료 때 endedAtMs·chunkCount를 채워 다시 올린다 */
  meta: TrackMeta | null;
  started: Promise<void>;
}

const STATUS_INTERVAL_MS = 2000;
const RECONCILE_INTERVAL_MS = 5000;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function startSession(options: StartSessionOptions): Promise<Session> {
  const { episodeId, token, check } = options;
  const participantId = getParticipantId(episodeId);
  const [clock, joined, store] = await Promise.all([
    syncClock(),
    api.join(episodeId, { token, participantId, displayName: check.displayName }),
    openChunkStore(),
  ]);

  const listeners = new Set<() => void>();
  const board = createPeerStatusBoard();
  const recorders = new Map<TrackKind, RunningRecorder>();
  let screen: PickedScreen | null = null;
  let startTimer: ReturnType<typeof setTimeout> | null = null;
  let left = false;

  const uploader = createUploader({
    episodeId,
    token,
    participantId,
    store,
    onChange: (upload) => set({ upload }),
  });

  let state: SessionState = {
    episode: joined.episode,
    role: joined.role,
    participantId,
    connection: 'connecting',
    peers: [],
    activeTake: null,
    finishedTake: null,
    micMuted: !check.mic.enabled,
    camOff: !check.cam.enabled,
    sharing: false,
    upload: uploader.snapshot(),
    peerUpload: {},
    notice: null,
  };

  function set(patch: Partial<SessionState>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function refreshPeerUpload(peers: Peer[] = state.peers): Record<string, UploadStatusView | null> {
    const mine = deriveUploadStatus(uploader.snapshot());
    return Object.fromEntries(peers.map((peer) => [peer.id, peer.isLocal ? mine : board.get(peer.id)]));
  }

  // ── 녹화기 ────────────────────────────────────────────────

  /** 같은 take 안에서 종류별로 몇 번째 녹화기인지. 탭이 죽었다 다시 들어와도 이어서 세도록 localStorage에 둔다 */
  function nextTrackId(takeId: string, kind: TrackKind): TrackId {
    const key = `podcast-room:seg:${episodeId}:${takeId}:${kind}`;
    const index = Number(localStorage.getItem(key) ?? '0') + 1;
    localStorage.setItem(key, String(index));
    return trackIdOf(kind, index);
  }

  const putMeta = (meta: TrackMeta) =>
    uploader.enqueue(meta.takeId, meta.trackId, meta.kind, 'meta', new Blob([JSON.stringify(meta)]));

  function startRecorder(take: Take, kind: TrackKind, tracks: MediaStreamTrack[]): void {
    if (recorders.has(kind)) return;
    const trackId = nextTrackId(take.id, kind);
    const recorder = createTrackRecorder({
      kind,
      trackId,
      tracks,
      clock,
      onChunk: (seq, blob) => {
        void uploader.enqueue(take.id, trackId, kind, seq, blob);
      },
      onError: (error) => set({ notice: `녹화 오류(${kind}): ${error.message}` }),
    });
    const running: RunningRecorder = { recorder, takeId: take.id, meta: null, started: Promise.resolve() };
    running.started = recorder
      .start()
      .then((info) => {
        running.meta = {
          episodeId,
          takeId: take.id,
          participantId,
          trackId,
          kind,
          mimeType: info.mimeType,
          startedAtMs: Math.round(info.startedAtMs),
          endedAtMs: null,
          chunkCount: null,
          timesliceMs: 0,
          hasAudio: info.hasAudio,
          width: info.width,
          height: info.height,
        };
        return putMeta(running.meta);
      })
      .catch((error) => set({ notice: `녹화를 시작하지 못했습니다(${kind}): ${errorText(error)}` }));
    recorders.set(kind, running);
  }

  async function stopRecorder(kind: TrackKind): Promise<void> {
    const running = recorders.get(kind);
    if (!running) return;
    recorders.delete(kind);
    await running.started;
    try {
      const info = await running.recorder.stop();
      if (running.meta) await putMeta({ ...running.meta, endedAtMs: Math.round(info.endedAtMs), chunkCount: info.chunkCount });
    } catch (error) {
      set({ notice: `녹화 종료 오류(${kind}): ${errorText(error)}` });
    }
    uploader.markTrackEnded(running.takeId, running.recorder.trackId);
  }

  function beginTake(take: Take): void {
    if (left || take.stoppedAtMs !== null) return;
    if (state.activeTake?.id === take.id) return;
    set({ activeTake: take, notice: null });
    const startNow = () => {
      startTimer = null;
      if (state.activeTake?.id !== take.id) return;
      startRecorder(take, 'mic', [check.mic]);
      startRecorder(take, 'cam', [check.cam]);
      if (screen) startRecorder(take, 'screen', screenTracks(screen));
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
    await Promise.all([...recorders.keys()].map(stopRecorder));
  }

  const screenTracks = (picked: PickedScreen) => (picked.audio ? [picked.video, picked.audio] : [picked.video]);

  // ── 통화 ──────────────────────────────────────────────────

  function onSignal(signal: Signal, fromId: string): void {
    if (signal.type === 'take-start') beginTake(signal.take);
    else if (signal.type === 'take-stop') void endTake(signal.take);
    else if (signal.type === 'upload-status') {
      board.report(fromId, { state: signal.state, lagSec: signal.lagSec });
      set({ peerUpload: refreshPeerUpload() });
    }
  }

  let knownPeerIds = new Set<string>();
  const call: Call = await connectCall({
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
  set({ connection: 'connected', peers: call.peers() });
  await call.publishMic(check.mic);
  await call.publishCam(check.cam);
  set({ peers: call.peers(), peerUpload: refreshPeerUpload(call.peers()) });

  // 이전 방문에서 못 올린 조각을 이어 올린다
  void uploader.resumePending().catch(() => undefined);

  // 녹화 중에 들어왔으면 바로 녹화를 시작한다
  const openTake = joined.episode.takes.find((t) => t.stoppedAtMs === null);
  if (openTake) beginTake(openTake);

  const statusTimer = setInterval(() => {
    const mine = deriveUploadStatus(uploader.snapshot());
    void call.sendSignal({ type: 'upload-status', state: mine.state, lagSec: mine.lagSec }).catch(() => undefined);
    // 재시도 대기 중에는 업로드 큐가 알림을 드물게 주므로 여기서 다시 읽는다(밀린 초가 계속 갱신되게)
    set({ upload: uploader.snapshot(), peerUpload: refreshPeerUpload() });
  }, STATUS_INTERVAL_MS);

  // 신호를 놓쳤을 때를 대비해 서버 기록과 맞춘다(episode.json이 원본)
  const reconcileTimer = setInterval(async () => {
    try {
      const status = await fetch(`/api/episodes/${episodeId}?t=${encodeURIComponent(token)}&light=1`, { cache: 'no-store' });
      if (!status.ok) return;
      const { episode } = (await status.json()) as { episode: Episode };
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
    if (!picked) {
      set({ notice: '화면 전체는 공유할 수 없습니다. 창이나 탭을 골라 주세요.' });
      return;
    }
    screen = picked;
    picked.onEnded(() => void stopShare());
    set({ sharing: true, notice: null });
    await call.publishScreen(picked.video, picked.audio);
    const take = state.activeTake;
    if (take && clock.msUntil(take.startAtMs) <= 0) startRecorder(take, 'screen', screenTracks(picked));
  }

  return {
    clock,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggleMic() {
      check.mic.enabled = !check.mic.enabled;
      set({ micMuted: !check.mic.enabled });
      void call.setMicMuted(!check.mic.enabled).catch(() => undefined);
    },
    toggleCam() {
      check.cam.enabled = !check.cam.enabled;
      set({ camOff: !check.cam.enabled });
      void call.setCamOff(!check.cam.enabled).catch(() => undefined);
    },
    toggleShare: () => (screen ? stopShare() : startShare()),
    async startTake() {
      try {
        const { take, episode } = await api.take(episodeId, { token, action: 'start' });
        set({ episode });
        await call.sendSignal({ type: 'take-start', take });
        beginTake(take);
      } catch (error) {
        set({ notice: `녹화를 시작하지 못했습니다: ${errorText(error)}` });
      }
    },
    async stopTake() {
      try {
        const { take, episode } = await api.take(episodeId, { token, action: 'stop' });
        set({ episode });
        await call.sendSignal({ type: 'take-stop', take });
        await endTake(take);
      } catch (error) {
        set({ notice: `녹화를 멈추지 못했습니다: ${errorText(error)}` });
      }
    },
    async leave() {
      if (left) return;
      left = true;
      clearInterval(statusTimer);
      clearInterval(reconcileTimer);
      if (startTimer) clearTimeout(startTimer);
      const take = state.activeTake;
      // 녹화 중에 나가면 내 녹화기만 닫는다(다른 사람의 녹화는 계속된다)
      await Promise.all([...recorders.keys()].map(stopRecorder));
      if (screen) {
        screen.stop();
        screen = null;
      }
      await call.disconnect().catch(() => undefined);
      check.mic.stop();
      check.cam.stop();
      set({ activeTake: null, finishedTake: take ?? state.finishedTake, sharing: false, connection: 'disconnected' });
    },
  };
}
