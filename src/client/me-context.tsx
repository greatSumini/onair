'use client';
// 사이트 공개 페이지(랜딩·Features·Docs·Pricing) 공용 로그인 상태 — 한 번만 /api/me를 불러 헤더·CTA가 같이 쓴다.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '@/client/api';
import type { MeResponse } from '@/shared/types';

const MeContext = createContext<MeResponse | null>(null);

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.me().then(
      (res) => {
        if (!cancelled) setMe(res);
      },
      () => {
        // 비로그인 또는 일시 오류 시 미인증 상태를 유지한다.
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

/** 아직 불러오기 전이거나 비로그인이면 null */
export function useMe(): MeResponse | null {
  return useContext(MeContext);
}
