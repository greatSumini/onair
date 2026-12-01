import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createEpisode } from '@/server/episodes';
import { getStorage, resetStorageForTest } from '@/server/storage';
import { signParticipantToken } from '@/server/token';
import { episodeKey } from '@/shared/keys';
import type { Episode, UploadUrlResponse } from '@/shared/types';
import { MAX_CHUNK_BYTES, MAX_META_BYTES, POST, TAKE_UPLOAD_GRACE_MS } from './route';

describe('POST /api/upload-url 업로드 제한 · 하위 호환 검증', () => {
  let tmpDir: string;
  let savedStorage: string | undefined;
  let savedLocalDir: string | undefined;

  before(async () => {
    savedStorage = process.env.STORAGE;
    savedLocalDir = process.env.LOCAL_STORAGE_DIR;
    tmpDir = await mkdtemp(join(tmpdir(), 'podroom-upload-url-test-'));
    process.env.STORAGE = 'local';
    process.env.LOCAL_STORAGE_DIR = tmpDir;
    resetStorageForTest();
  });

  after(async () => {
    if (savedStorage === undefined) delete process.env.STORAGE;
    else process.env.STORAGE = savedStorage;
    if (savedLocalDir === undefined) delete process.env.LOCAL_STORAGE_DIR;
    else process.env.LOCAL_STORAGE_DIR = savedLocalDir;
    resetStorageForTest();
    await rm(tmpDir, { recursive: true, force: true });
  });

  async function seedEpisodeWithTake(take: { id: string; startAtMs: number; stoppedAtMs: number | null }) {
    const storage = getStorage();
    const episode = await createEpisode(storage, '업로드 테스트 회차');
    const updated: Episode = { ...episode, takes: [take] };
    await storage.putJson(episodeKey(episode.id), updated);
    const participantId = 'g_uploadtester1';
    const participantToken = signParticipantToken({
      episodeId: episode.id,
      participantId,
      role: 'guest',
      expMs: Date.now() + 3600_000,
    });
    return { episode: updated, participantId, participantToken };
  }

  async function postUploadUrl(body: Record<string, unknown>) {
    const req = new Request('http://localhost:3210/api/upload-url', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return POST(req);
  }

  it('isTrackId 규칙을 위반한 trackId는 400을 반환한다', async () => {
    const now = Date.now();
    const { participantToken } = await seedEpisodeWithTake({ id: 't01', startAtMs: now - 10_000, stoppedAtMs: null });

    for (const badTrackId of ['mic-00', 'screen-100', '../x', 'audio-01', 'mic-1']) {
      const res = await postUploadUrl({
        participantToken,
        takeId: 't01',
        trackId: badTrackId,
        items: [0],
      });
      assert.equal(res.status, 400, `${badTrackId}는 400이어야 한다`);
    }
  });

  it('구 형식(sizes 없음) 요청은 200으로 양방향 호환된다', async () => {
    const now = Date.now();
    const { participantToken } = await seedEpisodeWithTake({ id: 't01', startAtMs: now - 10_000, stoppedAtMs: null });

    const res = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'mic-01',
      items: [0, 1, 'meta'],
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as UploadUrlResponse;
    assert.equal(body.urls.length, 3);
    assert.equal(body.urls[0].item, 0);
    assert.equal(body.urls[2].item, 'meta');
  });

  it('additive sizes가 제한 이내면 200, 초과면 413, 비정수/음수면 400을 반환한다', async () => {
    const now = Date.now();
    const { participantToken } = await seedEpisodeWithTake({ id: 't01', startAtMs: now - 10_000, stoppedAtMs: null });

    // 허용 범위 최대 경계값
    const okRes = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'cam-02',
      items: [0, 'meta'],
      sizes: { '0': MAX_CHUNK_BYTES, meta: MAX_META_BYTES },
    });
    assert.equal(okRes.status, 200);

    // 조각 32MiB 초과 -> 413
    const bigChunk = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'cam-02',
      items: [0],
      sizes: { '0': MAX_CHUNK_BYTES + 1 },
    });
    assert.equal(bigChunk.status, 413);

    // meta 64KiB 초과 -> 413
    const bigMeta = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'cam-02',
      items: ['meta'],
      sizes: { meta: MAX_META_BYTES + 1 },
    });
    assert.equal(bigMeta.status, 413);

    // 음수 · 소수 -> 400
    const negRes = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'cam-02',
      items: [0],
      sizes: { '0': -1 },
    });
    assert.equal(negRes.status, 400);

    const floatRes = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'cam-02',
      items: [0],
      sizes: { '0': 12.5 },
    });
    assert.equal(floatRes.status, 400);
  });

  it('미래 조각 번호 상한(Math.ceil(elapsedMs / 4000) + 15)을 초과하면 409를 반환한다', async () => {
    const now = Date.now();
    // 경과 20초 -> maxSeq = Math.ceil(20000 / 4000) + 15 = 20
    const { participantToken } = await seedEpisodeWithTake({
      id: 't01',
      startAtMs: now - 20_000,
      stoppedAtMs: now,
    });

    const okAtBound = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'screen-01',
      items: [20],
    });
    assert.equal(okAtBound.status, 200);

    const overBound = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'screen-01',
      items: [21],
    });
    assert.equal(overBound.status, 409);
  });

  it('정지 후 24시간을 초과한 take에 업로드 URL을 요청하면 409를 반환한다', async () => {
    const now = Date.now();
    const expiredStop = now - TAKE_UPLOAD_GRACE_MS - 60_000;
    const { participantToken } = await seedEpisodeWithTake({
      id: 't01',
      startAtMs: expiredStop - 60_000,
      stoppedAtMs: expiredStop,
    });

    const expiredRes = await postUploadUrl({
      participantToken,
      takeId: 't01',
      trackId: 'mic-01',
      items: [0],
    });
    assert.equal(expiredRes.status, 409);

    // 정지 후 1시간 이내 take는 허용
    const recentStop = now - 3600_000;
    const recent = await seedEpisodeWithTake({
      id: 't01',
      startAtMs: recentStop - 60_000,
      stoppedAtMs: recentStop,
    });
    const okRes = await postUploadUrl({
      participantToken: recent.participantToken,
      takeId: 't01',
      trackId: 'mic-01',
      items: [0],
    });
    assert.equal(okRes.status, 200);
  });
});
