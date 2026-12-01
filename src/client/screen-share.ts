// 화면 공유 고르기. 창·탭만 고를 수 있게 한다(화면 전체는 알림·메신저가 찍힌다).

export interface PickedScreen {
  video: MediaStreamTrack;
  /** 탭 소리 등. 사용자가 소리 공유를 안 골랐거나 창 공유면 null */
  audio: MediaStreamTrack | null;
  /** 'window' | 'browser'(탭) */
  surface: string;
  /** 사용자가 브라우저의 "공유 중지"를 누르거나 창이 닫혀 트랙이 끝났을 때 한 번 부른다 */
  onEnded(callback: () => void): void;
  /** 두 트랙을 stop 한다 */
  stop(): void;
}

/** lib.dom에 아직 없는 Chrome 전용 getDisplayMedia 옵션 */
interface ChromeDisplayMediaOptions extends DisplayMediaStreamOptions {
  monitorTypeSurfaces?: 'include' | 'exclude';
  selfBrowserSurface?: 'include' | 'exclude';
}

const MAC_PERMISSION_MESSAGE =
  '맥의 화면 기록 권한이 없어 화면 공유를 시작하지 못했습니다. ' +
  '시스템 설정 → 개인정보 보호 및 보안 → 화면 및 시스템 오디오 기록에서 Google Chrome을 켠 뒤, Chrome을 완전히 종료했다가 다시 열어 주세요.';

/**
 * getDisplayMedia로 창·탭을 고르게 한다: monitorTypeSurfaces 'exclude', selfBrowserSurface 'exclude', 소리는 요청하되 없어도 된다.
 * 프레임은 30fps ideal, 해상도는 원본 그대로. 그래도 화면 전체(displaySurface 'monitor')가 골라졌으면 트랙을 멈추고 null을 돌려준다.
 * 사용자가 취소했으면 null. 맥 화면 기록 권한이 없어 실패했으면 throw(사람이 읽을 한국어 메시지 — 시스템 설정 위치 안내).
 */
export async function pickScreen(): Promise<PickedScreen | null> {
  const options: ChromeDisplayMediaOptions = {
    // 해상도 제약을 주지 않아 원본 해상도로 받는다
    video: { frameRate: { ideal: 30 } },
    audio: true,
    monitorTypeSurfaces: 'exclude',
    selfBrowserSurface: 'exclude',
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(options);
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    const message = err instanceof Error ? err.message : String(err);
    // Chrome은 OS 권한 거부를 "Permission denied by system"으로, 사용자 취소를 "Permission denied"로 알린다
    if (name === 'NotAllowedError' && /system/i.test(message)) throw new Error(MAC_PERMISSION_MESSAGE);
    if (name === 'NotAllowedError' || name === 'AbortError') return null;
    if (name === 'NotReadableError') throw new Error(MAC_PERMISSION_MESSAGE);
    throw new Error(`화면 공유를 시작하지 못했습니다: ${message}`);
  }

  const video = stream.getVideoTracks()[0];
  const audio = stream.getAudioTracks()[0] ?? null;
  if (!video) {
    for (const track of stream.getTracks()) track.stop();
    return null;
  }

  const surface = video.getSettings().displaySurface ?? '';
  if (surface === 'monitor') {
    video.stop();
    audio?.stop();
    return null;
  }

  const endedCallbacks: (() => void)[] = [];
  let ended = false;
  // 브라우저의 "공유 중지"·창 닫힘은 video 트랙의 ended로 온다(track.stop()은 ended를 내지 않는다)
  video.addEventListener(
    'ended',
    () => {
      if (ended) return;
      ended = true;
      for (const callback of endedCallbacks.splice(0)) callback();
    },
    { once: true },
  );

  return {
    video,
    audio,
    surface,
    onEnded(callback) {
      if (ended) return;
      endedCallbacks.push(callback);
    },
    stop() {
      video.stop();
      audio?.stop();
    },
  };
}
