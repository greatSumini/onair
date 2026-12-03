// 공개 페이지 공용 푸터 — 메뉴 · 약관 · 문의.
import Link from 'next/link';
import { StudioMark } from '@/components/ui/StudioMark';
import { SITE_NAV } from './nav';

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-[#09090B]">
      <div className="mx-auto flex w-full max-w-[1080px] flex-col items-start justify-between gap-4 px-5 py-8 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5">
          <StudioMark />
          <span className="font-medium text-zinc-300">OnAir</span>
          <span className="text-zinc-700" aria-hidden="true">
            ·
          </span>
          <span>AI Native 온라인 미팅 도구</span>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          {SITE_NAV.map((item) => (
            <Link key={item.href} href={item.href} className="text-zinc-400 transition-colors hover:text-zinc-100">
              {item.label}
            </Link>
          ))}
          <Link href="/guides" className="text-zinc-400 transition-colors hover:text-zinc-100">
            가이드
          </Link>
          <Link href="/privacy" className="text-zinc-400 transition-colors hover:text-zinc-100">
            개인정보처리방침
          </Link>
          <Link href="/terms" className="text-zinc-400 transition-colors hover:text-zinc-100">
            이용약관
          </Link>
          <a href="mailto:support@onair.so" className="font-mono text-zinc-400 transition-colors hover:text-zinc-100">
            support@onair.so
          </a>
        </div>
      </div>
    </footer>
  );
}
