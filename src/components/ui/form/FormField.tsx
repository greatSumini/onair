// 라벨 · 우측 보조 슬롯(글자수/액션) · 인라인 필드 에러를 묶는 얇은 폼 필드 래퍼.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface FormFieldProps {
  htmlFor?: string;
  label: ReactNode;
  required?: boolean;
  /** 라벨 옆에 연한 회색으로 붙는 부가 설명 (예: "(선택)") */
  labelHint?: ReactNode;
  /** 라벨 행 우측 슬롯 (글자수 카운터, 상태 뱃지 등) */
  right?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function FormField({
  htmlFor,
  label,
  required,
  labelHint,
  right,
  error,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={className}>
      <div className={cn('mb-1.5 flex flex-wrap items-center justify-between gap-2')}>
        <label htmlFor={htmlFor} className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
          {label}
          {required && <span className="text-zinc-500">*</span>}
          {labelHint && <span className="font-normal text-zinc-500">{labelHint}</span>}
        </label>
        {right}
      </div>
      {children}
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
