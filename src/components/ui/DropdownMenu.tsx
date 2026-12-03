'use client';
// 버튼 옆에 뜨는 작은 메뉴 — 바깥 클릭·Esc로 닫힌다. 회차 줄의 ⋯ 메뉴와 계정 메뉴가 같이 쓴다.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface DropdownMenuProps {
  /** 메뉴를 여는 버튼의 내용과 접근성 이름 */
  trigger: ReactNode;
  label: string;
  triggerClassName: string;
  triggerTestId?: string;
  /** 열린 메뉴 안의 항목들. 항목을 누르면 close()를 불러 닫는다 */
  children: (close: () => void) => ReactNode;
  width?: string;
}

export function DropdownMenu({ trigger, label, triggerClassName, triggerTestId, children, width = 'w-48' }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={triggerTestId}
        onClick={() => setOpen((v) => !v)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute top-full right-0 z-40 mt-1.5 ${width} rounded-xl border border-white/[0.1] bg-[#1A1A20] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.55)]`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export const menuItemClass =
  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.07] hover:text-zinc-50';
