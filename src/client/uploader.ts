// 조각을 저장소로 올리는 큐. 조각을 먼저 ChunkStore에 쓰고, 서명된 주소를 받아 PUT 하고, 성공하면 지운다.
// 일시 오류(408/429/5xx/네트워크)는 지수 백오프로 재시도하고, 영구 4xx·인증 만료(upload-url 403)는 재시도를 멈추되 OPFS 조각은 보존한다.
import { millisecondsInMinute } from 'date-fns/constants';
import { kindOfTrackId } from '@/shared/keys';
import type { TrackId, TrackKind, TrackProgress, UploadItem, UploadSnapshot } from '@/shared/types';
import { ApiCallError, api } from './api';
import type { ChunkRef, ChunkStore } from './chunk-store';

export interface UploaderOptions {
  episodeId: string;
  participantId: string;
  participantToken: string;
  store: ChunkStore;
  /** 상태가 바뀔 때마다(조각 추가·업로드 성공·실패). 초당 4번 이하로 묶어서 부른다 */
  onChange?: (snapshot: UploadSnapshot) => void;
  /** 일시 오류 재시도 기본 간격(ms). 기본값 1000ms (테스트용 조정 가능) */
  retryBaseMs?: number;
}

export interface Uploader {
  /**
   * 항목을 ChunkStore에 쓴 뒤 큐에 넣는다. store 쓰기가 끝나면 resolve(업로드 완료를 기다리지 않는다).
   * item이 'meta'면 blob은 TrackMeta JSON이고, 같은 트랙의 meta를 다시 넣으면 나중 것이 이긴다.
   */
  enqueue(takeId: string, trackId: TrackId, kind: TrackKind, item: UploadItem, blob: Blob): Promise<void>;
  /** 이 트랙의 녹화기가 끝났다(더 올 조각 없음). 남은 조각·meta가 다 올라가면 그 트랙의 done이 true가 된다 */
  markTrackEnded(takeId: string, trackId: TrackId): void;
  /** ChunkStore에 남아 있던 이전 방문의 항목을 큐에 넣는다. 넣은 개수를 돌려준다. 그 트랙들은 ended로 본다 */
  resumePending(): Promise<number>;
  snapshot(): UploadSnapshot;
  dispose(): void;
}

const CONCURRENCY = 3;
const URL_BATCH = 20;
const URL_TTL_MS = 50 * millisecondsInMinute;
const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 15_000;
const NOTIFY_INTERVAL_MS = 250;

interface TrackState {
  takeId: string;
  trackId: TrackId;
  kind: TrackKind;
  totalChunks: number;
  uploadedChunks: number;
  totalBytes: number;
  uploadedBytes: number;
  ended: boolean;
}

interface Job {
  key: string;
  trackKey: string;
  takeId: string;
  trackId: TrackId;
  item: UploadItem;
  size: number;
  /** 큐에 들어온 시각(로컬 시계). 이어 올리기면 store에 저장된 시각 */
  enqueuedAtMs: number;
  /** 같은 항목을 다시 넣을 때마다 오른다. 올리는 도중에 바뀌었으면 성공해도 지우지 않고 다시 올린다 */
  version: number;
  /** 진행 중인 store 쓰기 수. 0이 돼야 올린다 */
  writes: number;
  inFlight: boolean;
  /** 연속 일시 실패 횟수 */
  failures: number;
  nextAttemptAtMs: number;
  /** PUT 403으로 URL을 1회 재발급했는지 여부 */
  refreshed403: boolean;
  /** 영구 4xx 오류로 재시도를 중단했는지 여부(OPFS 조각은 보존) */
  permanentFailed: boolean;
}

class NetworkError extends Error {}

class PutHttpError extends Error {
  constructor(public readonly status: number) {
    super(`업로드 실패 (${status})`);
  }
}

const isTransientStatus = (status: number) => status === 408 || status === 429 || status >= 500;
const isPermanentClientStatus = (status: number) => status >= 400 && status < 500 && !isTransientStatus(status);

const trackKeyOf = (takeId: string, trackId: TrackId) => `${takeId}/${trackId}`;
const jobKeyOf = (takeId: string, trackId: TrackId, item: UploadItem) => `${takeId}/${trackId}/${item}`;
const urlCacheKeyOf = (jobKey: string, size: number) => `${jobKey}:${size}`;

/**
 * 동작 규칙:
 * - 동시 업로드 3개. 한 트랙 안에서는 번호 순서를 지키지 않아도 된다(저장 경로에 번호가 있다).
 * - 주소 발급은 api.uploadUrls로 트랙별로 묶어 한 번에 최대 20개. items와 함께 additive sizes 맵을 보내고,
 *   캐시 키에 size(`${job.key}:${size}`)를 포함해 50분 동안 재사용한다.
 * - 오류 코드표:
 *   - upload-url 403 → authExpired=true, 모든 재시도 중단(OPFS 보존).
 *   - PUT 403 → 캐시 URL 삭제 후 항목당 1회 즉시 재발급 재시도, 재발급 후에도 403이면 영구 실패(OPFS 보존).
 *   - 408/429/5xx 또는 네트워크 오류 → 1s→2s→4s… 최대 15s 지수 백오프 재시도.
 *   - 그 외 모든 4xx → 영구 실패 처리(failedCount 증가, 재시도 중단, OPFS 보존).
 * - 성공하면 store.remove 하고 진행률을 올린다. TrackProgress의 totalChunks·totalBytes는 enqueue 된 조각 기준(meta 제외).
 * - window 'online' 이벤트가 오면 일시 백오프 대기 중인 재시도를 바로 깨운다.
 * - oldestPendingAgeMs는 재시도·진행 중인 조각 중 가장 오래 기다린 시간(meta·영구 실패·authExpired 중단 제외).
 */
export function createUploader(options: UploaderOptions): Uploader {
  const { episodeId, participantId, participantToken, store, onChange } = options;
  const retryBaseMs = options.retryBaseMs ?? RETRY_BASE_MS;

  const tracks = new Map<string, TrackState>();
  /** 아직 다 올라가지 않은 항목(영구 실패·authExpired 중단 포함). Map 순서 = 들어온 순서 */
  const jobs = new Map<string, Job>();
  /** 캐시 키: `${job.key}:${size}` */
  const urls = new Map<string, { url: string; issuedAtMs: number }>();
  /** 발급 요청 중인 항목(`${job.key}:${size}`) → 그 요청 */
  const urlRequests = new Map<string, Promise<void>>();
  /** 같은 항목에 대한 store 작업(put·get·remove)을 한 줄로 세운다 */
  const keyLocks = new Map<string, Promise<unknown>>();
  const controllers = new Set<AbortController>();

  let active = 0;
  let online = true;
  let authExpired = false;
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let notifyTimer: ReturnType<typeof setTimeout> | null = null;
  let lastNotifyAtMs = 0;

  const refOf = (job: Pick<Job, 'takeId' | 'trackId' | 'item'>): ChunkRef => ({
    episodeId,
    takeId: job.takeId,
    participantId,
    trackId: job.trackId,
    item: job.item,
  });

  function withKey<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = keyLocks.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const settled = next.catch(() => undefined);
    keyLocks.set(key, settled);
    void settled.then(() => {
      if (keyLocks.get(key) === settled) keyLocks.delete(key);
    });
    return next;
  }

  function ensureTrack(takeId: string, trackId: TrackId, kind: TrackKind): TrackState {
    const key = trackKeyOf(takeId, trackId);
    let track = tracks.get(key);
    if (!track) {
      track = { takeId, trackId, kind, totalChunks: 0, uploadedChunks: 0, totalBytes: 0, uploadedBytes: 0, ended: false };
      tracks.set(key, track);
    }
    return track;
  }

  // ── 상태 알림 ─────────────────────────────────────────────

  function snapshot(): UploadSnapshot {
    const now = Date.now();
    const busyTracks = new Set<string>();
    let pendingCount = 0;
    let pendingBytes = 0;
    let failedCount = 0;
    let oldest = Infinity;
    for (const job of jobs.values()) {
      busyTracks.add(job.trackKey);
      if (job.permanentFailed) {
        failedCount += 1;
        continue;
      }
      if (authExpired) continue;
      pendingCount += 1;
      pendingBytes += job.size;
      if (job.item !== 'meta') oldest = Math.min(oldest, job.enqueuedAtMs);
    }
    const trackList: TrackProgress[] = [...tracks.entries()].map(([key, t]) => ({
      takeId: t.takeId,
      trackId: t.trackId,
      kind: t.kind,
      totalChunks: t.totalChunks,
      uploadedChunks: t.uploadedChunks,
      totalBytes: t.totalBytes,
      uploadedBytes: t.uploadedBytes,
      done: t.ended && !busyTracks.has(key),
    }));
    return {
      tracks: trackList,
      pendingCount,
      pendingBytes,
      oldestPendingAgeMs: oldest === Infinity ? 0 : Math.max(0, now - oldest),
      online,
      failedCount,
      authExpired,
    };
  }

  function emit() {
    notifyTimer = null;
    if (disposed || !onChange) return;
    lastNotifyAtMs = Date.now();
    onChange(snapshot());
  }

  /** 상태가 바뀌었다. 알림은 250ms에 한 번으로 묶는다 */
  function changed() {
    if (disposed || !onChange || notifyTimer) return;
    const wait = lastNotifyAtMs + NOTIFY_INTERVAL_MS - Date.now();
    if (wait <= 0) emit();
    else notifyTimer = setTimeout(emit, wait);
  }

  // ── 주소 발급 ─────────────────────────────────────────────

  async function requestUrls(
    takeId: string,
    trackId: TrackId,
    items: UploadItem[],
    sizes: Record<string, number>,
  ): Promise<void> {
    let response;
    try {
      response = await api.uploadUrls({ participantToken, takeId, trackId, items, sizes });
    } catch (error) {
      // ApiCallError는 서버가 응답한 것이고, 그 밖의 오류는 서버에 닿지 못한 것이다
      if (error instanceof ApiCallError) throw error;
      throw new NetworkError(error instanceof Error ? error.message : String(error));
    }
    online = true;
    const issuedAtMs = Date.now();
    for (const { item, url } of response.urls) {
      const itemSize = sizes[String(item)];
      if (itemSize === undefined) continue;
      urls.set(urlCacheKeyOf(jobKeyOf(takeId, trackId, item), itemSize), { url, issuedAtMs });
    }
  }

  function validUrl(cacheKey: string): string | null {
    const cached = urls.get(cacheKey);
    if (!cached) return null;
    if (Date.now() - cached.issuedAtMs >= URL_TTL_MS) {
      urls.delete(cacheKey);
      return null;
    }
    return cached.url;
  }

  async function ensureUrl(job: Job, size: number): Promise<string> {
    const cacheKey = urlCacheKeyOf(job.key, size);
    const cached = validUrl(cacheKey);
    if (cached) return cached;

    let request = urlRequests.get(cacheKey);
    if (!request) {
      // 같은 트랙에서 주소가 없는 항목을 최대 20개까지 묶어 한 번에 받는다
      const batch: { job: Job; size: number; cacheKey: string }[] = [{ job, size, cacheKey }];
      for (const other of jobs.values()) {
        if (batch.length >= URL_BATCH) break;
        if (other === job || other.trackKey !== job.trackKey) continue;
        if (other.permanentFailed || other.writes > 0) continue;
        const otherCacheKey = urlCacheKeyOf(other.key, other.size);
        if (urlRequests.has(otherCacheKey) || validUrl(otherCacheKey)) continue;
        batch.push({ job: other, size: other.size, cacheKey: otherCacheKey });
      }
      const cacheKeys = batch.map((entry) => entry.cacheKey);
      const items = batch.map((entry) => entry.job.item);
      const sizes: Record<string, number> = {};
      for (const entry of batch) {
        sizes[String(entry.job.item)] = entry.size;
      }
      let req: Promise<void> | null = null;
      req = (async () => {
        try {
          await requestUrls(job.takeId, job.trackId, items, sizes);
        } finally {
          for (const key of cacheKeys) if (urlRequests.get(key) === req) urlRequests.delete(key);
        }
      })();
      request = req;
      for (const key of cacheKeys) urlRequests.set(key, req);
    }
    await request;
    const url = validUrl(cacheKey);
    if (!url) throw new Error('업로드 주소를 받지 못했습니다');
    return url;
  }

  // ── 업로드 ───────────────────────────────────────────────

  function isReady(job: Job, now: number) {
    return !job.inFlight && !job.permanentFailed && job.writes === 0 && job.nextAttemptAtMs <= now;
  }

  function clearRetryTimer() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function markAuthExpired() {
    if (authExpired) return;
    authExpired = true;
    clearRetryTimer();
  }

  function markPermanentFailed(job: Job, cacheKey?: string) {
    if (cacheKey) urls.delete(cacheKey);
    job.permanentFailed = true;
    job.nextAttemptAtMs = Infinity;
  }

  function scheduleBackoff(job: Job) {
    job.failures += 1;
    const delay = Math.min(retryBaseMs * 2 ** (job.failures - 1), RETRY_MAX_MS);
    job.nextAttemptAtMs = Date.now() + delay;
  }

  function pump() {
    if (disposed || authExpired) return;
    const now = Date.now();
    for (const job of jobs.values()) {
      if (active >= CONCURRENCY) break;
      if (isReady(job, now)) void upload(job);
    }
    scheduleRetry();
  }

  /** 재시도를 기다리는 항목 중 가장 이른 시각에 다시 pump 한다 */
  function scheduleRetry() {
    clearRetryTimer();
    if (disposed || authExpired || active >= CONCURRENCY) return;
    const now = Date.now();
    let earliest = Infinity;
    for (const job of jobs.values()) {
      if (job.inFlight || job.permanentFailed || job.writes > 0) continue;
      if (job.nextAttemptAtMs > now) earliest = Math.min(earliest, job.nextAttemptAtMs);
    }
    if (earliest !== Infinity) retryTimer = setTimeout(pump, earliest - now);
  }

  async function upload(job: Job) {
    job.inFlight = true;
    active += 1;
    const version = job.version;
    const controller = new AbortController();
    controllers.add(controller);
    let cacheKey: string | undefined;
    try {
      const blob = await withKey(job.key, () => store.get(refOf(job)));
      if (disposed || authExpired) return;
      if (job.version !== version || job.writes > 0) return;
      if (!blob) {
        // store에 없다 = 더 올릴 것이 없다. 진행률은 올리지 않고 큐에서만 뺀다
        jobs.delete(job.key);
        return;
      }
      const size = blob.size;
      cacheKey = urlCacheKeyOf(job.key, size);
      const url = await ensureUrl(job, size);
      if (disposed || authExpired) return;
      if (job.version !== version || job.writes > 0) return;

      let response: Response;
      try {
        // Content-Type이 서명과 어긋나지 않도록 type 없는 Blob으로 감싸 보낸다
        response = await fetch(url, { method: 'PUT', body: new Blob([blob]), signal: controller.signal });
      } catch (error) {
        throw new NetworkError(error instanceof Error ? error.message : String(error));
      }
      if (disposed) return;
      online = true;
      if (!response.ok) {
        throw new PutHttpError(response.status);
      }

      urls.delete(cacheKey);
      job.failures = 0;
      job.nextAttemptAtMs = 0;
      job.refreshed403 = false;
      if (job.version !== version || job.writes > 0) {
        // 올리는 사이 새 내용이 들어왔다(meta 덮어쓰기). 지우지 않고 다시 올린다
        return;
      }
      jobs.delete(job.key);
      if (job.item !== 'meta') {
        const track = tracks.get(job.trackKey);
        if (track) {
          track.uploadedChunks += 1;
          track.uploadedBytes += job.size;
        }
      }
      await withKey(job.key, () => store.remove(refOf(job))).catch((error: unknown) => {
        console.warn('올린 조각을 지우지 못했습니다', error);
      });
    } catch (error) {
      if (disposed) return;
      if (error instanceof ApiCallError) {
        online = true;
        if (error.status === 403) {
          markAuthExpired();
          return;
        }
        if (authExpired || job.version !== version) return;
        if (isTransientStatus(error.status)) {
          scheduleBackoff(job);
          return;
        }
        if (isPermanentClientStatus(error.status)) {
          markPermanentFailed(job, cacheKey);
          return;
        }
        scheduleBackoff(job);
        return;
      }
      if (error instanceof PutHttpError) {
        online = true;
        if (authExpired) return;
        if (error.status === 403) {
          if (cacheKey) urls.delete(cacheKey);
          if (job.version !== version) return;
          if (!job.refreshed403) {
            job.refreshed403 = true;
            job.nextAttemptAtMs = 0;
            return;
          }
          markPermanentFailed(job, cacheKey);
          return;
        }
        if (job.version !== version) return;
        if (isTransientStatus(error.status)) {
          scheduleBackoff(job);
          return;
        }
        if (isPermanentClientStatus(error.status)) {
          markPermanentFailed(job, cacheKey);
          return;
        }
        scheduleBackoff(job);
        return;
      }
      if (error instanceof NetworkError) {
        online = false;
      }
      if (authExpired || job.version !== version) return;
      scheduleBackoff(job);
    } finally {
      controllers.delete(controller);
      job.inFlight = false;
      active -= 1;
      changed();
      pump();
    }
  }

  // ── 큐에 넣기 ─────────────────────────────────────────────

  /** 항목을 큐에 등록한다(아직 쓰기 전). 새로 만든 항목이면 true */
  function register(takeId: string, trackId: TrackId, item: UploadItem, size: number, enqueuedAtMs: number) {
    const key = jobKeyOf(takeId, trackId, item);
    const trackKey = trackKeyOf(takeId, trackId);
    const track = tracks.get(trackKey)!;
    const existing = jobs.get(key);
    if (existing) {
      if (item !== 'meta') track.totalBytes += size - existing.size;
      existing.version += 1;
      existing.size = size;
      return { job: existing, created: false };
    }
    const job: Job = {
      key,
      trackKey,
      takeId,
      trackId,
      item,
      size,
      enqueuedAtMs,
      version: 0,
      writes: 0,
      inFlight: false,
      failures: 0,
      nextAttemptAtMs: 0,
      refreshed403: false,
      permanentFailed: false,
    };
    jobs.set(key, job);
    if (item !== 'meta') {
      track.totalChunks += 1;
      track.totalBytes += size;
    }
    return { job, created: true };
  }

  async function enqueue(takeId: string, trackId: TrackId, kind: TrackKind, item: UploadItem, blob: Blob) {
    const track = ensureTrack(takeId, trackId, kind);
    const ref: ChunkRef = { episodeId, takeId, participantId, trackId, item };
    if (disposed) {
      // 큐는 멈췄어도 다음 방문에 이어 올릴 수 있게 저장만 한다
      await store.put(ref, blob);
      return;
    }
    const previousSize = jobs.get(jobKeyOf(takeId, trackId, item))?.size;
    const { job, created } = register(takeId, trackId, item, blob.size, Date.now());
    job.writes += 1;
    try {
      await withKey(job.key, () => store.put(ref, blob));
    } catch (error) {
      job.writes -= 1;
      if (created && job.writes === 0 && !job.inFlight) {
        // 쓰지 못한 항목은 큐에서 빼고 합계도 되돌린다
        jobs.delete(job.key);
        if (item !== 'meta') {
          track.totalChunks -= 1;
          track.totalBytes -= job.size;
        }
      } else if (!created && previousSize !== undefined) {
        if (item !== 'meta') track.totalBytes += previousSize - job.size;
        job.size = previousSize;
      }
      changed();
      pump();
      throw error;
    }
    job.writes -= 1;
    if (!created) {
      job.permanentFailed = false;
      job.refreshed403 = false;
      job.failures = 0;
      job.nextAttemptAtMs = 0;
    }
    changed();
    pump();
  }

  function markTrackEnded(takeId: string, trackId: TrackId) {
    const track = tracks.get(trackKeyOf(takeId, trackId));
    if (!track) {
      // 조각 없이 끝난 트랙도 표에 남긴다
      ensureTrack(takeId, trackId, kindOfTrackId(trackId)).ended = true;
    } else {
      track.ended = true;
    }
    changed();
  }

  async function resumePending(): Promise<number> {
    const pending = await store.listPending(episodeId);
    if (disposed) return 0;
    let added = 0;
    for (const { ref, size, savedAtMs } of pending) {
      // 이 참가자 이름으로만 올릴 수 있다
      if (ref.participantId !== participantId) continue;
      const track = ensureTrack(ref.takeId, ref.trackId, kindOfTrackId(ref.trackId));
      track.ended = true;
      if (jobs.has(jobKeyOf(ref.takeId, ref.trackId, ref.item))) continue;
      register(ref.takeId, ref.trackId, ref.item, size, Math.min(savedAtMs, Date.now()));
      added += 1;
    }
    changed();
    pump();
    return added;
  }

  // ── 그 밖 ────────────────────────────────────────────────

  /** 네트워크가 돌아오면 일시 백오프 대기 중인 재시도를 바로 깨운다 */
  function handleOnline() {
    if (disposed || authExpired) return;
    for (const job of jobs.values()) {
      if (!job.permanentFailed) job.nextAttemptAtMs = 0;
    }
    pump();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearRetryTimer();
    if (notifyTimer) clearTimeout(notifyTimer);
    notifyTimer = null;
    if (typeof window !== 'undefined') window.removeEventListener('online', handleOnline);
    for (const controller of controllers) controller.abort();
    controllers.clear();
  }

  if (typeof window !== 'undefined') window.addEventListener('online', handleOnline);

  return { enqueue, markTrackEnded, resumePending, snapshot, dispose };
}
