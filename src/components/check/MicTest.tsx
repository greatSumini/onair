'use client';
// "5초 녹음해 듣기" — 마이크를 5초 녹음해 바로 들려준다(입장 전 점검).

export interface MicTestProps {
  track: MediaStreamTrack | null;
}

/**
 * 버튼 하나: [5초 녹음해 듣기] → 녹음 중 남은 초 표시 → 끝나면 자동 재생, 다시 누르면 새로 녹음.
 * MediaRecorder(audio/webm;codecs=opus)로 track의 clone을 녹음하고, 끝나면 clone만 stop 한다(원본 트랙은 건드리지 않는다).
 */
export function MicTest(props: MicTestProps): React.ReactNode {
  void props;
  throw new Error('미구현');
}
