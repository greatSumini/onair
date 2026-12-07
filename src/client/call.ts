// 통화방 연결(LiveKit). 내 트랙을 내보내고, 상대의 소리를 이 페이지에서 재생하고(반향 제거가 그 소리를 지우려면 필수), 신호를 주고받는다.
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  VideoQuality,
  type LocalTrackPublication,
  type LocalVideoTrack,
  type Participant,
  type RemoteTrack,
  type TrackPublication,
} from 'livekit-client';
import { SIGNAL_TOPIC, decodeSignal, encodeSignal, type Signal } from '@/shared/signals';
import type { Role, TrackBackground } from '@/shared/types';
import type { BackgroundProcessorWrapper, SwitchBackgroundProcessorOptions } from '@livekit/track-processors';

/** 통화로 내보내는 카메라 배경. 녹화 원본은 언제나 배경 그대로이고, 합치기가 배경 처리 사본을 따로 만든다 */
export type BackgroundMode = 'off' | TrackBackground;

/** '배경 없애기'에 깔 단색 이미지 */
const PLAIN_BACKGROUND_IMAGE = '/room/plain-background.png';
const BLUR_RADIUS = 18;

/**
 * 카메라 simulcast 층: 180p · 540p · 원본(1080p). 기본값(180p · 360p)보다 가운데 층을 올려 미리보기 화질을 지킨다.
 * 녹화 파일은 각자 브라우저에서 원본 트랙으로 따로 만들므로 이 층과 무관하다.
 */
const CAM_SIMULCAST_LAYERS = [VideoPresets.h180, VideoPresets.h540];

/**
 * 상대 카메라를 받을 층. 둘이서만 화면을 나눠 쓰면 타일이 커서 원본 층(1080p, 약 3Mbps)으로 받고,
 * 3명 이상이거나 누가 화면을 공유해 타일이 작아지면 가운데 층(540p, 약 0.8Mbps)으로 받는다.
 * 원본 층을 늘 받으면 LiveKit 다운로드가 참가자 수의 제곱으로 늘어 무료 한도(월 50GB)를 금방 쓴다.
 * 화면 공유는 글자를 읽어야 하므로 이 함수와 무관하게 원래 화질로 받는다.
 */
export function remoteCameraQuality(participantCount: number, someoneSharing: boolean): VideoQuality {
  return participantCount <= 2 && !someoneSharing ? VideoQuality.HIGH : VideoQuality.MEDIUM;
}

export interface Peer {
  /** 참가자 id (LiveKit identity) */
  id: string;
  displayName: string;
  isLocal: boolean;
  speaking: boolean;
  /** 화면에 붙일 카메라 트랙. 없거나 꺼졌으면 null. video 요소의 srcObject로 쓴다 */
  camTrack: MediaStreamTrack | null;
  /** 이 사람이 공유 중인 화면. 없으면 null */
  screenTrack: MediaStreamTrack | null;
  micMuted: boolean;
}

export type CallConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface CallOptions {
  url: string;
  token: string;
  onPeersChange: (peers: Peer[]) => void;
  onSignal: (signal: Signal, fromParticipantId: string, fromRole: Role | null) => void;
  onConnectionChange: (state: CallConnectionState) => void;
}

export interface Call {
  /**
   * devices.ts에서 연 트랙을 그대로 내보낸다(LiveKit이 장치를 새로 열지 않게 한다 — 녹화와 같은 트랙이어야 한다).
   * 카메라는 simulcast를 켠다. 이미 내보낸 종류를 다시 부르면 교체한다.
   */
  publishMic(track: MediaStreamTrack): Promise<void>;
  publishCam(track: MediaStreamTrack): Promise<void>;
  /** 화면 공유를 내보낸다. audio가 있으면 화면 공유 소리로 같이 내보낸다 */
  publishScreen(video: MediaStreamTrack, audio: MediaStreamTrack | null): Promise<void>;
  /** 화면 공유 송출만 내린다. 트랙을 stop 하지 않는다(녹화기가 쓰고 있을 수 있다) */
  unpublishScreen(): Promise<void>;
  /**
   * 음소거·카메라 끄기를 상대에게 알린다(Peer.micMuted, camTrack=null로 보이게).
   * 트랙 자체는 멈추지 않는다 — 호출하는 쪽이 track.enabled를 바꾼다. 녹화가 끊기면 안 되므로 LiveKit의 장치 정지형 mute를 쓰지 않는다.
   */
  setMicMuted(muted: boolean): Promise<void>;
  setCamOff(off: boolean): Promise<void>;
  /**
   * 통화로 내보내는 카메라에만 배경 흐림·없애기를 건다(상대와 내 타일에 보이는 영상). 녹화기는 원본 트랙을 따로 쓰므로 영향이 없다.
   * 처리 모델은 처음 켤 때 내려받는다. 카메라를 아직 내보내지 않았거나 브라우저가 지원하지 않으면 throw.
   */
  setCamBackground(mode: BackgroundMode): Promise<void>;
  /** 모든 참가자에게 신뢰성 있는(reliable) 데이터 메시지로 보낸다. 토픽은 SIGNAL_TOPIC */
  sendSignal(signal: Signal): Promise<void>;
  /** 나를 포함한 현재 참가자. 들어온 순서 */
  peers(): Peer[];
  disconnect(): Promise<void>;
}

function toCallState(state: ConnectionState): CallConnectionState {
  switch (state) {
    case ConnectionState.Connecting:
      return 'connecting';
    case ConnectionState.Connected:
      return 'connected';
    case ConnectionState.Reconnecting:
    case ConnectionState.SignalReconnecting:
      return 'reconnecting';
    default:
      return 'disconnected';
  }
}

/** LiveKit AccessToken metadata에서 서버가 서명해 넣은 role을 읽는다 */
function roleFromMetadata(metadata: string | undefined): Role | null {
  if (!metadata) return null;
  try {
    const parsed = JSON.parse(metadata) as { role?: unknown } | null;
    if (parsed && typeof parsed === 'object' && (parsed.role === 'host' || parsed.role === 'guest')) {
      return parsed.role;
    }
  } catch {
    // 잘못된 metadata는 무시
  }
  return null;
}

/** 구독 중이고 꺼지지(mute) 않은 트랙만 돌려준다 */
function liveTrack(publication: TrackPublication | undefined): MediaStreamTrack | null {
  if (!publication || publication.isMuted || !publication.track) return null;
  return publication.track.mediaStreamTrack;
}

function toPeer(participant: Participant, isLocal: boolean): Peer {
  const mic = participant.getTrackPublication(Track.Source.Microphone);
  return {
    id: participant.identity,
    displayName: participant.name || participant.identity,
    isLocal,
    speaking: participant.isSpeaking,
    camTrack: liveTrack(participant.getTrackPublication(Track.Source.Camera)),
    screenTrack: liveTrack(participant.getTrackPublication(Track.Source.ScreenShare)),
    // 마이크를 아직 내보내지 않았으면 상대에게 들리지 않으므로 음소거로 본다
    micMuted: mic ? mic.isMuted : true,
  };
}

/**
 * 방에 연결하고 Call을 돌려준다.
 * - 상대의 오디오 트랙(마이크·화면 공유 소리)은 구독되는 즉시 숨긴 audio 요소로 재생하고, 구독이 풀리면 요소를 지운다.
 *   자동 재생이 막히면 다음 사용자 클릭 때 room.startAudio()를 부른다.
 * - 참가자 입장·퇴장, 트랙 구독·해제·mute, 말하는 사람 변화마다 onPeersChange를 부른다.
 * - SIGNAL_TOPIC 데이터 메시지는 decodeSignal로 풀어 onSignal에 넘긴다(풀리지 않으면 버린다).
 * - 끊기면 LiveKit이 재연결하는 동안 'reconnecting', 포기하면 'disconnected'.
 * - adaptiveStream은 끄고 dynacast를 켠다. 상대 카메라 층은 인원·화면 공유에 따라 고른다(remoteCameraQuality).
 */
export async function connectCall(options: CallOptions): Promise<Call> {
  const room = new Room({
    // adaptiveStream은 track.attach()로 붙인 요소가 없으면 상대 영상을 멈춘다. 이 모듈은 MediaStreamTrack을 srcObject로 넘기므로 끈다
    adaptiveStream: false,
    dynacast: true,
    // 내보낸 트랙은 녹화기와 같은 트랙이다. 송출을 내려도(서버가 내리거나 화면 공유가 끝나도) LiveKit이 stop 하지 않게 한다
    stopLocalTrackOnUnpublish: false,
    // LiveKit 기본 동작은 페이지를 떠날 때 트랙까지 stop 한다. 아래 pagehide에서 트랙을 남긴 채 직접 끊는다
    disconnectOnPageLeave: false,
  });

  const emitPeers = () => {
    applyRemoteCameraQuality();
    options.onPeersChange(peers());
  };

  /** 인원·화면 공유가 바뀔 때마다 상대 카메라를 받을 층을 다시 고른다(emitPeers가 부른다) */
  function applyRemoteCameraQuality(): void {
    const all: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
    const sharing = all.some((participant) => liveTrack(participant.getTrackPublication(Track.Source.ScreenShare)) !== null);
    const quality = remoteCameraQuality(all.length, sharing);
    for (const participant of room.remoteParticipants.values()) {
      const camera = participant.getTrackPublication(Track.Source.Camera);
      if (camera?.isSubscribed && camera.videoQuality !== quality) camera.setVideoQuality(quality);
    }
  }

  function peers(): Peer[] {
    const entries: { participant: Participant; isLocal: boolean }[] = [
      { participant: room.localParticipant, isLocal: true },
      ...[...room.remoteParticipants.values()].map((participant) => ({ participant, isLocal: false })),
    ];
    // 입장 시각순. 시각을 모르는 참가자는 뒤로 보내고, 같으면 원래 순서를 지킨다
    const joined = (participant: Participant) => participant.joinedAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return entries
      .map((entry, index) => ({ ...entry, index, at: joined(entry.participant) }))
      .sort((a, b) => a.at - b.at || a.index - b.index)
      .map((entry) => toPeer(entry.participant, entry.isLocal));
  }

  // ── 상대 소리 재생 ─────────────────────────────────────────
  const audioElements = new Map<RemoteTrack, HTMLMediaElement>();

  function playRemoteAudio(track: RemoteTrack): void {
    if (track.kind !== Track.Kind.Audio || audioElements.has(track)) return;
    const element = track.attach();
    element.style.display = 'none';
    document.body.appendChild(element);
    audioElements.set(track, element);
  }

  function removeRemoteAudio(track: RemoteTrack): void {
    if (track.kind !== Track.Kind.Audio) return;
    for (const element of track.detach()) element.remove();
    audioElements.get(track)?.remove();
    audioElements.delete(track);
  }

  let unlockAudio: (() => void) | null = null;
  function armAudioUnlock(): void {
    if (room.canPlaybackAudio || unlockAudio) return;
    const handler = () => {
      document.removeEventListener('click', handler, true);
      unlockAudio = null;
      void room.startAudio().catch(() => undefined);
    };
    unlockAudio = handler;
    document.addEventListener('click', handler, true);
  }

  const onPageHide = () => {
    void room.disconnect(false);
  };

  function cleanup(): void {
    for (const [track, element] of audioElements) {
      track.detach();
      element.remove();
    }
    audioElements.clear();
    if (unlockAudio) document.removeEventListener('click', unlockAudio, true);
    unlockAudio = null;
    window.removeEventListener('pagehide', onPageHide);
  }

  // ── 방 이벤트 ─────────────────────────────────────────────
  room
    .on(RoomEvent.ConnectionStateChanged, (state) => options.onConnectionChange(toCallState(state)))
    .on(RoomEvent.Disconnected, () => cleanup())
    .on(RoomEvent.TrackSubscribed, (track) => {
      playRemoteAudio(track);
      emitPeers();
    })
    .on(RoomEvent.TrackUnsubscribed, (track) => {
      removeRemoteAudio(track);
      emitPeers();
    })
    .on(RoomEvent.AudioPlaybackStatusChanged, () => armAudioUnlock())
    .on(RoomEvent.ParticipantConnected, emitPeers)
    .on(RoomEvent.ParticipantDisconnected, emitPeers)
    .on(RoomEvent.ParticipantNameChanged, emitPeers)
    .on(RoomEvent.TrackPublished, emitPeers)
    .on(RoomEvent.TrackUnpublished, emitPeers)
    .on(RoomEvent.TrackMuted, emitPeers)
    .on(RoomEvent.TrackUnmuted, emitPeers)
    .on(RoomEvent.LocalTrackPublished, emitPeers)
    .on(RoomEvent.LocalTrackUnpublished, emitPeers)
    .on(RoomEvent.ActiveSpeakersChanged, emitPeers)
    .on(RoomEvent.DataReceived, (payload, participant, _kind, topic, _encryption, participantIdentity) => {
      if (topic !== SIGNAL_TOPIC) return;
      const signal = decodeSignal(payload);
      if (!signal) return;
      options.onSignal(signal, participant?.identity ?? participantIdentity ?? '', roleFromMetadata(participant?.metadata));
    });

  window.addEventListener('pagehide', onPageHide);
  try {
    await room.connect(options.url, options.token);
  } catch (err) {
    cleanup();
    throw err;
  }
  // 연결 전에 이미 구독된 소리가 있으면 재생을 붙인다
  for (const participant of room.remoteParticipants.values()) {
    for (const publication of participant.trackPublications.values()) {
      if (publication.track) playRemoteAudio(publication.track);
    }
  }
  armAudioUnlock();
  emitPeers();

  // ── 내 트랙 내보내기 ──────────────────────────────────────
  const local = room.localParticipant;

  async function publishOrReplace(
    track: MediaStreamTrack,
    source: Track.Source,
    publishOptions: { simulcast?: boolean; videoSimulcastLayers?: typeof CAM_SIMULCAST_LAYERS } = {},
  ): Promise<void> {
    const existing: LocalTrackPublication | undefined = local.getTrackPublication(source);
    if (existing?.track) {
      if (existing.track.mediaStreamTrack === track) return;
      // userProvidedTrack=true: 이전 트랙을 stop 하지 않고 송출만 바꾼다
      await existing.track.replaceTrack(track, true);
      emitPeers();
      return;
    }
    // MediaStreamTrack을 그대로 넘기면 LiveKit이 사용자 제공 트랙으로 감싸 장치를 다시 열거나 stop 하지 않는다
    await local.publishTrack(track, { source, ...publishOptions });
    emitPeers();
  }

  async function setMuted(source: Track.Source, muted: boolean): Promise<void> {
    const track = local.getTrackPublication(source)?.track;
    if (track) {
      // 사용자 제공 트랙의 LocalTrack.mute()는 stop 하지 않고 enabled만 내린다(호출자가 바꾸는 값과 같다)
      if (muted) await track.mute();
      else await track.unmute();
    }
    emitPeers();
  }

  // 배경 처리기는 카메라 트랙에 붙어 장치를 바꿔도(replaceTrack) 새 트랙으로 이어진다
  let backgroundProcessor: BackgroundProcessorWrapper | null = null;

  async function setCamBackground(mode: BackgroundMode): Promise<void> {
    const track = local.getTrackPublication(Track.Source.Camera)?.track as LocalVideoTrack | undefined;
    if (!track) throw new Error('카메라를 아직 내보내지 않았습니다.');
    if (mode === 'off') {
      if (track.getProcessor()) await track.stopProcessor();
      backgroundProcessor = null;
      emitPeers();
      return;
    }
    // 처리 모델(MediaPipe)이 무거워 배경을 켤 때만 불러온다
    const { BackgroundProcessor, supportsBackgroundProcessors } = await import('@livekit/track-processors');
    if (!supportsBackgroundProcessors()) throw new Error('이 브라우저는 배경 처리를 지원하지 않습니다.');
    const options: SwitchBackgroundProcessorOptions =
      mode === 'blur'
        ? { mode: 'background-blur', blurRadius: BLUR_RADIUS }
        : { mode: 'virtual-background', imagePath: PLAIN_BACKGROUND_IMAGE };
    if (backgroundProcessor && track.getProcessor() === backgroundProcessor) {
      await backgroundProcessor.switchTo(options);
    } else {
      backgroundProcessor = BackgroundProcessor(options);
      await track.setProcessor(backgroundProcessor);
    }
    emitPeers();
  }

  async function unpublishScreen(): Promise<void> {
    for (const source of [Track.Source.ScreenShare, Track.Source.ScreenShareAudio]) {
      const track = local.getTrackPublication(source)?.track;
      // false: 송출만 내리고 트랙은 stop 하지 않는다
      if (track) await local.unpublishTrack(track, false);
    }
    emitPeers();
  }

  return {
    publishMic: (track) => publishOrReplace(track, Track.Source.Microphone),
    publishCam: (track) =>
      publishOrReplace(track, Track.Source.Camera, { simulcast: true, videoSimulcastLayers: CAM_SIMULCAST_LAYERS }),

    async publishScreen(video, audio) {
      const current = local.getTrackPublication(Track.Source.ScreenShare)?.track?.mediaStreamTrack;
      if (current && current !== video) await unpublishScreen();
      await publishOrReplace(video, Track.Source.ScreenShare);
      if (audio) await publishOrReplace(audio, Track.Source.ScreenShareAudio);
    },

    unpublishScreen,

    setMicMuted: (muted) => setMuted(Track.Source.Microphone, muted),
    setCamOff: (off) => setMuted(Track.Source.Camera, off),

    setCamBackground,

    async sendSignal(signal) {
      // publishData는 SharedArrayBuffer가 아닌 Uint8Array만 받는다
      await local.publishData(new Uint8Array(encodeSignal(signal)), { reliable: true, topic: SIGNAL_TOPIC });
    },

    peers,

    async disconnect() {
      // false: 내 트랙을 stop 하지 않는다(녹화기가 아직 쓰고 있을 수 있다)
      await room.disconnect(false);
      cleanup();
    },
  };
}
