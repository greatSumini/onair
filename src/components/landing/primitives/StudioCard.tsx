'use client';
// 방송 장비 패널 감성의 모노크롬 하드웨어 카드 — 21st.dev GlowingEffect + 상단 헤어라인 하이라이트 통합.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { GlowingEffect, type GlowingEffectProps } from './GlowingEffect';

export interface StudioCardProps {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  glowVariant?: GlowingEffectProps['variant'];
  glowDisabled?: boolean;
  spread?: number;
  proximity?: number;
}

export function StudioCard({
  children,
  className,
  innerClassName,
  glowVariant = 'studio',
  glowDisabled = false,
  spread = 40,
  proximity = 76,
}: StudioCardProps) {
  return (
    <div
      className={cn(
        'relative rounded-2xl border border-white/[0.08] bg-[#111115] p-px shadow-[0_20px_50px_rgba(0,0,0,0.45)] transition-colors duration-300 hover:border-white/[0.14]',
        className,
      )}
    >
      <GlowingEffect
        variant={glowVariant}
        spread={spread}
        proximity={proximity}
        inactiveZone={0.35}
        borderWidth={1.25}
        disabled={glowDisabled}
      />
      <div
        className={cn(
          'relative h-full w-full overflow-hidden rounded-[15px] bg-[#121216] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
