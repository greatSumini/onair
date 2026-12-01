'use client';
// 마이크 입력 크기를 막대로 보여 준다(입장 전 점검). 시안 2-check.html의 입력 막대.

export interface LevelMeterProps {
  /** 없으면 빈 막대 */
  track: MediaStreamTrack | null;
}

/** AudioContext + AnalyserNode로 RMS를 재서 requestAnimationFrame마다 막대 너비를 바꾼다. 언마운트 때 컨텍스트를 닫는다. 트랙은 stop 하지 않는다 */
export function LevelMeter(props: LevelMeterProps): React.ReactNode {
  void props;
  throw new Error('미구현');
}
