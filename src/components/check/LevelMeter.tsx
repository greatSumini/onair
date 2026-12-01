'use client';
// 마이크 입력 크기를 24세그먼트 방송용 LED VU 미터로 표시한다(입장 전 점검).
import { useEffect, useRef } from 'react';

export interface LevelMeterProps {
  /** 없으면 꺼진 LED 막대 */
  track: MediaStreamTrack | null;
}

const SEGMENTS = 24;
/** 이 dB 이하는 0, 0dB가 최대 */
const FLOOR_DB = -58;
/** 내려갈 때 프레임마다 남기는 비율 */
const FALL = 0.84;

function activeColor(index: number): string {
  if (index >= 21) return '#ef4444'; // 피크 레드
  if (index >= 16) return '#f59e0b'; // 주의 앰버
  return '#34d399'; // 적정 에메랄드
}

const DIM_COLOR = 'rgba(255, 255, 255, 0.08)';

export function LevelMeter({ track }: LevelMeterProps): React.ReactNode {
  const segRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const paint = (ratio: number) => {
      const lit = Math.round(ratio * SEGMENTS);
      for (let i = 0; i < SEGMENTS; i++) {
        const el = segRefs.current[i];
        if (!el) continue;
        el.style.backgroundColor = i < lit ? activeColor(i) : DIM_COLOR;
      }
    };

    paint(0);
    if (!track || track.readyState === 'ended') return;

    const context = new AudioContext();
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    // 사용자 동작 전에 만든 컨텍스트는 멈춰 있을 수 있어 첫 클릭·키 입력에서 깨운다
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
      paint(level);
      frame = requestAnimationFrame(tick);
    });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      source.disconnect();
      void context.close().catch(() => {});
      paint(0);
    };
  }, [track]);

  return (
    <div className="flex items-center gap-2.5" title="마이크 입력 크기" aria-hidden="true">
      <div className="grid flex-1 grid-cols-24 gap-[3px]">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              segRefs.current[i] = el;
            }}
            className="h-2 rounded-[2px] transition-colors duration-75"
            style={{ backgroundColor: DIM_COLOR }}
          />
        ))}
      </div>
      <span className="shrink-0 text-[11px] text-zinc-500">{track ? '입력 감지' : '대기'}</span>
    </div>
  );
}
