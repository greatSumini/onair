'use client';
// 랜딩 hero 헤드라인 — 첫 줄 문구가 일정 주기로 바뀌고 둘째 줄 '온라인 미팅'은 고정이다(2026-12-03, 최수민 문안).
// 서버 렌더와 '동작 줄이기' 설정에서는 첫 문구만 보인다. 화면 읽기 프로그램에는 전체 문구를 한 번에 읽힌다.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

const PHRASES = ['무제한 무료 녹화', '자동으로 기록되는', '실시간 자막이 제공되는'] as const;
const INTERVAL_MS = 2600;

export function RotatingHeadline() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % PHRASES.length), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [reduced]);

  return (
    <h1 className="text-[36px] leading-[1.15] font-bold tracking-tight text-zinc-50 break-keep sm:text-[56px]">
      <span className="sr-only">{PHRASES.join(', ')} 온라인 미팅</span>
      <span aria-hidden="true" className="relative block h-[1.15em] overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={PHRASES[index]}
            className="absolute inset-x-0 block whitespace-nowrap"
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '-100%', opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            {PHRASES[index]}
          </motion.span>
        </AnimatePresence>
      </span>
      <span aria-hidden="true" className="block">
        온라인 미팅
      </span>
    </h1>
  );
}
