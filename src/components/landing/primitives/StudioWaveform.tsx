'use client';
// 21st.dev @ElevenLabs-crawled/waveform (#8607) 기반 Canvas 오디오 파형 프리미티브.
// 결정적 시드·자연스러운 화자 발화 패턴·일시정지·prefers-reduced-motion·Retina DPR 스케일링 정제.
import { useEffect, useMemo, useRef, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

function seededNoise(seed: number, index: number): number {
  const x = Math.sin(seed * 9301 + index * 49297 + 233) * 10000;
  return x - Math.floor(x);
}

/** 팟캐스트 화자 발화처럼 휴지(쉼)와 음절 에너지가 섞인 결정적 파형 샘플을 생성한다. */
export function buildSpeechPattern(length: number, seed: number, speechDensity = 0.65): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    const phraseWave = Math.sin(i * 0.14 + seed * 3.1) * 0.5 + 0.5;
    const syllable = Math.abs(Math.sin(i * 0.62 + seed * 1.7));
    const jitter = seededNoise(seed, i);
    const active = phraseWave > 1 - speechDensity ? 1 : 0.12;
    const amp = active * (0.18 + syllable * 0.45 + jitter * 0.37);
    out.push(Math.max(0.06, Math.min(0.98, amp)));
  }
  return out;
}

export type WaveformProps = HTMLAttributes<HTMLDivElement> & {
  data?: number[];
  barWidth?: number;
  barGap?: number;
  barRadius?: number;
  barColor?: string;
  fadeEdges?: boolean;
  fadeWidth?: number;
  height?: string | number;
};

export function Waveform({
  data = [],
  barWidth = 3,
  barGap = 2,
  barRadius = 1.5,
  barColor = '#E4E4E7',
  fadeEdges = true,
  fadeWidth = 20,
  height = 48,
  className,
  ...props
}: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const heightStyle = typeof height === 'number' ? `${height}px` : height;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const renderWaveform = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const step = barWidth + barGap;
      const barCount = Math.max(1, Math.floor(rect.width / step));
      const centerY = rect.height / 2;

      for (let i = 0; i < barCount; i++) {
        const dataIndex = data.length > 0 ? Math.floor((i / barCount) * data.length) : 0;
        const value = data[dataIndex] ?? 0.1;
        const barHeight = Math.max(3, value * rect.height * 0.84);
        const x = i * step;
        const y = centerY - barHeight / 2;

        ctx.fillStyle = barColor;
        ctx.globalAlpha = 0.28 + value * 0.72;

        if (barRadius > 0 && typeof ctx.roundRect === 'function') {
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, barRadius);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, barWidth, barHeight);
        }
      }

      if (fadeEdges && fadeWidth > 0) {
        const gradient = ctx.createLinearGradient(0, 0, rect.width, 0);
        const fadePercent = Math.min(0.18, fadeWidth / rect.width);
        gradient.addColorStop(0, 'rgba(255,255,255,1)');
        gradient.addColorStop(fadePercent, 'rgba(255,255,255,0)');
        gradient.addColorStop(1 - fadePercent, 'rgba(255,255,255,0)');
        gradient.addColorStop(1, 'rgba(255,255,255,1)');

        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.globalCompositeOperation = 'source-over';
      }

      ctx.globalAlpha = 1;
    };

    const resizeObserver = new ResizeObserver(renderWaveform);
    resizeObserver.observe(container);
    renderWaveform();

    return () => resizeObserver.disconnect();
  }, [data, barWidth, barGap, barRadius, barColor, fadeEdges, fadeWidth]);

  return (
    <div
      className={cn('relative overflow-hidden', className)}
      ref={containerRef}
      style={{ height: heightStyle }}
      {...props}
    >
      <canvas className="block h-full w-full" ref={canvasRef} />
    </div>
  );
}

export type ScrollingWaveformProps = Omit<WaveformProps, 'data'> & {
  speed?: number;
  seed?: number;
  speechDensity?: number;
  paused?: boolean;
  data?: number[];
};

export function ScrollingWaveform({
  speed = 38,
  seed = 17,
  speechDensity = 0.65,
  paused = false,
  barWidth = 3,
  barGap = 2,
  barRadius = 1.5,
  barColor = '#E4E4E7',
  fadeEdges = true,
  fadeWidth = 22,
  height = 44,
  data,
  className,
  ...props
}: ScrollingWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const barsRef = useRef<Array<{ x: number; height: number }>>([]);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const cursorRef = useRef<number>(0);
  const heightStyle = typeof height === 'number' ? `${height}px` : height;

  const pattern = useMemo(
    () => (data && data.length > 0 ? data : buildSpeechPattern(140, seed, speechDensity)),
    [data, seed, speechDensity],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const effectivePaused = paused || prefersReduced;

    const step = barWidth + barGap;
    let width = 0;
    let heightPx = 0;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      heightPx = rect.height;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(heightPx * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      if (barsRef.current.length === 0) {
        let x = width;
        let idx = 0;
        while (x > -step) {
          barsRef.current.push({
            x,
            height: pattern[idx % pattern.length] ?? 0.2,
          });
          x -= step;
          idx += 1;
        }
        cursorRef.current = idx % pattern.length;
      }
    };

    const draw = (currentTime: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx || width <= 0 || heightPx <= 0) return;

      const deltaSec = lastTimeRef.current ? Math.min(0.05, (currentTime - lastTimeRef.current) / 1000) : 0;
      lastTimeRef.current = currentTime;

      if (!effectivePaused) {
        for (let i = 0; i < barsRef.current.length; i++) {
          barsRef.current[i].x -= speed * deltaSec;
        }

        barsRef.current = barsRef.current.filter((bar) => bar.x + barWidth > -step);

        while (
          barsRef.current.length === 0 ||
          barsRef.current[barsRef.current.length - 1].x < width + step
        ) {
          const lastBar = barsRef.current[barsRef.current.length - 1];
          const nextX = lastBar ? lastBar.x + step : width;
          const nextHeight = pattern[cursorRef.current % pattern.length] ?? 0.2;
          cursorRef.current = (cursorRef.current + 1) % pattern.length;
          barsRef.current.push({ x: nextX, height: nextHeight });
          if (barsRef.current.length > 400) break;
        }
      }

      ctx.clearRect(0, 0, width, heightPx);
      const centerY = heightPx / 2;

      for (const bar of barsRef.current) {
        if (bar.x < width && bar.x + barWidth > 0) {
          const barHeight = Math.max(3, bar.height * heightPx * 0.82);
          const y = centerY - barHeight / 2;
          ctx.fillStyle = barColor;
          ctx.globalAlpha = 0.25 + bar.height * 0.75;

          if (barRadius > 0 && typeof ctx.roundRect === 'function') {
            ctx.beginPath();
            ctx.roundRect(bar.x, y, barWidth, barHeight, barRadius);
            ctx.fill();
          } else {
            ctx.fillRect(bar.x, y, barWidth, barHeight);
          }
        }
      }

      if (fadeEdges && fadeWidth > 0) {
        const gradient = ctx.createLinearGradient(0, 0, width, 0);
        const fadePercent = Math.min(0.18, fadeWidth / width);
        gradient.addColorStop(0, 'rgba(255,255,255,1)');
        gradient.addColorStop(fadePercent, 'rgba(255,255,255,0)');
        gradient.addColorStop(1 - fadePercent, 'rgba(255,255,255,0)');
        gradient.addColorStop(1, 'rgba(255,255,255,1)');

        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, heightPx);
        ctx.globalCompositeOperation = 'source-over';
      }

      ctx.globalAlpha = 1;

      if (!effectivePaused) {
        rafRef.current = requestAnimationFrame(draw);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      syncSize();
      draw(performance.now());
    });
    resizeObserver.observe(container);
    syncSize();
    lastTimeRef.current = 0;
    rafRef.current = requestAnimationFrame(draw);

    return () => {
      resizeObserver.disconnect();
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [speed, pattern, paused, barWidth, barGap, barRadius, barColor, fadeEdges, fadeWidth]);

  return (
    <div
      className={cn('relative flex items-center overflow-hidden', className)}
      ref={containerRef}
      style={{ height: heightStyle }}
      {...props}
    >
      <canvas className="block h-full w-full" ref={canvasRef} />
    </div>
  );
}

export type StaticWaveformProps = WaveformProps & {
  bars?: number;
  seed?: number;
  speechDensity?: number;
};

export function StaticWaveform({
  bars = 56,
  seed = 42,
  speechDensity = 0.7,
  ...props
}: StaticWaveformProps) {
  const data = useMemo(
    () => buildSpeechPattern(bars, seed, speechDensity),
    [bars, seed, speechDensity],
  );
  return <Waveform data={data} {...props} />;
}
