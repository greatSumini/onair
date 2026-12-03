// 모든 화면의 공통 루트 레이아웃. 폰트(Geist + Geist Mono + Pretendard Variable)와 Tailwind v4 전역 스타일을 로드한다.
import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Analytics } from '@/components/analytics/Analytics';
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
  metadataBase: new URL('https://onair.so'),
  title: 'OnAir | AI Native 온라인 미팅 도구',
  description:
    '원본 화질·음질 그대로 녹화하고, 실시간 전사와 AI 회의 비서가 함께하는 온라인 미팅 도구. 모든 기록은 MCP·CLI·API로 꺼내 쓰고 웹훅으로 받아 보세요.',
  applicationName: 'OnAir',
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
