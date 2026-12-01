// 카메라가 꺼졌을 때나 테이블에 쓰는 미니멀 모노크롬 이니셜 아바타.
const SIZES = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-12 w-12 text-lg',
  lg: 'h-20 w-20 text-2xl',
} as const;

export function Avatar({ name, size = 'lg' }: { name: string; size?: keyof typeof SIZES }) {
  const initial = name.trim().slice(0, 1) || '?';
  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-gradient-to-b from-[#27272E] to-[#1A1A20] font-semibold text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] select-none ${SIZES[size]}`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
