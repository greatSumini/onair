'use client';
// 회차 트랙·참가자 업로드 현황을 주기적으로 폴링하는 훅.
import { useEffect, useState } from 'react';
import { api } from '@/client/api';
import type { EpisodeStatus } from '@/shared/types';

const POLL_MS = 4_000;

export function useEpisodeStatus(
  episodeId: string,
  token?: string,
): { status: EpisodeStatus | null; error: string | null } {
  const [status, setStatus] = useState<EpisodeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = async () => {
      try {
        const next = await api.episodeStatus(episodeId, token || undefined);
        if (cancelled) return;
        setStatus(next);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
      }
      if (!cancelled) timer = setTimeout(load, POLL_MS);
    };
    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [episodeId, token]);

  return { status, error };
}
