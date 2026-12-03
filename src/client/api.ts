// 브라우저에서 API 라우트를 부르는 함수 모음. 화면·녹화 코드는 fetch를 직접 쓰지 않고 이것만 쓴다.
import type {
  AdminDecisionRequest,
  AdminDecisionResponse,
  AdminUsersResponse,
  ApiError,
  ApiKeysResponse,
  AssembleRequest,
  AssembleStatusResponse,
  CreateApiKeyRequest,
  CreateApiKeyResponse,
  CreateEpisodeRequest,
  DevLoginRequest,
  DevLoginResponse,
  EpisodeStatus,
  EpisodeWithLinks,
  JoinRequest,
  JoinResponse,
  ListEpisodesResponse,
  MeResponse,
  ResendAssembleWebhookRequest,
  ResendAssembleWebhookResponse,
  RotateInviteResponse,
  CalendarConnectionResponse,
  CalendarEventResponse,
  TakeRequest,
  TakeResponse,
  TestWebhookResponse,
  TimeResponse,
  UpdateWebhookSettingsRequest,
  UpdateWebhookSettingsResponse,
  UploadUrlRequest,
  UploadUrlResponse,
  WebhookSettingsResponse,
} from '@/shared/types';
import type { CalendarEventRequest } from '@/shared/calendar';
import type { SubmitSurveyRequest } from '@/shared/schemas/survey';

export class ApiCallError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: ApiError,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: 'no-store', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new ApiCallError(response.status, body?.error ?? `요청 실패 (${response.status})`, body ?? undefined);
  }
  return (await response.json()) as T;
}

const post = <T>(path: string, body: unknown, headers: Record<string, string> = {}) =>
  call<T>(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

export const api = {
  // ── 인증 · 베타 · 어드민 ──
  me: () => call<MeResponse>('/api/auth/me'),
  logout: () => post<{ ok: true }>('/api/auth/logout', {}),
  devLogin: (body: DevLoginRequest, secret?: string) =>
    post<DevLoginResponse>('/api/auth/dev-login', body, secret ? { 'x-dev-login-secret': secret } : {}),
  listAdminUsers: () => call<AdminUsersResponse>('/api/admin/users'),
  setUserBlocked: (userId: string, body: AdminDecisionRequest) =>
    post<AdminDecisionResponse>(`/api/admin/users/${encodeURIComponent(userId)}`, body),

  // ── 회차 · 녹화 · 합치기 ──
  createEpisode: (body: CreateEpisodeRequest) => post<EpisodeWithLinks>('/api/episodes', body),
  listEpisodes: () => call<ListEpisodesResponse>('/api/episodes'),
  episodeStatus: (episodeId: string, token?: string, options?: { light?: boolean }) => {
    const params = new URLSearchParams();
    if (token) params.set('t', token);
    if (options?.light) params.set('light', '1');
    const qs = params.toString();
    return call<EpisodeStatus>(`/api/episodes/${episodeId}${qs ? `?${qs}` : ''}`);
  },
  calendarConnection: () => call<CalendarConnectionResponse>('/api/calendar'),
  disconnectCalendar: () => call<CalendarConnectionResponse>('/api/calendar', { method: 'DELETE' }),
  calendarEvent: (episodeId: string, body: CalendarEventRequest) =>
    post<CalendarEventResponse>(`/api/episodes/${episodeId}/calendar`, body),
  rotateInvite: (episodeId: string) => post<RotateInviteResponse>(`/api/episodes/${episodeId}/invite/rotate`, {}),
  join: (episodeId: string, body: JoinRequest) => post<JoinResponse>(`/api/episodes/${episodeId}/join`, body),
  take: (episodeId: string, body: TakeRequest) => post<TakeResponse>(`/api/episodes/${episodeId}/take`, body),
  uploadUrls: (body: UploadUrlRequest) => post<UploadUrlResponse>('/api/upload-url', body),
  requestAssemble: (episodeId: string, body: AssembleRequest) =>
    post<AssembleStatusResponse>(`/api/episodes/${episodeId}/assemble`, body),
  assembleStatus: (episodeId: string, takeId: string) =>
    call<AssembleStatusResponse>(`/api/episodes/${episodeId}/assemble?takeId=${encodeURIComponent(takeId)}`),
  resendAssembleWebhook: (episodeId: string, body: ResendAssembleWebhookRequest) =>
    post<ResendAssembleWebhookResponse>(`/api/episodes/${episodeId}/assemble/webhook`, body),
  time: () => call<TimeResponse>('/api/time'),

  // ── 완료 웹훅 설정 ──
  webhookSettings: () => call<WebhookSettingsResponse>('/api/webhooks/settings'),
  saveWebhookSettings: (body: UpdateWebhookSettingsRequest) =>
    call<UpdateWebhookSettingsResponse>('/api/webhooks/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteWebhookSettings: () => call<{ ok: true }>('/api/webhooks/settings', { method: 'DELETE' }),
  testWebhook: () => post<TestWebhookResponse>('/api/webhooks/test', {}),

  // ── 개인 API 키 (/api/v1 · MCP · CLI 인증) ──
  submitSurvey: (body: SubmitSurveyRequest) => post<{ ok: true; saved: boolean }>('/api/surveys', body),
  listApiKeys: () => call<ApiKeysResponse>('/api/keys'),
  createApiKey: (body: CreateApiKeyRequest) => post<CreateApiKeyResponse>('/api/keys', body),
  revokeApiKey: (keyId: string) => call<{ ok: true }>(`/api/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' }),
};

/** 이 브라우저의 서버 발급 참가자 토큰 보관(재입장 시 같은 seat 복구용) */
export function getSavedParticipantToken(episodeId: string): string | null {
  return localStorage.getItem(`podcast-room:ptok:${episodeId}`);
}

export function saveParticipantToken(episodeId: string, participantToken: string): void {
  localStorage.setItem(`podcast-room:ptok:${episodeId}`, participantToken);
}
