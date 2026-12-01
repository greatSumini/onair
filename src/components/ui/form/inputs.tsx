// 폼 기본 입력 컨트롤 (React 19 ref prop 직접 지원 — react-hook-form register와 바로 결합).
import type { ComponentPropsWithRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

const BASE_CONTROL_CLS =
  'w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:cursor-not-allowed disabled:opacity-45';

const INVALID_CONTROL_CLS =
  'border-red-500/45 hover:border-red-400/55 focus:border-red-400/65 focus:ring-red-500/20';

export interface TextInputProps extends ComponentPropsWithRef<'input'> {
  invalid?: boolean;
}

export function TextInput({ invalid, className, ...props }: TextInputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(BASE_CONTROL_CLS, 'h-10', invalid && INVALID_CONTROL_CLS, className)}
      {...props}
    />
  );
}

export interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
  invalid?: boolean;
}

export function Textarea({ invalid, className, ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(BASE_CONTROL_CLS, 'resize-none py-2.5 leading-relaxed', invalid && INVALID_CONTROL_CLS, className)}
      {...props}
    />
  );
}

export interface SelectInputProps extends ComponentPropsWithRef<'select'> {
  invalid?: boolean;
  /** 커스텀 쉐브론 아이콘 표시 여부 (기본 true) */
  withChevron?: boolean;
}

export function SelectInput({ invalid, withChevron = true, className, children, ...props }: SelectInputProps) {
  if (!withChevron) {
    return (
      <select
        aria-invalid={invalid || undefined}
        className={cn(BASE_CONTROL_CLS, 'h-10', invalid && INVALID_CONTROL_CLS, className)}
        {...props}
      >
        {children}
      </select>
    );
  }

  return (
    <div className="relative">
      <select
        aria-invalid={invalid || undefined}
        className={cn(BASE_CONTROL_CLS, 'h-10 appearance-none pr-9', invalid && INVALID_CONTROL_CLS, className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-zinc-500"
        aria-hidden="true"
      />
    </div>
  );
}
