// 모든 화면의 공통 상단 바 — 56px 고정 높이, 스튜디오 심볼·회차명·역할 뱃지·우측 슬롯.
import type { ReactNode } from 'react';
import type { Role } from '@/shared/types';
import { StudioMark } from './StudioMark';

export interface TopBarProps {
  title: string;
  subtitle?: string;
  role?: Role;
  /** 클릭 시 홈으로 이동하는 링크를 붙일지 (진행자 대시보드·결과 화면) */
  homeHref?: string;
  /** 녹화 중이면 심볼 중앙 점이 레드로 바뀐다 */
  live?: boolean;
  right?: ReactNode;
  /** 제목 옆 탭 링크 (진행자 대시보드의 회차 · 연동 설정) */
  nav?: ReactNode;
}

export function TopBar({ title, subtitle, role, homeHref, live = false, right, nav }: TopBarProps) {
  const mark = <StudioMark live={live} />;

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.07] bg-[#09090B]/90 px-5 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-3">
        {homeHref ? (
          <a
            href={homeHref}
            title="홈으로"
            className="inline-flex items-center rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {mark}
          </a>
        ) : (
          mark
        )}
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="truncate text-[14px] font-semibold tracking-tight text-zinc-100">{title}</span>
          {subtitle && (
            <>
              <span className="text-zinc-700" aria-hidden="true">
                /
              </span>
              <span className="shrink-0 text-[13px] text-zinc-400">{subtitle}</span>
            </>
          )}
          {role && (
            <span
              className={
                role === 'host'
                  ? 'shrink-0 rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-zinc-200'
                  : 'shrink-0 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-zinc-400'
              }
            >
              {role === 'host' ? '진행자' : '게스트'}
            </span>
          )}
        </div>
        {nav && <nav className="ml-2 flex items-center gap-1">{nav}</nav>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2.5">{right}</div>}
    </header>
  );
}
