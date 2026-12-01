'use client';
// 노드 간 S-커브 SVG 시그널 라인 + 흐르는 빛 펄스 (ResizeObserver 동적 좌표 계산 · prefers-reduced-motion 준수).
import { useEffect, useId, useState, type RefObject } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface SignalBeamProps {
  containerRef: RefObject<HTMLElement | null>;
  fromRef: RefObject<HTMLElement | null>;
  toRef: RefObject<HTMLElement | null>;
  /** 활성(선택) 경로 여부 — 활성 시 에메랄드 강조 궤적 + 더 선명한 펄스 */
  active?: boolean;
  /** 펄스 1회 이동 시간(초) */
  duration?: number;
  /** 반복 지연 오프셋(초) */
  delay?: number;
  /** 클릭·테스트 시 펄스를 즉시 재시작하기 위한 시퀀스 키 */
  pulseKey?: number;
  /** 끝점 미세 오프셋(px) */
  fromOffsetX?: number;
  toOffsetX?: number;
}

interface BeamGeometry {
  width: number;
  height: number;
  pathD: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export function SignalBeam({
  containerRef,
  fromRef,
  toRef,
  active = false,
  duration = 2.6,
  delay = 0,
  pulseKey = 0,
  fromOffsetX = 0,
  toOffsetX = 0,
}: SignalBeamProps) {
  const gradientId = useId();
  const prefersReduced = useReducedMotion();
  const [geo, setGeo] = useState<BeamGeometry | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const fromEl = fromRef.current;
    const toEl = toRef.current;
    if (!container || !fromEl || !toEl) return;

    const measure = () => {
      const cRect = container.getBoundingClientRect();
      const fRect = fromEl.getBoundingClientRect();
      const tRect = toEl.getBoundingClientRect();
      if (cRect.width <= 0 || cRect.height <= 0) return;

      const startX = fRect.right - cRect.left + fromOffsetX;
      const startY = fRect.top - cRect.top + fRect.height * 0.5;
      const endX = tRect.left - cRect.left + toOffsetX;
      const endY = tRect.top - cRect.top + tRect.height * 0.5;

      // 수평 구간이 유효할 때만 S-커브 3차 베지어 경로를 생성한다.
      if (endX <= startX + 8) {
        setGeo(null);
        return;
      }

      const dx = endX - startX;
      const cp1X = startX + dx * 0.52;
      const cp2X = endX - dx * 0.48;
      const pathD = `M ${startX.toFixed(1)},${startY.toFixed(1)} C ${cp1X.toFixed(1)},${startY.toFixed(1)} ${cp2X.toFixed(1)},${endY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`;

      setGeo({
        width: cRect.width,
        height: cRect.height,
        pathD,
        startX,
        startY,
        endX,
        endY,
      });
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(fromEl);
    observer.observe(toEl);
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [containerRef, fromRef, toRef, fromOffsetX, toOffsetX]);

  if (!geo) return null;

  const span = Math.max(40, geo.endX - geo.startX);
  const beamLen = Math.max(36, span * 0.42);
  const startFrom = geo.startX - beamLen;
  const endAt = geo.endX + beamLen;

  return (
    <svg
      aria-hidden="true"
      width={geo.width}
      height={geo.height}
      viewBox={`0 0 ${geo.width} ${geo.height}`}
      fill="none"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      {/* 기본 트랙 라인 */}
      <path
        d={geo.pathD}
        stroke={active ? 'rgba(52, 211, 153, 0.36)' : 'rgba(255, 255, 255, 0.1)'}
        strokeWidth={active ? 2 : 1.5}
        strokeLinecap="round"
        className="transition-[stroke,stroke-width] duration-300"
      />

      {/* 흐르는 시그널 빔 */}
      {!prefersReduced && (
        <>
          <defs>
            <motion.linearGradient
              key={`${pulseKey}-${active ? 'on' : 'off'}`}
              id={gradientId}
              gradientUnits="userSpaceOnUse"
              initial={{
                x1: startFrom,
                x2: startFrom + beamLen,
                y1: geo.startY,
                y2: geo.endY,
              }}
              animate={{
                x1: [startFrom, endAt],
                x2: [startFrom + beamLen, endAt + beamLen],
                y1: geo.startY,
                y2: geo.endY,
              }}
              transition={{
                duration,
                delay,
                repeat: Infinity,
                repeatDelay: 0.45,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <stop offset="0%" stopColor={active ? '#34D399' : '#E4E4E7'} stopOpacity="0" />
              <stop offset="45%" stopColor={active ? '#6EE7B7' : '#F4F4F6'} stopOpacity={active ? '0.95' : '0.45'} />
              <stop offset="65%" stopColor="#FFFFFF" stopOpacity={active ? '1' : '0.55'} />
              <stop offset="100%" stopColor={active ? '#10B981' : '#A1A1AA'} stopOpacity="0" />
            </motion.linearGradient>
          </defs>

          <path
            d={geo.pathD}
            stroke={`url(#${gradientId})`}
            strokeWidth={active ? 2.4 : 1.6}
            strokeLinecap="round"
          />
        </>
      )}

      {/* 시작·도착 단자 포인트 */}
      <circle
        cx={geo.startX}
        cy={geo.startY}
        r={active ? 3.2 : 2.4}
        fill={active ? '#34D399' : 'rgba(255,255,255,0.28)'}
        className="transition-[fill,r] duration-300"
      />
      <circle
        cx={geo.endX}
        cy={geo.endY}
        r={active ? 3.5 : 2.5}
        fill={active ? '#34D399' : 'rgba(255,255,255,0.24)'}
        className="transition-[fill,r] duration-300"
      />
    </svg>
  );
}
