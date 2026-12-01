// 스튜디오 브랜드 심볼 — 모노크롬 방송 장비 감성의 미니멀 로고 마크.
export function StudioMark({ live = false }: { live?: boolean }) {
  return (
    <span
      className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-[#16161B] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none">
        <circle cx="10" cy="10" r="6.75" stroke="currentColor" strokeWidth="1.4" className="text-zinc-300" />
        <circle
          cx="10"
          cy="10"
          r="2.75"
          className={live ? 'fill-red-500' : 'fill-zinc-100'}
        />
      </svg>
    </span>
  );
}
