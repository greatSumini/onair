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

export function SurveyQuestion({
  index,
  title,
  hint,
  optional = false,
  children,
}: {
  index: number;
  title: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm font-medium text-zinc-100">
        <span className="font-mono text-xs text-zinc-500">{String(index).padStart(2, '0')}</span>
        <span>{title}</span>
        {hint && <span className="text-xs font-normal text-zinc-500">{hint}</span>}
        {optional && <span className="text-xs font-normal text-zinc-500">(선택)</span>}
      </legend>
      {children}
    </fieldset>
  );
}
