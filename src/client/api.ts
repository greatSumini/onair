// 브라우저에서 API 라우트를 부르는 함수 모음. 화면·녹화 코드는 fetch를 직접 쓰지 않고 이것만 쓴다.
import type {
  ApiError,
  CreateEpisodeRequest,
  EpisodeStatus,
  EpisodeWithLinks,
  JoinRequest,
  JoinResponse,
  ListEpisodesResponse,
  TakeRequest,
  TakeResponse,
  TimeResponse,
  UploadUrlRequest,
  UploadUrlResponse,
} from '@/shared/types';

export class ApiCallError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: 'no-store', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new ApiCallError(response.status, body?.error ?? `요청 실패 (${response.status})`);
  }
  return (await response.json()) as T;
}

const post = <T>(path: string, body: unknown, headers: Record<string, string> = {}) =>
  call<T>(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

export const api = {
  createEpisode: (adminKey: string, body: CreateEpisodeRequest) =>
    post<EpisodeWithLinks>('/api/episodes', body, { 'x-admin-key': adminKey }),
  listEpisodes: (adminKey: string) =>
    call<ListEpisodesResponse>('/api/episodes', { headers: { 'x-admin-key': adminKey } }),
  episodeStatus: (episodeId: string, token: string) =>
    call<EpisodeStatus>(`/api/episodes/${episodeId}?t=${encodeURIComponent(token)}`),
  join: (episodeId: string, body: JoinRequest) => post<JoinResponse>(`/api/episodes/${episodeId}/join`, body),
  take: (episodeId: string, body: TakeRequest) => post<TakeResponse>(`/api/episodes/${episodeId}/take`, body),
  uploadUrls: (body: UploadUrlRequest) => post<UploadUrlResponse>('/api/upload-url', body),
  time: () => call<TimeResponse>('/api/time'),
};

/** 이 브라우저의 참가자 id. 회차마다 하나, 다시 들어와도 같다 */
export function getParticipantId(episodeId: string): string {
  const key = `podcast-room:pid:${episodeId}`;
  let id = localStorage.getItem(key);
  if (!id) {
    id = `p${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
    localStorage.setItem(key, id);
  }
  return id;
}
