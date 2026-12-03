'use client';
// 공개 페이지 상단 고정 헤더 — 스크롤 반응 글래스 보더 · Features/Developer Docs/Pricing 메뉴 · 인증/대시보드/어드민 진입 CTA.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Shield } from 'lucide-react';
import { StudioMark } from '@/components/ui/StudioMark';
import { cn } from '@/lib/cn';
import { useMe } from '@/client/me-context';
import { GoogleMark } from '@/components/landing/GoogleMark';
import { SITE_NAV } from './nav';

export function SiteHeader() {
  const user = useMe()?.user ?? null;
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-colors duration-200',
        scrolled
          ? 'border-white/[0.1] bg-[#09090B]/92 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.45)]'
          : 'border-white/[0.06] bg-[#09090B]/75 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-[1080px] items-center justify-between gap-4 px-5 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-w-0 items-center gap-2.5 rounded-lg transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          <StudioMark live />
          <span className="text-[15px] font-semibold tracking-tight text-zinc-100">OnAir</span>
          <span className="hidden rounded-md border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-zinc-400 sm:inline-flex">
            OPEN BETA
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="주 메뉴">
          {SITE_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors hover:bg-white/[0.04] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                  active ? 'text-zinc-50' : 'text-zinc-400',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              {user.isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  <Shield className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  <span>어드민</span>
                </Link>
              )}
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-[background-color,transform] hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <span>대시보드</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <a
              href="/api/auth/google"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.24] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              <GoogleMark />
              <span>Google로 시작하기</span>
            </a>
          )}
        </div>
      </div>
      {/* 좁은 화면 — 메뉴를 헤더 아래 한 줄로 */}
      <nav className="flex items-center gap-1 overflow-x-auto border-t border-white/[0.05] px-3 py-1.5 md:hidden" aria-label="주 메뉴">
        {SITE_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? 'page' : undefined}
            className={cn(
              'whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium',
              pathname === item.href ? 'text-zinc-50' : 'text-zinc-400',
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
