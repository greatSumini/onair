// 모든 화면의 공통 루트 레이아웃. 폰트(Geist + Geist Mono + Pretendard Variable)와 Tailwind v4 전역 스타일을 로드한다.
import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Analytics } from '@/components/analytics/Analytics';
import { PUBLIC_PAGES, SITE_URL } from '@/content/site-pages';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

// 아이콘(icon.svg·apple-icon.png)과 공유 이미지(opengraph-image.png, 원본 scripts/og/home.html)는 src/app의 파일 규약으로 붙는다.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: PUBLIC_PAGES['/'].title,
  description: PUBLIC_PAGES['/'].description,
  applicationName: 'OnAir',
  // 네이버 서치어드바이저 소유확인(지우면 확인이 풀린다). Google은 Cloudflare DNS TXT로 확인한다
  verification: { other: { 'naver-site-verification': '7af429ea3151cf0a8c0dbe251f81b8e4d4d55129' } },
  openGraph: { type: 'website', siteName: 'OnAir', locale: 'ko_KR' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#09090B' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={`${geist.variable} ${geistMono.variable} dark`}>
      <head>
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-screen bg-[#09090B] text-[#F4F4F6] antialiased selection:bg-white/20 selection:text-white">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
