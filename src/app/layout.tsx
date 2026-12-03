// 모든 화면의 공통 루트 레이아웃. 폰트(Geist + Geist Mono + Pretendard Variable)와 Tailwind v4 전역 스타일을 로드한다.
import type { ReactNode } from 'react';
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

export const metadata = {
  title: 'OnAir — HD·고음질 온라인 팟캐스트 회의실',
  description: '게스트는 설치·가입 없이 링크 하나로 입장. 와이파이가 불안정해도 각자 1080p·고음질 원본 소스를 따로 녹화해 편집 타임라인에 바로 올릴 폴더로 드립니다.',
};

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
