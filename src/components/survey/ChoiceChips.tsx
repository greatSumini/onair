'use client';
// 설문 보기 칩. 하나 고르기(radio)와 여럿 고르기(checkbox)를 같은 모양으로 그린다.
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ChoiceOption {
  value: string;
  label: string;
}

export function ChoiceChips({
  options,
  selected,
  onToggle,
  multiple = false,
  name,
}: {
  options: readonly ChoiceOption[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  multiple?: boolean;
  /** 접근성용 그룹 이름 */
  name: string;
}) {
  return (
    <div role={multiple ? 'group' : 'radiogroup'} aria-label={name} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={on}
            onClick={() => onToggle(option.value)}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
              on
                ? 'border-white/40 bg-white/[0.1] text-zinc-50'
                : 'border-white/[0.09] bg-white/[0.02] text-zinc-300 hover:border-white/[0.18] hover:bg-white/[0.05]',
            )}
          >
            {on && <Check className="h-3.5 w-3.5 shrink-0" />}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
