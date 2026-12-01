'use client';
// 마이크 입력 크기를 막대로 보여 준다(입장 전 점검). 시안 2-check.html의 입력 막대.
import { useEffect, useRef } from 'react';

export interface LevelMeterProps {
  /** 없으면 빈 막대 */
  track: MediaStreamTrack | null;
}

/** 이 dB 이하는 빈 막대, 0dB가 꽉 찬 막대 */
const FLOOR_DB = -60;
/** 막대가 내려갈 때 프레임마다 남기는 비율(올라갈 때는 바로 따라간다) */
const FALL = 0.85;

/** AudioContext + AnalyserNode로 RMS를 재서 requestAnimationFrame마다 막대 너비를 바꾼다. 언마운트 때 컨텍스트를 닫는다. 트랙은 stop 하지 않는다 */
export function LevelMeter(props: LevelMeterProps): React.ReactNode {
  const { track } = props;
  const barRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    bar.style.width = '0%';
    if (!track || track.readyState === 'ended') return;

    const context = new AudioContext();
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    // 사용자 동작 전에 만든 컨텍스트는 멈춰 있을 수 있어 첫 클릭·키 입력에서 다시 깨운다
    const resume = () => void context.resume().catch(() => {});
    if (context.state === 'suspended') {
      resume();
      window.addEventListener('pointerdown', resume, { once: true });
      window.addEventListener('keydown', resume, { once: true });
    }

    let level = 0;
    let frame = requestAnimationFrame(function tick() {
      let target = 0;
      if (track.enabled && track.readyState === 'live') {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const s of samples) sum += s * s;
        const rms = Math.sqrt(sum / samples.length);
        const db = rms > 0 ? 20 * Math.log10(rms) : FLOOR_DB;
        target = Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB));
      }
      level = target > level ? target : level * FALL + target * (1 - FALL);
      bar.style.width = `${(level * 100).toFixed(1)}%`;
      frame = requestAnimationFrame(tick);
    });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      source.disconnect();
      void context.close().catch(() => {});
      bar.style.width = '0%';
    };
  }, [track]);

  return (
    <div className="meter" title="마이크 입력 크기" aria-hidden="true">
      <i ref={barRef} style={{ width: '0%' }} />
    </div>
  );
}
