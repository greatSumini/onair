// 공개 하위 페이지(/features, /pricing)의 머리 — 작은 라벨 · 제목 · 한 줄 설명.
import type { ReactNode } from 'react';
import { StudioBackdrop } from '@/components/landing/primitives/StudioBackdrop';

export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.06]">
      <StudioBackdrop />
      <div className="relative mx-auto w-full max-w-[1080px] px-5 pt-16 pb-14 text-center sm:px-6 sm:pt-20 sm:pb-16">
        <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">{eyebrow}</p>
        <h1 className="mx-auto mt-3 max-w-[760px] text-[30px] leading-[1.16] font-semibold tracking-tight text-zinc-50 break-keep sm:text-[44px] sm:leading-[1.12]">
          {title}
        </h1>
        {children && (
          <p className="mx-auto mt-4 max-w-[560px] text-[15px] leading-relaxed text-zinc-400 break-keep sm:text-[17px]">{children}</p>
        )}
      </div>
    </section>
  );
}
