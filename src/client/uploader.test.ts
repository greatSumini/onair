import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { UploadItem, UploadUrlRequest, UploadUrlResponse } from '@/shared/types';
import type { ChunkRef, ChunkStore, PendingChunk } from './chunk-store';
import { createUploader } from './uploader';

const keyOfRef = (ref: ChunkRef) => `${ref.episodeId}/${ref.takeId}/${ref.participantId}/${ref.trackId}/${ref.item}`;

function createMemoryStore(): ChunkStore {
  const map = new Map<string, { ref: ChunkRef; blob: Blob; savedAtMs: number }>();
  return {
    degraded: false,
    async put(ref, blob) {
      map.set(keyOfRef(ref), { ref: { ...ref }, blob, savedAtMs: Date.now() });
    },
    async get(ref) {
      return map.get(keyOfRef(ref))?.blob ?? null;
    },
    async remove(ref) {
      map.delete(keyOfRef(ref));
    },
    async listPending(episodeId) {
      const out: PendingChunk[] = [];
      for (const entry of map.values()) {
        if (entry.ref.episodeId !== episodeId) continue;
        out.push({ ref: { ...entry.ref }, size: entry.blob.size, savedAtMs: entry.savedAtMs });
      }
      return out;
    },
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(5);
  }
  throw new Error('waitUntil timed out');
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function withMockFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
  fn: () => Promise<void>,
): Promise<void> {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = original;
  }
}

const EPISODE_ID = 'ep-test';
const PARTICIPANT_ID = 'p-host';
const PARTICIPANT_TOKEN = 'ptok-valid';

function makeRef(takeId: string, trackId: string, item: UploadItem): ChunkRef {
  return { episodeId: EPISODE_ID, takeId, participantId: PARTICIPANT_ID, trackId, item };
}

describe('createUploader', () => {
  it('upload-url 요청에 items와 additive sizes 맵을 함께 전송한다', async () => {
    const store = createMemoryStore();
    const urlRequests: UploadUrlRequest[] = [];
    const putUrls: string[] = [];

    await withMockFetch(
      async (url, init) => {
        if (url === '/api/upload-url') {
          const body = JSON.parse(String(init?.body)) as UploadUrlRequest;
          urlRequests.push(body);
          const urls = body.items.map((item) => ({
            item,
            url: `https://storage.test/${body.takeId}/${body.trackId}/${item}?size=${body.sizes?.[String(item)] ?? ''}`,
          }));
          return jsonResponse({ urls } satisfies UploadUrlResponse);
        }
        if (init?.method === 'PUT') {
          putUrls.push(url);
          return new Response(null, { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      },
      async () => {
        const uploader = createUploader({
          episodeId: EPISODE_ID,
          participantId: PARTICIPANT_ID,
          participantToken: PARTICIPANT_TOKEN,
          store,
          retryBaseMs: 10,
        });
        try {
          const chunk0 = new Blob(['abcd']); // 4 bytes
          const meta = new Blob(['{"startedAtMs":1000}']); // 20 bytes
          await uploader.enqueue('t01', 'mic-01', 'mic', 0, chunk0);
          await uploader.enqueue('t01', 'mic-01', 'mic', 'meta', meta);
          uploader.markTrackEnded('t01', 'mic-01');

          await waitUntil(() => {
            const snap = uploader.snapshot();
            return snap.tracks.length === 1 && snap.tracks[0].done && snap.pendingCount === 0;
          });

          assert.ok(urlRequests.length >= 1);
          const mergedSizes: Record<string, number> = {};
          const seenItems: UploadItem[] = [];
          for (const req of urlRequests) {
            assert.equal(req.participantToken, PARTICIPANT_TOKEN);
            assert.ok(req.sizes, 'sizes 맵이 포함돼야 한다');
            for (const item of req.items) {
              seenItems.push(item);
              mergedSizes[String(item)] = req.sizes[String(item)];
            }
          }
          assert.deepEqual(new Set(seenItems), new Set<UploadItem>([0, 'meta']));
          assert.equal(mergedSizes['0'], chunk0.size);
          assert.equal(mergedSizes['meta'], meta.size);
          assert.equal(putUrls.length, 2);
          assert.equal(await store.get(makeRef('t01', 'mic-01', 0)), null);
          assert.equal(await store.get(makeRef('t01', 'mic-01', 'meta')), null);
        } finally {
          uploader.dispose();
        }
      },
    );
  });

  for (const status of [400, 404, 413]) {
    it(`PUT ${status}는 재시도 0회로 영구 실패 처리하고 OPFS 조각을 보존한다`, async () => {
      const store = createMemoryStore();
      let urlCalls = 0;
      let putCalls = 0;

      await withMockFetch(
        async (url, init) => {
          if (url === '/api/upload-url') {
            urlCalls += 1;
            const body = JSON.parse(String(init?.body)) as UploadUrlRequest;
            return jsonResponse({
              urls: body.items.map((item) => ({ item, url: `https://storage.test/put/${item}` })),
            } satisfies UploadUrlResponse);
          }
          if (init?.method === 'PUT') {
            putCalls += 1;
            return new Response('rejected', { status });
          }
          throw new Error(`unexpected fetch: ${url}`);
        },
        async () => {
          const uploader = createUploader({
            episodeId: EPISODE_ID,
            participantId: PARTICIPANT_ID,
            participantToken: PARTICIPANT_TOKEN,
            store,
            retryBaseMs: 10,
          });
          try {
            const payload = new Blob(['chunk-data']);
            await uploader.enqueue('t01', 'mic-01', 'mic', 0, payload);
            uploader.markTrackEnded('t01', 'mic-01');

            await waitUntil(() => uploader.snapshot().failedCount === 1);
            // 재시도가 예약되지 않았는지 백오프 간격보다 길게 대기해 확인한다
            await sleep(50);

            const snap = uploader.snapshot();
            assert.equal(urlCalls, 1);
            assert.equal(putCalls, 1);
            assert.equal(snap.failedCount, 1);
            assert.equal(snap.pendingCount, 0);
            assert.equal(snap.authExpired, false);
            assert.equal(snap.tracks[0]?.done, false);

            const preserved = await store.get(makeRef('t01', 'mic-01', 0));
            assert.ok(preserved, 'OPFS 조각이 보존돼야 한다');
            assert.equal(await preserved.text(), 'chunk-data');
          } finally {
            uploader.dispose();
          }
        },
      );
    });
  }

  it('upload-url 403은 authExpired=true로 모든 재시도를 중단하고 OPFS 조각을 보존한다', async () => {
    const store = createMemoryStore();
    let urlCalls = 0;
    let putCalls = 0;

    await withMockFetch(
      async (url, init) => {
        if (url === '/api/upload-url') {
          urlCalls += 1;
          return jsonResponse({ error: '참가자 업로드 인증이 유효하지 않습니다' }, 403);
        }
        if (init?.method === 'PUT') {
          putCalls += 1;
          return new Response(null, { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      },
      async () => {
        const uploader = createUploader({
          episodeId: EPISODE_ID,
          participantId: PARTICIPANT_ID,
          participantToken: PARTICIPANT_TOKEN,
          store,
          retryBaseMs: 10,
        });
        try {
          await uploader.enqueue('t01', 'mic-01', 'mic', 0, new Blob(['chunk-0']));
          await uploader.enqueue('t01', 'cam-01', 'cam', 0, new Blob(['cam-0']));
          uploader.markTrackEnded('t01', 'mic-01');
          uploader.markTrackEnded('t01', 'cam-01');

          await waitUntil(() => uploader.snapshot().authExpired);
          const callsAtExpire = urlCalls;
          await sleep(50);

          const snap = uploader.snapshot();
          assert.equal(snap.authExpired, true);
          assert.equal(snap.pendingCount, 0);
          assert.equal(snap.failedCount, 0);
          assert.equal(urlCalls, callsAtExpire, 'authExpired 이후 추가 upload-url 재시도가 없어야 한다');
          assert.equal(putCalls, 0);
          assert.equal(snap.tracks.every((t) => !t.done), true);

          assert.equal(await (await store.get(makeRef('t01', 'mic-01', 0)))?.text(), 'chunk-0');
          assert.equal(await (await store.get(makeRef('t01', 'cam-01', 0)))?.text(), 'cam-0');
        } finally {
          uploader.dispose();
        }
      },
    );
  });

  it('upload-url 404 등 기타 4xx는 영구 실패 처리하고 OPFS 조각을 보존한다', async () => {
    const store = createMemoryStore();
    let urlCalls = 0;

    await withMockFetch(
      async (url) => {
        if (url === '/api/upload-url') {
          urlCalls += 1;
          return jsonResponse({ error: 'take가 없습니다' }, 404);
        }
        throw new Error(`unexpected fetch: ${url}`);
      },
      async () => {
        const uploader = createUploader({
          episodeId: EPISODE_ID,
          participantId: PARTICIPANT_ID,
          participantToken: PARTICIPANT_TOKEN,
          store,
          retryBaseMs: 10,
        });
        try {
          await uploader.enqueue('t99', 'mic-01', 'mic', 0, new Blob(['orphan']));
          uploader.markTrackEnded('t99', 'mic-01');

          await waitUntil(() => uploader.snapshot().failedCount === 1);
          await sleep(50);

          const snap = uploader.snapshot();
          assert.equal(urlCalls, 1);
          assert.equal(snap.failedCount, 1);
          assert.equal(snap.pendingCount, 0);
          assert.equal(snap.authExpired, false);
          assert.equal(snap.tracks[0]?.done, false);
          assert.equal(await (await store.get(makeRef('t99', 'mic-01', 0)))?.text(), 'orphan');
        } finally {
          uploader.dispose();
        }
      },
    );
  });

  it('PUT 403 후 URL을 1회 재발급해 두 번째가 200이면 성공하고 조각을 삭제한다', async () => {
    const store = createMemoryStore();
    let urlIssueCount = 0;
    const putHistory: string[] = [];

    await withMockFetch(
      async (url, init) => {
        if (url === '/api/upload-url') {
          urlIssueCount += 1;
          const seq = urlIssueCount;
          const body = JSON.parse(String(init?.body)) as UploadUrlRequest;
          return jsonResponse({
            urls: body.items.map((item) => ({ item, url: `https://storage.test/v${seq}/${item}` })),
          } satisfies UploadUrlResponse);
        }
        if (init?.method === 'PUT') {
          putHistory.push(url);
          if (url.includes('/v1/')) return new Response('expired signature', { status: 403 });
          return new Response(null, { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      },
      async () => {
        const uploader = createUploader({
          episodeId: EPISODE_ID,
          participantId: PARTICIPANT_ID,
          participantToken: PARTICIPANT_TOKEN,
          store,
          retryBaseMs: 10,
        });
        try {
          await uploader.enqueue('t01', 'mic-01', 'mic', 0, new Blob(['ok-after-refresh']));
          uploader.markTrackEnded('t01', 'mic-01');

          await waitUntil(() => uploader.snapshot().tracks[0]?.done === true);

          const snap = uploader.snapshot();
          assert.equal(urlIssueCount, 2);
          assert.deepEqual(putHistory, ['https://storage.test/v1/0', 'https://storage.test/v2/0']);
          assert.equal(snap.failedCount, 0);
          assert.equal(snap.pendingCount, 0);
          assert.equal(snap.authExpired, false);
          assert.equal(await store.get(makeRef('t01', 'mic-01', 0)), null);
        } finally {
          uploader.dispose();
        }
      },
    );
  });

  it('PUT 403 재발급 후에도 403이면 영구 실패 처리하고 OPFS 조각을 보존한다', async () => {
    const store = createMemoryStore();
    let urlIssueCount = 0;
    let putCalls = 0;

    await withMockFetch(
      async (url, init) => {
        if (url === '/api/upload-url') {
          urlIssueCount += 1;
          const seq = urlIssueCount;
          const body = JSON.parse(String(init?.body)) as UploadUrlRequest;
          return jsonResponse({
            urls: body.items.map((item) => ({ item, url: `https://storage.test/v${seq}/${item}` })),
          } satisfies UploadUrlResponse);
        }
        if (init?.method === 'PUT') {
          putCalls += 1;
          return new Response('still forbidden', { status: 403 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      },
      async () => {
        const uploader = createUploader({
          episodeId: EPISODE_ID,
          participantId: PARTICIPANT_ID,
          participantToken: PARTICIPANT_TOKEN,
          store,
          retryBaseMs: 10,
        });
        try {
          await uploader.enqueue('t01', 'mic-01', 'mic', 0, new Blob(['double-403']));
          uploader.markTrackEnded('t01', 'mic-01');

          await waitUntil(() => uploader.snapshot().failedCount === 1);
          await sleep(50);

          const snap = uploader.snapshot();
          assert.equal(urlIssueCount, 2);
          assert.equal(putCalls, 2);
          assert.equal(snap.failedCount, 1);
          assert.equal(snap.pendingCount, 0);
          assert.equal(snap.authExpired, false);
          assert.equal(snap.tracks[0]?.done, false);
          assert.equal(await (await store.get(makeRef('t01', 'mic-01', 0)))?.text(), 'double-403');
        } finally {
          uploader.dispose();
        }
      },
    );
  });

  for (const transientStatus of [503, 429]) {
    it(`PUT ${transientStatus}는 영구 실패로 가지 않고 백오프 재시도 뒤 200에서 성공한다`, async () => {
      const store = createMemoryStore();
      let putCalls = 0;
      const putAtMs: number[] = [];
      let midSnapshotFailedCount: number | null = null;
      let midSnapshotPendingCount: number | null = null;
      let uploaderRef: ReturnType<typeof createUploader> | null = null;

      await withMockFetch(
        async (url, init) => {
          if (url === '/api/upload-url') {
            const body = JSON.parse(String(init?.body)) as UploadUrlRequest;
            return jsonResponse({
              urls: body.items.map((item) => ({ item, url: `https://storage.test/put/${item}` })),
            } satisfies UploadUrlResponse);
          }
          if (init?.method === 'PUT') {
            putCalls += 1;
            putAtMs.push(Date.now());
            if (putCalls === 2 && uploaderRef) {
              const mid = uploaderRef.snapshot();
              midSnapshotFailedCount = mid.failedCount;
              midSnapshotPendingCount = mid.pendingCount;
            }
            if (putCalls <= 2) return new Response('try again', { status: transientStatus });
            return new Response(null, { status: 200 });
          }
          throw new Error(`unexpected fetch: ${url}`);
        },
        async () => {
          const uploader = createUploader({
            episodeId: EPISODE_ID,
            participantId: PARTICIPANT_ID,
            participantToken: PARTICIPANT_TOKEN,
            store,
            retryBaseMs: 20,
          });
          uploaderRef = uploader;
          try {
            await uploader.enqueue('t01', 'mic-01', 'mic', 0, new Blob(['transient-payload']));
            uploader.markTrackEnded('t01', 'mic-01');

            await waitUntil(() => uploader.snapshot().tracks[0]?.done === true);

            const snap = uploader.snapshot();
            assert.equal(putCalls, 3);
            assert.equal(midSnapshotFailedCount, 0);
            assert.equal(midSnapshotPendingCount, 1);
            assert.ok(putAtMs[2] - putAtMs[0] >= 35, '지수 백오프 대기 후 재시도해야 한다');
            assert.equal(snap.failedCount, 0);
            assert.equal(snap.pendingCount, 0);
            assert.equal(snap.online, true);
            assert.equal(await store.get(makeRef('t01', 'mic-01', 0)), null);
          } finally {
            uploader.dispose();
          }
        },
      );
    });
  }

  it('meta 크기가 바뀌면 캐시 키가 달라져 새 URL을 발급받는다', async () => {
    const store = createMemoryStore();
    const urlRequests: UploadUrlRequest[] = [];
    const putUrls: string[] = [];

    const metaV1 = new Blob(['{"endedAtMs":null}']); // 18 bytes
    const metaV2 = new Blob(['{"endedAtMs":1700000005000,"chunkCount":3}']); // 42 bytes
    assert.notEqual(metaV1.size, metaV2.size);

    await withMockFetch(
      async (url, init) => {
        if (url === '/api/upload-url') {
          const body = JSON.parse(String(init?.body)) as UploadUrlRequest;
          urlRequests.push(body);
          return jsonResponse({
            urls: body.items.map((item) => ({
              item,
              url: `https://storage.test/meta?size=${body.sizes?.[String(item)] ?? 'none'}`,
            })),
          } satisfies UploadUrlResponse);
        }
        if (init?.method === 'PUT') {
          putUrls.push(url);
          // 1차 PUT(metaV1)은 503으로 실패시켜 이전 size의 URL을 캐시에 남긴다
          if (url.endsWith(`size=${metaV1.size}`)) {
            return new Response('temporary error', { status: 503 });
          }
          return new Response(null, { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      },
      async () => {
        const uploader = createUploader({
          episodeId: EPISODE_ID,
          participantId: PARTICIPANT_ID,
          participantToken: PARTICIPANT_TOKEN,
          store,
          retryBaseMs: 500, // metaV1 재시도 전에 metaV2를 덮어쓸 여유를 둔다
        });
        try {
          await uploader.enqueue('t01', 'mic-01', 'mic', 'meta', metaV1);
          await waitUntil(() => putUrls.length === 1);
          assert.equal(urlRequests.length, 1);
          assert.equal(urlRequests[0].sizes?.meta, metaV1.size);

          // metaV1 URL이 캐시에 남아 있는 상태에서 크기가 다른 metaV2를 enqueue
          await uploader.enqueue('t01', 'mic-01', 'mic', 'meta', metaV2);
          uploader.markTrackEnded('t01', 'mic-01');

          await waitUntil(() => uploader.snapshot().tracks[0]?.done === true);

          assert.equal(urlRequests.length, 2, '크기가 달라졌으므로 새 URL을 발급받아야 한다');
          assert.equal(urlRequests[1].sizes?.meta, metaV2.size);
          assert.deepEqual(putUrls, [
            `https://storage.test/meta?size=${metaV1.size}`,
            `https://storage.test/meta?size=${metaV2.size}`,
          ]);
          assert.equal(await store.get(makeRef('t01', 'mic-01', 'meta')), null);
        } finally {
          uploader.dispose();
        }
      },
    );
  });
});
