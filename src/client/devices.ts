// 마이크·카메라 장치를 찾고 여는 곳. 여기서 연 트랙 하나를 통화 송출과 녹화가 같이 쓴다.

export interface DeviceOption {
  deviceId: string;
  label: string;
}

/** UA에 Chrome이 있고 Edge·Opera·삼성 브라우저가 아니며 모바일이 아니면 true */
export function isDesktopChrome(): boolean {
  throw new Error('미구현');
}

/**
 * 권한을 한 번 요청한 뒤(라벨이 비어 있을 때만 getUserMedia로 잠깐 열고 닫는다) 입력 장치 목록을 돌려준다.
 * deviceId가 'default'·'communications'인 중복 항목은 뺀다. 권한이 거부되면 throw(메시지는 사람이 읽을 한국어).
 */
export async function listDevices(): Promise<{ mics: DeviceOption[]; cams: DeviceOption[] }> {
  throw new Error('미구현');
}

/**
 * 마이크 트랙을 연다. echoCancellation·noiseSuppression·autoGainControl 모두 true, channelCount 1, sampleRate 48000(ideal).
 * deviceId가 있으면 exact로 고른다. 반향 제거는 이 프로그램의 핵심 전제라 끄는 옵션을 두지 않는다.
 */
export async function openMic(deviceId?: string): Promise<MediaStreamTrack> {
  void deviceId;
  throw new Error('미구현');
}

/** 카메라 트랙을 연다. 1920×1080 30fps를 ideal로 요청한다(안 되면 장치가 주는 대로). */
export async function openCam(deviceId?: string): Promise<MediaStreamTrack> {
  void deviceId;
  throw new Error('미구현');
}

/** navigator.storage.estimate()의 quota − usage. 알 수 없으면 null */
export async function diskFreeBytes(): Promise<number | null> {
  throw new Error('미구현');
}

/** 장치가 꽂히거나 빠질 때 부른다. 돌려준 함수를 부르면 구독을 끊는다 */
export function onDeviceChange(callback: () => void): () => void {
  void callback;
  throw new Error('미구현');
}
