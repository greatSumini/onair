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
  /** 입력 트랙이 ended 되었을 때(장치 뽑힘 등) 정리 완료 후 호출 */
  onEnded?: (info: RecorderStopInfo) => void;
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

// 실측(/tmp/pr-research): Chrome의 video/mp4(avc1)는 조각이 timeslice와 무관하게 불규칙하게 나와 후보에서 뺀다.
// WebM은 timeslice마다 고르게 나온다. H.264(하드웨어 인코더) → VP9 → VP8 순.
const MIC_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm'];
const VIDEO_CANDIDATES = ['video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const VIDEO_AUDIO_CANDIDATES = [
  'video/webm;codecs=h264,opus',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/**
 * 종류별로 쓸 녹화 형식을 고른다.
 * 원칙: (1) 조각이 timeslice마다 고르게 나오고 이어 붙이면 재생되는 형식, (2) 하드웨어 인코더를 쓰는 H.264 우선,
 * (3) MediaRecorder.isTypeSupported가 false면 다음 후보. 마이크는 opus.
 */
export function pickMimeType(kind: TrackKind, hasAudio: boolean): string {
  const candidates = kind === 'mic' ? MIC_CANDIDATES : hasAudio ? VIDEO_AUDIO_CANDIDATES : VIDEO_CANDIDATES;
  const supported =
    typeof MediaRecorder !== 'undefined' ? candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) : undefined;
  if (!supported) throw new Error('이 브라우저는 녹화 형식을 지원하지 않습니다. 컴퓨터의 Chrome·Edge·웨일·Safari로 열어 주세요.');
  return supported;
}

/** Chrome이 받는 키프레임 간격 옵션(lib.dom 타입에는 아직 없다) */
type RecorderOptionsWithKeyFrame = MediaRecorderOptions & { videoKeyFrameIntervalDuration?: number };
/** 조각이 중간에 빠져도 다음 키프레임부터 다시 재생되게 2초마다 키프레임을 넣는다 */
const KEY_FRAME_INTERVAL_MS = 2000;

function videoBitrate(kind: TrackKind, width: number | null, height: number | null): number {
  const pixels = (width ?? 1280) * (height ?? 720);
  if (kind === 'cam') return pixels > 1280 * 720 ? 4_500_000 : 2_500_000;
  // screen: 해상도에 따라 3~8Mbps
  if (pixels <= 1280 * 720) return 3_000_000;
  if (pixels <= 1920 * 1080) return 5_000_000;
  return 8_000_000;
}

/**
 * 비트레이트: mic audioBitsPerSecond 128k, cam videoBitsPerSecond 약 4.5Mbps(1080p 기준, 720p 이하는 2.5Mbps),
 * screen은 해상도에 따라 3~8Mbps. 트랙의 enabled=false(음소거·카메라 끄기)는 녹화를 끊지 않는다 — 무음·검은 화면으로 이어진다.
 * 트랙이 ended 되면(장치 뽑힘, 화면 공유 중지) 스스로 stop과 같은 정리를 하고 onError는 부르지 않는다.
 */
export function createTrackRecorder(options: TrackRecorderOptions): TrackRecorder {
  const { kind, trackId, tracks, clock, onChunk, onError, onEnded } = options;
  const timesliceMs = options.timesliceMs ?? TIMESLICE_MS;

  const hasAudio = tracks.some((track) => track.kind === 'audio');
  const videoTrack = tracks.find((track) => track.kind === 'video') ?? null;

  let state: 'idle' | 'recording' | 'stopped' = 'idle';
  let startCalled = false;
  let started = false;
  let recorder: MediaRecorder | null = null;
  let seq = 0;
  let trackEnded = false;
  let stopCalledByCaller = false;
  let endedByTrack = false;
  let endedNotified = false;
  let stopRequestedAtMs: number | null = null;
  let stopInfo: RecorderStopInfo | null = null;
  let stopPromise: Promise<RecorderStopInfo> | null = null;
  let resolveStop: ((info: RecorderStopInfo) => void) | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const onTrackEnded = () => {
    trackEnded = true;
    if (stopCalledByCaller || stopRequestedAtMs !== null || stopInfo) return;
    endedByTrack = true;
    void stopInternal();
  };

  const detachTracks = () => {
    for (const track of tracks) track.removeEventListener('ended', onTrackEnded);
  };

  /** stop 이벤트(또는 오류 뒤 대체 타이머)에서 한 번만 정리한다 */
  const finalize = () => {
    if (stopInfo) return;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    detachTracks();
    state = 'stopped';
    const info: RecorderStopInfo = { endedAtMs: stopRequestedAtMs ?? clock.fromPerf(performance.now()), chunkCount: seq };
    stopInfo = info;
    resolveStop?.(info);
    const shouldNotifyEnded =
      started && !stopCalledByCaller && (endedByTrack || tracks.some((track) => track.readyState === 'ended'));
    if (shouldNotifyEnded && !endedNotified) {
      endedNotified = true;
      try {
        onEnded?.(info);
      } catch (error) {
        console.error('[recorder] onEnded 처리 중 오류', error);
      }
    }
  };

  function start(): Promise<RecorderStartInfo> {
    if (startCalled || state !== 'idle') return Promise.reject(new Error('녹화기는 한 번만 시작할 수 있습니다.'));
    startCalled = true;

    return new Promise<RecorderStartInfo>((resolve, reject) => {
      try {
        const settings = videoTrack?.getSettings();
        const width = settings?.width ?? null;
        const height = settings?.height ?? null;
        const mimeType = pickMimeType(kind, hasAudio);

        const recorderOptions: RecorderOptionsWithKeyFrame = { mimeType };
        if (kind === 'mic') {
          recorderOptions.audioBitsPerSecond = 128_000;
        } else {
          recorderOptions.videoBitsPerSecond = videoBitrate(kind, width, height);
          recorderOptions.videoKeyFrameIntervalDuration = KEY_FRAME_INTERVAL_MS;
          if (hasAudio) recorderOptions.audioBitsPerSecond = 128_000;
        }

        const media = new MediaRecorder(new MediaStream(tracks), recorderOptions);
        recorder = media;

        stopPromise = new Promise<RecorderStopInfo>((res) => {
          resolveStop = res;
        });

        media.addEventListener('dataavailable', (event) => {
          if (!event.data || event.data.size === 0) return;
          const current = seq++;
          try {
            onChunk(current, event.data);
          } catch (error) {
            console.error('[recorder] onChunk 처리 중 오류', error);
          }
        });

        media.addEventListener('start', () => {
          started = true;
          state = 'recording';
          resolve({
            mimeType: media.mimeType || mimeType,
            startedAtMs: clock.fromPerf(performance.now()),
            hasAudio,
            width,
            height,
          });
        });

        media.addEventListener('stop', () => {
          finalize();
          if (!started) reject(new Error('녹화기가 시작되기 전에 멈췄습니다.'));
        });

        media.addEventListener('error', (event) => {
          const raw = (event as Event & { error?: unknown }).error;
          const error = raw instanceof Error ? raw : new Error('녹화기 오류로 녹화가 멈췄습니다.');
          if (!started) reject(error);
          if (!trackEnded) onError?.(error);
          if (stopRequestedAtMs === null) stopRequestedAtMs = clock.fromPerf(performance.now());
          if (media.state !== 'inactive') {
            try {
              media.stop();
            } catch {
              // 이미 멈추는 중이면 무시
            }
          }
          // stop 이벤트가 끝내 오지 않아도 stop()을 기다리는 쪽이 멈추지 않게 한다
          fallbackTimer ??= setTimeout(finalize, 3000);
        });

        for (const track of tracks) track.addEventListener('ended', onTrackEnded);
        if (tracks.some((track) => track.readyState === 'ended')) {
          detachTracks();
          throw new Error('녹화할 장치가 이미 꺼져 있습니다.');
        }

        media.start(timesliceMs);
      } catch (error) {
        detachTracks();
        state = 'stopped';
        stopInfo = { endedAtMs: clock.fromPerf(performance.now()), chunkCount: 0 };
        stopPromise = Promise.resolve(stopInfo);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  function stopInternal(): Promise<RecorderStopInfo> {
    if (stopInfo) return Promise.resolve(stopInfo);
    if (!recorder || !stopPromise) {
      // 시작하지 않은 녹화기: 조각 없이 멈춘 상태로 둔다
      state = 'stopped';
      startCalled = true;
      stopInfo = { endedAtMs: clock.fromPerf(performance.now()), chunkCount: 0 };
      return Promise.resolve(stopInfo);
    }
    if (stopRequestedAtMs === null) stopRequestedAtMs = clock.fromPerf(performance.now());
    if (recorder.state !== 'inactive') {
      try {
        // 마지막 dataavailable이 stop 이벤트보다 먼저 온다. stop 이벤트에서 resolve 한다
        recorder.stop();
      } catch {
        finalize();
      }
    } else {
      // 트랙 종료 등으로 이미 inactive가 된 경우 stop 이벤트를 기다리되 안 오면 강제 정리한다
      fallbackTimer ??= setTimeout(finalize, 3000);
    }
    return stopPromise;
  }

  function stop(): Promise<RecorderStopInfo> {
    stopCalledByCaller = true;
    return stopInternal();
  }

  return {
    trackId,
    kind,
    start,
    stop,
    get state() {
      return state;
    },
  };
}
