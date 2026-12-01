'use client';
// useWatch를 격리해 글자수 표시 때문에 부모 폼 전체가 리렌더링되지 않게 한다.
import { useWatch, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

export interface FieldCharCountProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  max: number;
}

export function FieldCharCount<T extends FieldValues>({ control, name, max }: FieldCharCountProps<T>) {
  const value = useWatch({ control, name });
  const len = typeof value === 'string' ? value.length : 0;
  return (
    <span className="font-mono text-[11px] tabular-nums text-zinc-500">
      {len}/{max}
    </span>
  );
}
