'use client';
// 스크롤 진입 시 절제된 스튜디오 페이드/슬라이드 모션 래퍼 (motion/react, prefers-reduced-motion 준수).
import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface MotionRevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

export function MotionReveal({ children, delay = 0, y = 14, className }: MotionRevealProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.42, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
