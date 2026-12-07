// 서버·브라우저·CLI가 함께 쓰는 타입과 API 요청·응답 계약. 여기 값의 뜻이 바뀌면 세 곳이 모두 바뀐다.
import type { SurveyKind } from './schemas/survey';
import type { TranscriptView } from './transcript';

export type Role = 'host' | 'guest';
export type TrackKind = 'mic' | 'cam' | 'screen';
/** `mic-01` 형태. 같은 take 안에서 녹화기가 새로 시작될 때마다(재입장·화면 공유 재시작) 번호가 오른다. */
export type TrackId = string;

/** 모든 시각(…AtMs)은 서버 시계 기준 epoch 밀리초다. 브라우저는 ServerClock으로 환산해 적는다. */
export interface Take {
  /** `t01`, `t02` … */
  id: string;
  /** 이 take의 0초. 진행자가 누른 시각 + 준비 시간. 모든 사람이 이 시각에 녹화기를 켠다 */
  startAtMs: number;
  stoppedAtMs: number | null;
}

export interface Episode {
  /** URL·저장 경로에 쓰는 ASCII id (`261201-k3f9`) */
  id: string;
  /** 사람이 적은 회차 이름 (`EP03 · AI 커닝페이퍼 (조명근)`) */
  name: string;
  createdAtMs: number;
  takes: Take[];
}

export interface ParticipantInfo {
  /** 브라우저가 만들어 localStorage에 둔 id. LiveKit identity와 같다 */
  id: string;
  displayName: string;
  role: Role;
  joinedAtMs: number;
}

/** 트랙 하나(녹화기 한 번 실행분)의 설명. 녹화 시작 때 chunkCount=null로 올리고, 정상 종료 때 다시 올린다. */
/** 녹화 중 통화 카메라에 건 배경 처리. 녹화 원본에는 걸리지 않고, 합치기가 이 값으로 배경 처리 사본을 따로 만든다 */
export type TrackBackground = 'blur' | 'hide';

export interface TrackMeta {
  episodeId: string;
  takeId: string;
  participantId: string;
  trackId: TrackId;
  kind: TrackKind;
  mimeType: string;
  /** 녹화기가 실제로 돌기 시작한 시각 */
  startedAtMs: number;
  /** 정상 종료 시각. null이면 진행 중이거나 탭이 죽었다 */
  endedAtMs: number | null;
  /** 정상 종료 때의 조각 수. null이면 올라온 조각을 있는 만큼 쓴다 */
  chunkCount: number | null;
  timesliceMs: number;
  hasAudio: boolean;
  width: number | null;
  height: number | null;
  /** 카메라 트랙: 녹화하는 동안 마지막으로 켠 배경 처리. 한 번도 안 켰으면 없다 */
  background?: TrackBackground;
}

export interface LinkClaims {
  episodeId: string;
  role: Role;
}

/** 게스트 전용 초대 링크 토큰 (만료·초대 버전 포함) */
export interface GuestInviteClaims {
  episodeId: string;
  role: 'guest';
  inviteVersion: number;
  expMs: number;
}

/** join 시 서버가 발급해 참가자 신원·업로드 권한을 묶는 토큰 */
export interface ParticipantClaims {
  episodeId: string;
  participantId: string;
  role: Role;
  expMs: number;
}

// ── SaaS 유저 · 회차 소유권 · 합치기 작업 ─────────

/** 새 계정은 바로 approved. rejected는 운영자가 차단한 계정, pending은 2026-12-03 이전 신청제의 옛 값(로그인 시 approved로 바뀐다) */
export type UserStatus = 'pending' | 'approved' | 'rejected';

export interface User {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  picture: string | null;
  status: UserStatus;
  isAdmin: boolean;
  createdAtMs: number;
  approvedAtMs: number | null;
}

export interface EpisodeAccess {
  episodeId: string;
  ownerId: string;
  inviteVersion: number;
  maxParticipants: number;
  createdAtMs: number;
}

export type AssembleJobState = 'queued' | 'running' | 'succeeded' | 'failed';

export interface AssembleResultFile {
  /** 결과 폴더 기준 상대 경로 (`manifest.json`, `진행자/mic.wav` 등) */
  path: string;
  /** 저장소 객체 키 (`results/{ep}/{take}/{jobId}/...`) */
  key: string;
  size: number;
  sha256: string;
  /** GET /api/episodes/[id]/assemble 응답에서 서버가 채우는 Presigned GET URL */
  downloadUrl?: string;
}

export interface AssembleJob {
  id: string;
  episodeId: string;
  takeId: string;
  ownerId: string;
  generation: number;
  idempotencyKey: string;
  state: AssembleJobState;
  attempt: number;
  leaseOwner: string | null;
  leaseExpiresAtMs: number | null;
  heartbeatAtMs: number | null;
  progressText: string;
  resultPrefix: string | null;
  files: AssembleResultFile[];
  error: string | null;
  createdAtMs: number;
  startedAtMs: number | null;
  finishedAtMs: number | null;
}

// ── 업로드 진행 ─────────────────────────────────────────────

export type UploadState = 'ok' | 'lagging' | 'offline';

export interface TrackProgress {
  takeId: string;
  trackId: TrackId;
  kind: TrackKind;
  totalChunks: number;
  uploadedChunks: number;
  totalBytes: number;
  uploadedBytes: number;
  /** 녹화기가 끝났고 조각·meta가 모두 올라갔다 */
  done: boolean;
}

export interface UploadSnapshot {
  tracks: TrackProgress[];
  pendingCount: number;
  pendingBytes: number;
  /** 가장 오래 기다린 조각이 기다린 시간. 없으면 0 */
  oldestPendingAgeMs: number;
  /** 마지막 업로드 시도가 네트워크 오류였으면 false */
  online: boolean;
  /** 영구 4xx 오류로 재시도를 멈춘 항목 수(원본은 OPFS에 보존) */
  failedCount: number;
  /** participantToken 만료/무효(upload-url 403)로 업로드가 중단됐으면 true */
  authExpired: boolean;
}

/** 업로드 요청 항목: 조각 번호(0부터) 또는 트랙 meta */
export type UploadItem = number | 'meta';

// ── API 계약 ────────────────────────────────────────────────

export type IncompleteTrackReason = 'meta-missing' | 'not-ended' | 'chunks-missing' | 'track-missing';

export interface IncompleteTrackSummary {
  participantId: string;
  displayName: string;
  trackId: TrackId;
  kind: TrackKind;
  reason: IncompleteTrackReason;
  uploadedChunks: number;
  expectedChunks: number | null;
}

export interface ApiError {
  error: string;
  code?: string;
  incompleteTracks?: IncompleteTrackSummary[];
}

/** POST /api/episodes  (승인된 진행자 세션) */
export interface CreateEpisodeRequest {
  name: string;
}
export interface EpisodeWithLinks {
  episode: Episode;
  /** 진행자 입장 경로 (`/{id}` — 세션 쿠키로 인증) */
  hostPath: string;
  /** 게스트 초대 경로 (`/{id}?t=…` — 만료·버전 포함 guest 토큰) */
  guestPath: string;
  /** hostPath의 전체 주소 (API·MCP·CLI가 그대로 열 수 있게) */
  hostUrl: string;
  /** guestPath의 전체 주소 — 게스트에게 그대로 전달하는 링크 */
  guestUrl: string;
}
/** GET /api/episodes  (승인된 진행자 세션) */
export interface ListEpisodesResponse {
  episodes: EpisodeWithLinks[];
  quota?: {
    usedThisMonth: number;
    monthlyLimit: number;
    maxParticipants: number;
  };
}

/** POST /api/episodes/[id]/join */
export interface JoinRequest {
  /** 게스트 초대 토큰. 로그인된 회차 소유자는 생략 가능 */
  token?: string;
  /** 이전 방문에서 서버가 발급한 참가자 토큰(재입장 시 같은 seat·id 복구용) */
  participantToken?: string;
  /** 하위 호환용(서버가 participantId를 발급하며 클라이언트가 임의 타인 id로 덮어쓸 수 없다) */
  participantId?: string;
  displayName: string;
}
export interface JoinResponse {
  role: Role;
  episode: Episode;
  /** 서버가 확정·발급한 참가자 id (LiveKit identity 및 업로드 경로와 동일) */
  participantId: string;
  /** 서버 발급 참가자 업로드 토큰 — /api/upload-url은 이 토큰의 participantId만 신뢰한다 */
  participantToken: string;
  livekitUrl: string;
  livekitToken: string;
}

/** POST /api/episodes/[id]/take  (승인된 회차 소유자 세션만) */
export interface TakeRequest {
  token?: string;
  action: 'start' | 'stop';
}
export interface TakeResponse {
  episode: Episode;
  take: Take;
}

/** POST /api/upload-url */
export interface UploadUrlRequest {
  /** 서버가 join 시 발급한 participantToken (서버에서 필수 검증) */
  participantToken?: string;
  participantId?: string;
  takeId: string;
  trackId: TrackId;
  items: UploadItem[];
  /** 양방향 호환용 additive 크기 맵(key: 'meta' 또는 String(seq), value: byte size). 구 서버는 무시한다 */
  sizes?: Record<string, number>;
}
export interface UploadUrlResponse {
  /** items와 같은 순서. 이 주소에 본문을 PUT 한다 */
  urls: { item: UploadItem; url: string }[];
}

/** POST /api/episodes/[id]/invite/rotate */
export interface RotateInviteResponse {
  guestPath: string;
  guestUrl: string;
  inviteVersion: number;
}

/** POST /api/episodes/[id]/calendar · /api/v1/episodes/[id]/calendar */
export interface CalendarEventResponse {
  /** 일정 제목(회차 이름) */
  title: string;
  startAtMs: number;
  endAtMs: number;
  /** 일정 끝 + 1일까지 살아 있는 게스트 초대 링크(최소 7일) */
  guestUrl: string;
  guestExpiresAtMs: number;
  /** 일정 본문 — 게스트 링크와 입장 안내 */
  description: string;
  /** 열면 제목·시간·본문이 채워진 Google Calendar 일정 작성 화면 */
  googleCalendarUrl: string;
  /** Apple 캘린더 · Outlook용 .ics 본문 */
  ics: string;
  /** addToGoogleCalendar로 연결된 Google 캘린더에 만든(고친) 일정. 안 넣었으면 null */
  googleEvent: { id: string; htmlLink: string; invitedCount: number } | null;
}

/** GET /api/calendar — Google Calendar 연결 상태 */
export interface CalendarConnectionResponse {
  /** 이 계정에서 연결 기능을 쓸 수 있는지 (Google 심사 전에는 운영자만) */
  available: boolean;
  connected: boolean;
  googleEmail: string | null;
  connectedAtMs: number | null;
}

/** GET /api/auth/me */
export interface MeResponse {
  user: User | null;
  quota: {
    usedThisMonth: number;
    monthlyLimit: number;
    maxParticipants: number;
  } | null;
  /** 이미 답했거나 건너뛴 설문 종류. 여기 없는 설문만 띄운다 (로그아웃 상태면 빈 배열) */
  answeredSurveys: SurveyKind[];
  devLoginEnabled: boolean;
}

/** POST /api/auth/dev-login (비프로덕션·비Vercel 전용) */
export interface DevLoginRequest {
  email: string;
  name?: string;
  googleSub?: string;
  asAdmin?: boolean;
  approved?: boolean;
}
export interface DevLoginResponse {
  user: User;
}

/** GET /api/admin/users */
export interface AdminUsersResponse {
  users: User[];
  recentJobs: AssembleJob[];
}

/** POST /api/admin/users/[userId] — approve는 차단 해제, reject는 차단 */
export interface AdminDecisionRequest {
  action: 'approve' | 'reject';
}
export interface AdminDecisionResponse {
  user: User;
}

/** POST /api/episodes/[id]/assemble */
export interface AssembleRequest {
  /** /api/v1 · MCP에서는 생략하면 마지막 take */
  takeId?: string;
  idempotencyKey?: string;
  /** 업로드 미완료 트랙이 있어도 강제로 합치기를 등록한다 */
  force?: boolean;
  /** /api/v1 전용: 이미 합치기가 끝난 take를 처음부터 다시 합친다(빼면 끝난 결과를 그대로 돌려준다) */
  redo?: boolean;
}
/** GET & POST /api/episodes/[id]/assemble */
export interface AssembleStatusResponse {
  job: AssembleJob | null;
  /** queued일 때 내 앞에 대기 중인 작업 수 (0이면 다음 차례) */
  queuePosition: number;
  /** succeeded일 때 Presigned GET URL이 채워진 완성 파일 목록 */
  files: AssembleResultFile[];
  retentionDays: number;
  /** 회차 소유자가 웹훅을 설정해 두었는지 여부 */
  webhookConfigured?: boolean;
  /** 이 작업(job.id)에 대해 발송된 최근 웹훅 기록 */
  webhookDeliveries?: WebhookDelivery[];
  /** 녹화 정지 후 자동 합치기를 기다리는 중이면, 업로드가 덜 끝나도 있는 트랙만으로 합치는 시각 */
  autoAssembleAtMs?: number | null;
}

// ── 개인 API 키 (/api/v1 · MCP · CLI 인증) ───────────────────

export interface ApiKeyInfo {
  id: string;
  name: string;
  /** 식별용 앞·뒤 일부 (`oak_ab12…wxyz`, 기존 `prk_` 포함). 원문은 발급 직후 한 번만 보인다 */
  keyHint: string;
  createdAtMs: number;
  lastUsedAtMs: number | null;
}
/** GET /api/keys */
export interface ApiKeysResponse {
  keys: ApiKeyInfo[];
  maxKeys: number;
}
/** POST /api/keys */
export interface CreateApiKeyRequest {
  name: string;
}
export interface CreateApiKeyResponse {
  key: ApiKeyInfo;
  /** 키 원문. 이 응답에서만 볼 수 있다 */
  rawKey: string;
}

/** GET /api/v1/me */
export interface ApiMeResponse {
  user: { id: string; email: string; name: string };
  quota: { usedThisMonth: number; monthlyLimit: number; maxParticipants: number };
}

// ── 웹훅 설정 · 전송 기록 · 페이로드 ─────────────────────────

export type WebhookSubscribableEvent = 'assemble.succeeded' | 'assemble.failed' | 'transcript.ready';
export type WebhookEvent = WebhookSubscribableEvent | 'webhook.test';
export type WebhookDeliveryState = 'succeeded' | 'failed';

/** 클라이언트에 노출되는 웹훅 설정 (Authorization 헤더 원문은 마스킹) */
export interface WebhookConfigPublic {
  url: string;
  enabled: boolean;
  events: WebhookSubscribableEvent[];
  signingSecret: string;
  hasAuthHeader: boolean;
  authHeaderHint: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WebhookDelivery {
  id: string;
  userId: string;
  event: WebhookEvent;
  episodeId: string | null;
  takeId: string | null;
  jobId: string | null;
  url: string;
  state: WebhookDeliveryState;
  attempts: number;
  httpStatus: number | null;
  error: string | null;
  responseSnippet: string | null;
  createdAtMs: number;
  finishedAtMs: number | null;
}

/** GET /api/webhooks/settings */
export interface WebhookSettingsResponse {
  webhook: WebhookConfigPublic | null;
  recentDeliveries: WebhookDelivery[];
}

/** PUT /api/webhooks/settings */
export interface UpdateWebhookSettingsRequest {
  url: string;
  enabled: boolean;
  events: WebhookSubscribableEvent[];
  /** undefined면 기존 값 유지, ''이면 제거, 비어 있지 않으면 새 값 저장 */
  authHeader?: string;
  /** true면 signingSecret을 새로 발급한다 */
  rotateSecret?: boolean;
}
export interface UpdateWebhookSettingsResponse {
  webhook: WebhookConfigPublic;
}

/** POST /api/webhooks/test */
export interface TestWebhookResponse {
  delivery: WebhookDelivery;
}

/** POST /api/episodes/[id]/assemble/webhook */
export interface ResendAssembleWebhookRequest {
  takeId?: string;
}
export interface ResendAssembleWebhookResponse {
  delivery: WebhookDelivery;
}

export interface WebhookResultFile {
  path: string;
  size: number;
  sha256: string;
  downloadUrl: string;
}

export interface AssembleSucceededWebhookPayload {
  version: 1;
  event: 'assemble.succeeded' | 'webhook.test';
  deliveryId: string;
  sentAtMs: number;
  episode: { id: string; name: string };
  take: Take;
  job: {
    id: string;
    generation: number;
    state: 'succeeded';
    createdAtMs: number;
    startedAtMs: number | null;
    finishedAtMs: number | null;
    resultPrefix: string | null;
  };
  result: {
    resultPageUrl: string;
    retentionDays: number;
    downloadExpiresAtMs: number;
    totalBytes: number;
    manifest: Manifest | null;
    files: WebhookResultFile[];
  };
  test?: true;
}

export interface AssembleFailedWebhookPayload {
  version: 1;
  event: 'assemble.failed';
  deliveryId: string;
  sentAtMs: number;
  episode: { id: string; name: string };
  take: Take | null;
  job: {
    id: string;
    generation: number;
    state: 'failed';
    attempt: number;
    error: string | null;
    createdAtMs: number;
    startedAtMs: number | null;
    finishedAtMs: number | null;
  };
  resultPageUrl: string;
}

/** 녹화가 끝나고 대본(실시간 전사)과 요약이 준비됐을 때 */
export interface TranscriptReadyWebhookPayload {
  version: 1;
  event: 'transcript.ready';
  deliveryId: string;
  sentAtMs: number;
  episode: { id: string; name: string };
  take: Take;
  transcript: TranscriptView;
}

export type WebhookPayload = AssembleSucceededWebhookPayload | AssembleFailedWebhookPayload | TranscriptReadyWebhookPayload;

/** GET /api/time */
export interface TimeResponse {
  nowMs: number;
}

/** GET /api/episodes/[id]?t=토큰  (진행자·게스트 모두) */
export interface TrackStatus {
  takeId: string;
  participantId: string;
  trackId: TrackId;
  /** meta가 아직 안 올라왔으면 null */
  meta: TrackMeta | null;
  uploadedChunks: number;
  bytes: number;
}
export interface EpisodeStatus {
  episode: Episode;
  role: Role;
  participants: ParticipantInfo[];
  tracks: TrackStatus[];
  serverNowMs: number;
}

// ── 결과 폴더 manifest.json ─────────────────────────────────

export interface ManifestFile {
  /** 결과 폴더 기준 상대 경로 (`조명근/screen-01.mp4`) */
  path: string;
  kind: TrackKind;
  /** take 0초부터 이 파일 첫 프레임·샘플까지. 마이크·카메라는 앞을 채워 0으로 맞춘다 */
  startOffsetMs: number;
  durationMs: number;
  /** 원본 녹화기가 take 0초보다 얼마나 늦게(+) 돌기 시작했나. 합치기 전 값 */
  recordedSkewMs: number;
  /** 빠진 조각 번호·끊긴 구간 등. 문제 없으면 빈 배열 */
  warnings: string[];
  sourceTrackIds: TrackId[];
  /** 배경 처리 사본(cam-blur.mp4 · cam-nobg.mp4)이면 그 처리. 원본 파일에는 없다 */
  background?: TrackBackground;
}
export interface ManifestParticipant {
  id: string;
  displayName: string;
  role: Role;
  /** 결과 폴더 안 폴더 이름 */
  folder: string;
  files: ManifestFile[];
}
export interface Manifest {
  version: 1;
  episode: { id: string; name: string };
  take: Take;
  durationMs: number;
  /** 마이크·카메라 트랙의 recordedSkewMs 중 가장 큰 절댓값 */
  maxSkewMs: number;
  participants: ManifestParticipant[];
  generatedAtMs: number;
}
