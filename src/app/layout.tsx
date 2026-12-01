// 모든 화면의 공통 틀. 시안의 style.css를 globals.css로 그대로 쓴다.
import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'podcast-room', robots: { index: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
