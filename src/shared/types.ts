// 서버·브라우저·CLI가 함께 쓰는 타입과 API 요청·응답 계약. 여기 값의 뜻이 바뀌면 세 곳이 모두 바뀐다.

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
}

export interface LinkClaims {
  episodeId: string;
  role: Role;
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
}

/** 업로드 요청 항목: 조각 번호(0부터) 또는 트랙 meta */
export type UploadItem = number | 'meta';

// ── API 계약 ────────────────────────────────────────────────

export interface ApiError {
  error: string;
}

/** POST /api/episodes  (헤더 x-admin-key) */
export interface CreateEpisodeRequest {
  name: string;
}
export interface EpisodeWithLinks {
  episode: Episode;
  /** 경로만 (`/261201-k3f9?t=…`). 화면이 origin을 붙인다 */
  hostPath: string;
  guestPath: string;
}
/** GET /api/episodes  (헤더 x-admin-key) */
export interface ListEpisodesResponse {
  episodes: EpisodeWithLinks[];
}

/** POST /api/episodes/[id]/join */
export interface JoinRequest {
  token: string;
  participantId: string;
  displayName: string;
}
export interface JoinResponse {
  role: Role;
  episode: Episode;
  livekitUrl: string;
  livekitToken: string;
}

/** POST /api/episodes/[id]/take  (진행자 토큰만) */
export interface TakeRequest {
  token: string;
  action: 'start' | 'stop';
}
export interface TakeResponse {
  episode: Episode;
  take: Take;
}

/** POST /api/upload-url */
export interface UploadUrlRequest {
  token: string;
  participantId: string;
  takeId: string;
  trackId: TrackId;
  items: UploadItem[];
}
export interface UploadUrlResponse {
  /** items와 같은 순서. 이 주소에 본문을 PUT 한다 */
  urls: { item: UploadItem; url: string }[];
}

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
