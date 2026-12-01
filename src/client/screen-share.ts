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

/**
 * getDisplayMedia로 창·탭을 고르게 한다: monitorTypeSurfaces 'exclude', selfBrowserSurface 'exclude', 소리는 요청하되 없어도 된다.
 * 프레임은 30fps ideal, 해상도는 원본 그대로. 그래도 화면 전체(displaySurface 'monitor')가 골라졌으면 트랙을 멈추고 null을 돌려준다.
 * 사용자가 취소했으면 null. 맥 화면 기록 권한이 없어 실패했으면 throw(사람이 읽을 한국어 메시지 — 시스템 설정 위치 안내).
 */
export async function pickScreen(): Promise<PickedScreen | null> {
  throw new Error('미구현');
}
