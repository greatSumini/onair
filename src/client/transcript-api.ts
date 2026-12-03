// 실시간 전사 API 호출(브라우저). 녹화실 참가자 토큰으로 부른다.
import type { SttTokenResult, TranscriptView } from '@/shared/transcript';
import type { TranscriptSegment, TranscriptSegmentInput } from '@/shared/transcript';

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw Object.assign(new Error(err?.error ?? `요청 실패 (${res.status})`), { status: res.status });
  }
  return (await res.json()) as T;
}

export const transcriptApi = {
  sttToken: (body: { participantToken: string; takeId: string }) => post<SttTokenResult>('/api/stt/token', body),
  save: (body: { participantToken: string; takeId: string; segments: TranscriptSegmentInput[] }) =>
    post<{ saved: number }>('/api/transcript', body),
  list: (body: { participantToken: string; takeId: string }) =>
    post<{ enabled: boolean; segments: TranscriptSegment[] }>('/api/transcript/list', body),
  /** 결과 페이지(진행자 세션) */
  view: async (episodeId: string, takeId: string): Promise<TranscriptView> => {
    const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/transcript?takeId=${encodeURIComponent(takeId)}`, { cache: 'no-store' });
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      throw Object.assign(new Error(err?.error ?? `요청 실패 (${res.status})`), { status: res.status });
    }
    return (await res.json()) as TranscriptView;
  },
};
