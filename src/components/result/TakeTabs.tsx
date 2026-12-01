'use client';
// 결과 화면의 멀티 테이크 전환 세그먼트 탭 바.
import type { Take } from '@/shared/types';

export interface TakeTabsProps {
  takes: Take[];
  selectedTakeId: string;
  onSelect: (takeId: string) => void;
}

export function TakeTabs({ takes, selectedTakeId, onSelect }: TakeTabsProps): React.ReactNode {
  if (takes.length <= 1) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#111114] p-1">
      {takes.map((t, i) => {
        const active = t.id === selectedTakeId;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelect(t.id)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
              active
                ? 'bg-[#F4F4F6] font-semibold text-[#09090B]'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
            }`}
          >
            <span>{i + 1}번째 녹화</span>
            <span className={`font-mono text-[11px] ${active ? 'text-zinc-600' : 'text-zinc-500'}`}>{t.id}</span>
          </button>
        );
      })}
    </div>
  );
}
