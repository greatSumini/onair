'use client';
// 21st.dev @manuarora700/glowing-effect (#1567) 기반 포인터 추적 적응형 보더 글로우.
// PodRoom 모노크롬 방송 장비 톤(브러시드 실버/에메랄드/앰버) 및 React 19 + Tailwind v4 환경에 맞게 정제.
import { memo, useCallback, useEffect, useRef, type CSSProperties } from 'react';
import { animate } from 'motion/react';
import { cn } from '@/lib/cn';

export interface GlowingEffectProps {
  blur?: number;
  inactiveZone?: number;
  proximity?: number;
  spread?: number;
  variant?: 'studio' | 'emerald' | 'amber';
  glow?: boolean;
  className?: string;
  disabled?: boolean;
  movementDuration?: number;
  borderWidth?: number;
}

const GRADIENT_BY_VARIANT: Record<NonNullable<GlowingEffectProps['variant']>, string> = {
  studio: `radial-gradient(circle, rgba(244,244,246,0.92) 8%, rgba(244,244,246,0) 24%),
    repeating-conic-gradient(
      from 236.84deg at 50% 50%,
      rgba(255,255,255,0.88) 0%,
      rgba(161,161,170,0.48) calc(25% / var(--repeating-conic-gradient-times)),
      rgba(244,244,246,0.78) calc(50% / var(--repeating-conic-gradient-times)),
      rgba(113,113,122,0.38) calc(75% / var(--repeating-conic-gradient-times)),
      rgba(255,255,255,0.88) calc(100% / var(--repeating-conic-gradient-times))
    )`,
  emerald: `radial-gradient(circle, rgba(52,211,153,0.9) 8%, rgba(52,211,153,0) 24%),
    repeating-conic-gradient(
      from 236.84deg at 50% 50%,
      rgba(52,211,153,0.92) 0%,
      rgba(244,244,246,0.55) calc(33% / var(--repeating-conic-gradient-times)),
      rgba(16,185,129,0.78) calc(66% / var(--repeating-conic-gradient-times)),
      rgba(52,211,153,0.92) calc(100% / var(--repeating-conic-gradient-times))
    )`,
  amber: `radial-gradient(circle, rgba(251,191,36,0.82) 8%, rgba(251,191,36,0) 24%),
    repeating-conic-gradient(
      from 236.84deg at 50% 50%,
      rgba(245,158,11,0.8) 0%,
      rgba(239,68,68,0.55) calc(33% / var(--repeating-conic-gradient-times)),
      rgba(251,191,36,0.72) calc(66% / var(--repeating-conic-gradient-times)),
      rgba(245,158,11,0.8) calc(100% / var(--repeating-conic-gradient-times))
    )`,
};

export const GlowingEffect = memo(function GlowingEffect({
  blur = 0,
  inactiveZone = 0.45,
  proximity = 72,
  spread = 36,
  variant = 'studio',
  glow = false,
  className,
  movementDuration = 1.4,
  borderWidth = 1,
  disabled = false,
}: GlowingEffectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastPosition = useRef({ x: 0, y: 0 });
  const animationFrameRef = useRef<number>(0);
  const activeAnimRef = useRef<ReturnType<typeof animate> | null>(null);

  const handleMove = useCallback(
    (e?: PointerEvent | { x: number; y: number }) => {
      if (!containerRef.current) return;

      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      animationFrameRef.current = requestAnimationFrame(() => {
        const element = containerRef.current;
        if (!element) return;

        const { left, top, width, height } = element.getBoundingClientRect();
        const mouseX = e?.x ?? lastPosition.current.x;
        const mouseY = e?.y ?? lastPosition.current.y;

        if (e) {
          lastPosition.current = { x: mouseX, y: mouseY };
        }

        const centerX = left + width * 0.5;
        const centerY = top + height * 0.5;
        const distanceFromCenter = Math.hypot(mouseX - centerX, mouseY - centerY);
        const inactiveRadius = 0.5 * Math.min(width, height) * inactiveZone;

        if (distanceFromCenter < inactiveRadius) {
          element.style.setProperty('--active', '0');
          return;
        }

        const isActive =
          mouseX > left - proximity &&
          mouseX < left + width + proximity &&
          mouseY > top - proximity &&
          mouseY < top + height + proximity;

        element.style.setProperty('--active', isActive ? '1' : '0');
        if (!isActive) return;

        const currentAngle = parseFloat(element.style.getPropertyValue('--start')) || 0;
        const targetAngle = (180 * Math.atan2(mouseY - centerY, mouseX - centerX)) / Math.PI + 90;
        const angleDiff = ((targetAngle - currentAngle + 180) % 360) - 180;
        const newAngle = currentAngle + angleDiff;

        activeAnimRef.current?.stop();
        activeAnimRef.current = animate(currentAngle, newAngle, {
          duration: movementDuration,
          ease: [0.16, 1, 0.3, 1],
          onUpdate: (value) => {
            element.style.setProperty('--start', String(value));
          },
        });
      });
    },
    [inactiveZone, proximity, movementDuration],
  );

  useEffect(() => {
    if (disabled) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const handleScroll = () => handleMove();
    const handlePointerMove = (e: PointerEvent) => handleMove(e);

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.body.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      activeAnimRef.current?.stop();
      window.removeEventListener('scroll', handleScroll);
      document.body.removeEventListener('pointermove', handlePointerMove);
    };
  }, [handleMove, disabled]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={
        {
          '--blur': `${blur}px`,
          '--spread': spread,
          '--start': '0',
          '--active': glow ? '0.65' : '0',
          '--glowingeffect-border-width': `${borderWidth}px`,
          '--repeating-conic-gradient-times': '5',
          '--gradient': GRADIENT_BY_VARIANT[variant],
        } as CSSProperties
      }
      className={cn(
        'pointer-events-none absolute inset-0 rounded-[inherit] opacity-100 transition-opacity',
        blur > 0 && 'blur-[var(--blur)]',
        disabled && 'hidden',
        className,
      )}
    >
      <div
        className={cn(
          'glow rounded-[inherit]',
          'after:content-[""] after:rounded-[inherit] after:absolute after:inset-[calc(-1*var(--glowingeffect-border-width))]',
          'after:[border:var(--glowingeffect-border-width)_solid_transparent]',
          'after:[background:var(--gradient)] after:[background-attachment:fixed]',
          'after:opacity-[var(--active)] after:transition-opacity after:duration-300',
          'after:[mask-clip:padding-box,border-box]',
          'after:[mask-composite:intersect]',
          'after:[mask-image:linear-gradient(#0000,#0000),conic-gradient(from_calc((var(--start)-var(--spread))*1deg),#00000000_0deg,#fff,#00000000_calc(var(--spread)*2deg))]',
        )}
      />
    </div>
  );
});

GlowingEffect.displayName = 'GlowingEffect';
