// 녹화실의 한 사람분 동작을 묶는 곳: 통화 연결 + 트랙별 녹화기 + 업로드 큐 + 녹화 시작·정지 신호. 화면은 이 객체의 상태만 그린다.
import type { CheckResult } from '@/screens/CheckScreen';
import type { Role, Take, UploadSnapshot, Episode } from '@/shared/types';
import { api, getParticipantId } from './api';
import { connectCall, type CallConnectionState, type Peer } from './call';
import { openChunkStore } from './chunk-store';
import { syncClock, type ServerClock } from './clock';
import { createTrackRecorder } from './recorder';
import { pickScreen } from './screen-share';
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

export async function startSession(options: StartSessionOptions): Promise<Session> {
  void [options, api, getParticipantId, connectCall, openChunkStore, syncClock, createTrackRecorder, pickScreen, createPeerStatusBoard, deriveUploadStatus, createUploader];
  throw new Error('미구현');
}
