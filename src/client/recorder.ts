// 트랙 하나를 MediaRecorder로 녹화해 일정 길이 조각으로 내보낸다. 약속: 조각을 번호 순서로 이어 붙이면 재생되는 파일 하나가 된다.
import { TIMESLICE_MS } from '@/shared/signals';
import type { TrackId, TrackKind } from '@/shared/types';
import type { ServerClock } from './clock';

export interface TrackRecorderOptions {
  kind: TrackKind;
  trackId: TrackId;
  /** 녹화할 트랙들. mic=오디오 1개, cam=비디오 1개, screen=비디오 1개(+탭 소리 오디오 0~1개) */
  tracks: MediaStreamTrack[];
  clock: ServerClock;
  /** 기본 TIMESLICE_MS */
  timesliceMs?: number;
  /** 조각이 나올 때마다 seq 0부터 순서대로 부른다. 크기 0인 조각은 부르지 않고 seq도 올리지 않는다 */
  onChunk: (seq: number, blob: Blob) => void;
  /** 녹화기가 오류로 멈췄을 때 */
  onError?: (error: Error) => void;
}

export interface RecorderStartInfo {
  mimeType: string;
  /** MediaRecorder의 start 이벤트가 온 순간의 서버 시각 */
  startedAtMs: number;
  hasAudio: boolean;
  width: number | null;
  height: number | null;
}

export interface RecorderStopInfo {
  endedAtMs: number;
  /** onChunk로 내보낸 조각 수 */
  chunkCount: number;
}

export interface TrackRecorder {
  readonly trackId: TrackId;
  readonly kind: TrackKind;
  /** 녹화기를 켠다. start 이벤트가 온 뒤에 resolve 한다. 두 번 부르면 throw */
  start(): Promise<RecorderStartInfo>;
  /** 마지막 조각까지 onChunk로 내보낸 뒤 resolve 한다. 이미 멈췄으면 같은 값을 다시 돌려준다 */
  stop(): Promise<RecorderStopInfo>;
  readonly state: 'idle' | 'recording' | 'stopped';
}

/**
 * 종류별로 쓸 녹화 형식을 고른다. docs/research/notes.md의 실측 결론을 따른다.
 * 원칙: (1) 조각이 timeslice마다 고르게 나오고 이어 붙이면 재생되는 형식, (2) 하드웨어 인코더를 쓰는 H.264 우선,
 * (3) MediaRecorder.isTypeSupported가 false면 다음 후보. 마이크는 opus.
 */
export function pickMimeType(kind: TrackKind, hasAudio: boolean): string {
  void kind;
  void hasAudio;
  throw new Error('미구현');
}

/**
 * 비트레이트: mic audioBitsPerSecond 128k, cam videoBitsPerSecond 약 4.5Mbps(1080p 기준, 720p 이하는 2.5Mbps),
 * screen은 해상도에 따라 3~8Mbps. 트랙의 enabled=false(음소거·카메라 끄기)는 녹화를 끊지 않는다 — 무음·검은 화면으로 이어진다.
 * 트랙이 ended 되면(장치 뽑힘, 화면 공유 중지) 스스로 stop과 같은 정리를 하고 onError는 부르지 않는다.
 */
export function createTrackRecorder(options: TrackRecorderOptions): TrackRecorder {
  void options;
  void TIMESLICE_MS;
  throw new Error('미구현');
}
