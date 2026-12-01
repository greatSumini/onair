// 말하는 중 또는 음성 재생 중을 표시하는 3막대 미니 이퀄라이저.
export function Equalizer({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex h-3 items-end gap-[2px] ${className}`} aria-hidden="true">
      <i className="eq-bar-1 block h-full w-[2.5px] rounded-full bg-emerald-400" />
      <i className="eq-bar-2 block h-full w-[2.5px] rounded-full bg-emerald-400" />
      <i className="eq-bar-3 block h-full w-[2.5px] rounded-full bg-emerald-400" />
    </span>
  );
}
