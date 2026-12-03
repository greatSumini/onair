// 공개 페이지(/, /features, /docs, /pricing) 공용 틀 — 헤더 · 본문 · 푸터. 로그인 상태는 MeProvider가 한 번만 불러온다.
import type { ReactNode } from 'react';
import { MeProvider } from '@/client/me-context';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <MeProvider>
      <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F6]">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </div>
    </MeProvider>
  );
}
