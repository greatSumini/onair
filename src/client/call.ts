// 통화방 연결(LiveKit). 내 트랙을 내보내고, 상대의 소리를 이 페이지에서 재생하고(반향 제거가 그 소리를 지우려면 필수), 신호를 주고받는다.
import { Room } from 'livekit-client';
import { SIGNAL_TOPIC, decodeSignal, encodeSignal, type Signal } from '@/shared/signals';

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
  onSignal: (signal: Signal, fromParticipantId: string) => void;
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
  /** 모든 참가자에게 신뢰성 있는(reliable) 데이터 메시지로 보낸다. 토픽은 SIGNAL_TOPIC */
  sendSignal(signal: Signal): Promise<void>;
  /** 나를 포함한 현재 참가자. 들어온 순서 */
  peers(): Peer[];
  disconnect(): Promise<void>;
}

/**
 * 방에 연결하고 Call을 돌려준다.
 * - 상대의 오디오 트랙(마이크·화면 공유 소리)은 구독되는 즉시 숨긴 audio 요소로 재생하고, 구독이 풀리면 요소를 지운다.
 *   자동 재생이 막히면 다음 사용자 클릭 때 room.startAudio()를 부른다.
 * - 참가자 입장·퇴장, 트랙 구독·해제·mute, 말하는 사람 변화마다 onPeersChange를 부른다.
 * - SIGNAL_TOPIC 데이터 메시지는 decodeSignal로 풀어 onSignal에 넘긴다(풀리지 않으면 버린다).
 * - 끊기면 LiveKit이 재연결하는 동안 'reconnecting', 포기하면 'disconnected'.
 * - adaptiveStream·dynacast를 켠다.
 */
export async function connectCall(options: CallOptions): Promise<Call> {
  void options;
  void Room;
  void SIGNAL_TOPIC;
  void decodeSignal;
  void encodeSignal;
  throw new Error('미구현');
}
