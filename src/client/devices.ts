// 마이크·카메라 장치를 찾고 여는 곳. 여기서 연 트랙 하나를 통화 송출과 녹화가 같이 쓴다.

export interface DeviceOption {
  deviceId: string;
  label: string;
}

export interface CheckResult {
  displayName: string;
  /** 열려 있는 트랙. 녹화실이 그대로 이어 쓴다(다시 열지 않는다) */
  mic: MediaStreamTrack;
  cam: MediaStreamTrack;
}

/** UA에 Chrome이 있고 Edge·Opera·삼성 브라우저가 아니며 모바일이 아니면 true */
export function isDesktopChrome(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (!/Chrome\//.test(ua)) return false;
  if (/Edg\/|OPR\/|SamsungBrowser\//.test(ua)) return false;
  if (/Mobi|Android/.test(ua)) return false;
  return true;
}

/** getUserMedia 오류를 사람이 읽을 한국어 메시지로 바꾼다. name은 원래 값을 유지해 호출한 쪽이 구분할 수 있게 한다 */
function toKoreanError(error: unknown, what: string): Error {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  let message: string;
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      message = `${what} 권한이 거부되었습니다. 주소창 왼쪽 아이콘에서 ${what} 권한을 허용한 뒤 새로고침하세요.`;
      break;
    case 'NotFoundError':
      message = `${what}를 찾지 못했습니다. 장치가 연결되어 있는지 확인하세요.`;
      break;
    case 'NotReadableError':
    case 'AbortError':
      message = `${what}를 열 수 없습니다. 다른 프로그램(Zoom 등)이 쓰고 있으면 닫고 다시 시도하세요.`;
      break;
    case 'OverconstrainedError':
      message = `고른 ${what}를 열 수 없습니다. 다른 장치를 골라 보세요.`;
      break;
    default:
      message = `${what}를 여는 중 오류가 났습니다${error instanceof Error && error.message ? `: ${error.message}` : '.'}`;
  }
  const result = new Error(message, { cause: error });
  if (name) result.name = name;
  return result;
}

const isPermissionError = (error: unknown) =>
  error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');

/**
 * 권한을 한 번 요청한 뒤(라벨이 비어 있을 때만 getUserMedia로 잠깐 열고 닫는다) 입력 장치 목록을 돌려준다.
 * deviceId가 'default'·'communications'인 중복 항목은 빼고, 시스템 기본 장치를 맨 앞에 "(시스템 기본)"을 붙여 둔다.
 * 권한이 거부되면 throw(메시지는 사람이 읽을 한국어).
 */
export async function listDevices(): Promise<{ mics: DeviceOption[]; cams: DeviceOption[] }> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    throw new Error('이 브라우저에서는 마이크·카메라를 쓸 수 없습니다. 데스크톱 Chrome으로 열어 주세요.');
  }

  let devices = await navigator.mediaDevices.enumerateDevices();
  const hasMic = devices.some((d) => d.kind === 'audioinput');
  const hasCam = devices.some((d) => d.kind === 'videoinput');
  const needsPermission = devices.some((d) => (d.kind === 'audioinput' || d.kind === 'videoinput') && !d.label);

  if (needsPermission && (hasMic || hasCam)) {
    const stopAll = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());
    try {
      stopAll(await navigator.mediaDevices.getUserMedia({ audio: hasMic, video: hasCam }));
    } catch (error) {
      if (isPermissionError(error)) throw toKoreanError(error, '마이크·카메라');
      // 한쪽 장치만 문제일 수 있어 따로 열어 본다. 둘 다 못 열면 오류를 알린다
      let opened = false;
      let failure: unknown = error;
      for (const constraints of [{ audio: true }, { video: true }] as MediaStreamConstraints[]) {
        if ((constraints.audio && !hasMic) || (constraints.video && !hasCam)) continue;
        try {
          stopAll(await navigator.mediaDevices.getUserMedia(constraints));
          opened = true;
        } catch (inner) {
          if (isPermissionError(inner)) throw toKoreanError(inner, '마이크·카메라');
          failure = inner;
        }
      }
      if (!opened) throw toKoreanError(failure, '마이크·카메라');
    }
    devices = await navigator.mediaDevices.enumerateDevices();
  }

  const pick = (kind: MediaDeviceKind, fallbackName: string): DeviceOption[] => {
    const seen = new Set<string>();
    const options: DeviceOption[] = [];
    // 'default' 항목은 OS에 지금 기본으로 설정된 장치를 가리킨다. 같은 groupId의 실제 장치를 맨 앞에 둬,
    // 저장된 선택이 없을 때 목록 첫 항목(맥에서는 iPhone 연속성 마이크일 수 있다)이 아니라 시스템 기본을 고르게 한다.
    const systemDefault = devices.find((d) => d.kind === kind && d.deviceId === 'default');
    const isSystemDefault = (d: MediaDeviceInfo) =>
      Boolean(systemDefault?.groupId) && d.groupId === systemDefault?.groupId && d.deviceId !== 'default';
    const ordered = [...devices.filter((d) => isSystemDefault(d)), ...devices.filter((d) => !isSystemDefault(d))];
    for (const device of ordered) {
      if (device.kind !== kind) continue;
      if (device.deviceId === 'default' || device.deviceId === 'communications') continue;
      if (!device.deviceId || seen.has(device.deviceId)) continue;
      seen.add(device.deviceId);
      const label = device.label || `${fallbackName} ${options.length + 1}`;
      options.push({ deviceId: device.deviceId, label: isSystemDefault(device) ? `${label} (시스템 기본)` : label });
    }
    return options;
  };

  return { mics: pick('audioinput', '마이크'), cams: pick('videoinput', '카메라') };
}

/**
 * 마이크 트랙을 연다. echoCancellation·noiseSuppression·autoGainControl 모두 true, channelCount 1, sampleRate 48000(ideal).
 * deviceId가 있으면 exact로 고른다. 반향 제거는 이 프로그램의 핵심 전제라 끄는 옵션을 두지 않는다.
 */
export async function openMic(deviceId?: string): Promise<MediaStreamTrack> {
  const audio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
    sampleRate: { ideal: 48000 },
  };
  if (deviceId) audio.deviceId = { exact: deviceId };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    return stream.getAudioTracks()[0];
  } catch (error) {
    throw toKoreanError(error, '마이크');
  }
}

/** 카메라 트랙을 연다. 1920×1080 30fps를 ideal로 요청한다(안 되면 장치가 주는 대로). */
export async function openCam(deviceId?: string): Promise<MediaStreamTrack> {
  const video: MediaTrackConstraints = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30 },
  };
  if (deviceId) video.deviceId = { exact: deviceId };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video });
    return stream.getVideoTracks()[0];
  } catch (error) {
    throw toKoreanError(error, '카메라');
  }
}

/** navigator.storage.estimate()의 quota − usage. 알 수 없으면 null */
export async function diskFreeBytes(): Promise<number | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { quota, usage } = await navigator.storage.estimate();
    if (quota == null || usage == null) return null;
    return Math.max(0, quota - usage);
  } catch {
    return null;
  }
}

/** 장치가 꽂히거나 빠질 때 부른다. 돌려준 함수를 부르면 구독을 끊는다 */
export function onDeviceChange(callback: () => void): () => void {
  const mediaDevices = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!mediaDevices) return () => {};
  const listener = () => callback();
  mediaDevices.addEventListener('devicechange', listener);
  return () => mediaDevices.removeEventListener('devicechange', listener);
}
