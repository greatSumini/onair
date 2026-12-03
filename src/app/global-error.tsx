'use client';
// 루트 레이아웃까지 깨졌을 때의 마지막 화면. 오류를 Sentry로 보내고 다시 시도할 수 있게 한다.
import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ko" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-[#09090B] text-[#F4F4F6]">
        <div className="text-center">
          <p className="text-sm text-zinc-400">문제가 생겼습니다. 잠시 후 다시 시도해 주세요.</p>
          <button
            type="button"
            onClick={reset}
            className="mt-4 rounded-lg border border-white/[0.12] px-3 py-1.5 text-sm text-zinc-200 hover:border-white/[0.24]"
          >
            다시 시도
          </button>
        </div>
      </body>
    </html>
  );
}
