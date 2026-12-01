// 조각을 저장소로 올리는 큐. 조각을 먼저 ChunkStore에 쓰고, 서명된 주소를 받아 PUT 하고, 성공하면 지운다. 실패하면 계속 다시 시도한다.
import { millisecondsInMinute } from 'date-fns/constants';
import { kindOfTrackId } from '@/shared/keys';
import type { TrackId, TrackKind, TrackProgress, UploadItem, UploadSnapshot } from '@/shared/types';
import { ApiCallError, api } from './api';
import type { ChunkRef, ChunkStore } from './chunk-store';

export interface UploaderOptions {
  episodeId: string;
  token?: string;
  participantId: string;
  participantToken: string;
  store: ChunkStore;
  /** 상태가 바뀔 때마다(조각 추가·업로드 성공·실패). 초당 4번 이하로 묶어서 부른다 */
  onChange?: (snapshot: UploadSnapshot) => void;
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
  /** 큐가 비고 진행 중인 업로드가 없을 때 resolve */
  whenIdle(): Promise<void>;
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
  /** 연속 실패 횟수 */
  failures: number;
  nextAttemptAtMs: number;
}

class NetworkError extends Error {}

const trackKeyOf = (takeId: string, trackId: TrackId) => `${takeId}/${trackId}`;
const jobKeyOf = (takeId: string, trackId: TrackId, item: UploadItem) => `${takeId}/${trackId}/${item}`;

/**
 * 동작 규칙:
 * - 동시 업로드 3개. 한 트랙 안에서는 번호 순서를 지키지 않아도 된다(저장 경로에 번호가 있다).
 * - 주소 발급은 api.uploadUrls로 트랙별로 묶어 한 번에 최대 20개. 발급받은 주소는 50분 동안 재사용한다.
 * - PUT은 fetch(url, {method:'PUT', body: blob}). 2xx만 성공. 실패하면 1s→2s→4s… 최대 15s 간격으로 무한 재시도하고,
 *   403이면 주소를 버리고 새로 받는다. 네트워크 오류면 snapshot.online=false, 한 번이라도 성공하면 true.
 * - 성공하면 store.remove 하고 진행률을 올린다. TrackProgress의 totalChunks·totalBytes는 enqueue 된 조각 기준(meta 제외).
 * - window 'online' 이벤트가 오면 대기 중인 재시도를 바로 깨운다.
 * - oldestPendingAgeMs는 큐에 가장 오래 있은 조각의 대기 시간(meta 제외).
 */
export function createUploader(options: UploaderOptions): Uploader {
  const { episodeId, participantId, participantToken, store, onChange } = options;

  const tracks = new Map<string, TrackState>();
  /** 아직 다 올라가지 않은 항목. Map 순서 = 들어온 순서 */
  const jobs = new Map<string, Job>();
  const urls = new Map<string, { url: string; issuedAtMs: number }>();
  /** 발급 요청 중인 항목 → 그 요청 */
  const urlRequests = new Map<string, Promise<void>>();
  /** 같은 항목에 대한 store 작업(put·get·remove)을 한 줄로 세운다 */
  const keyLocks = new Map<string, Promise<unknown>>();
  const controllers = new Set<AbortController>();
  let idleWaiters: (() => void)[] = [];

  let active = 0;
  let online = true;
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
    let pendingBytes = 0;
    let oldest = Infinity;
    for (const job of jobs.values()) {
      busyTracks.add(job.trackKey);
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
      pendingCount: jobs.size,
      pendingBytes,
      oldestPendingAgeMs: oldest === Infinity ? 0 : Math.max(0, now - oldest),
      online,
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
    checkIdle();
    if (disposed || !onChange || notifyTimer) return;
    const wait = lastNotifyAtMs + NOTIFY_INTERVAL_MS - Date.now();
    if (wait <= 0) emit();
    else notifyTimer = setTimeout(emit, wait);
  }

  function checkIdle() {
    if (jobs.size > 0 || active > 0 || idleWaiters.length === 0) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) resolve();
  }

  // ── 주소 발급 ─────────────────────────────────────────────

  async function requestUrls(takeId: string, trackId: TrackId, items: UploadItem[]): Promise<void> {
    let response;
    try {
      response = await api.uploadUrls({ participantToken, takeId, trackId, items });
    } catch (error) {
      // ApiCallError는 서버가 응답한 것이고, 그 밖의 오류는 서버에 닿지 못한 것이다
      if (error instanceof ApiCallError) throw error;
      throw new NetworkError(error instanceof Error ? error.message : String(error));
    }
    const issuedAtMs = Date.now();
    for (const { item, url } of response.urls) {
      urls.set(jobKeyOf(takeId, trackId, item), { url, issuedAtMs });
    }
  }

  function validUrl(key: string): string | null {
    const cached = urls.get(key);
    if (!cached) return null;
    if (Date.now() - cached.issuedAtMs >= URL_TTL_MS) {
      urls.delete(key);
      return null;
    }
    return cached.url;
  }

  async function ensureUrl(job: Job): Promise<string> {
    const cached = validUrl(job.key);
    if (cached) return cached;

    let request = urlRequests.get(job.key);
    if (!request) {
      // 같은 트랙에서 주소가 없는 항목을 최대 20개까지 묶어 한 번에 받는다
      const batch: Job[] = [job];
      for (const other of jobs.values()) {
        if (batch.length >= URL_BATCH) break;
        if (other === job || other.trackKey !== job.trackKey) continue;
        if (urlRequests.has(other.key) || validUrl(other.key)) continue;
        batch.push(other);
      }
      const keys = batch.map((j) => j.key);
      const req = requestUrls(
        job.takeId,
        job.trackId,
        batch.map((j) => j.item),
      );
      request = req;
      for (const key of keys) urlRequests.set(key, req);
      void req
        .catch(() => undefined)
        .then(() => {
          for (const key of keys) if (urlRequests.get(key) === req) urlRequests.delete(key);
        });
    }
    await request;
    const url = validUrl(job.key);
    if (!url) throw new Error('업로드 주소를 받지 못했습니다');
    return url;
  }

  // ── 업로드 ───────────────────────────────────────────────

  function isReady(job: Job, now: number) {
    return !job.inFlight && job.writes === 0 && job.nextAttemptAtMs <= now;
  }

  function pump() {
    if (disposed) return;
    const now = Date.now();
    for (const job of jobs.values()) {
      if (active >= CONCURRENCY) break;
      if (isReady(job, now)) void upload(job);
    }
    scheduleRetry();
  }

  /** 재시도를 기다리는 항목 중 가장 이른 시각에 다시 pump 한다 */
  function scheduleRetry() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (disposed || active >= CONCURRENCY) return;
    const now = Date.now();
    let earliest = Infinity;
    for (const job of jobs.values()) {
      if (job.inFlight || job.writes > 0) continue;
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
    try {
      const blob = await withKey(job.key, () => store.get(refOf(job)));
      if (disposed) return;
      if (!blob) {
        // store에 없다 = 더 올릴 것이 없다. 진행률은 올리지 않고 큐에서만 뺀다
        if (job.version === version && job.writes === 0) jobs.delete(job.key);
        return;
      }
      const url = await ensureUrl(job);
      if (disposed) return;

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
        if (response.status === 403) urls.delete(job.key);
        throw new Error(`업로드 실패 (${response.status})`);
      }

      urls.delete(job.key);
      job.failures = 0;
      job.nextAttemptAtMs = 0;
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
      if (error instanceof NetworkError) online = false;
      else if (error instanceof ApiCallError) online = true;
      job.failures += 1;
      const delay = Math.min(RETRY_BASE_MS * 2 ** (job.failures - 1), RETRY_MAX_MS);
      job.nextAttemptAtMs = Date.now() + delay;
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

  function whenIdle(): Promise<void> {
    if (jobs.size === 0 && active === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      idleWaiters.push(resolve);
    });
  }

  /** 네트워크가 돌아오면 기다리던 재시도를 바로 깨운다 */
  function handleOnline() {
    for (const job of jobs.values()) job.nextAttemptAtMs = 0;
    pump();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (notifyTimer) clearTimeout(notifyTimer);
    retryTimer = null;
    notifyTimer = null;
    if (typeof window !== 'undefined') window.removeEventListener('online', handleOnline);
    for (const controller of controllers) controller.abort();
    controllers.clear();
  }

  if (typeof window !== 'undefined') window.addEventListener('online', handleOnline);

  return { enqueue, markTrackEnded, resumePending, snapshot, whenIdle, dispose };
}
