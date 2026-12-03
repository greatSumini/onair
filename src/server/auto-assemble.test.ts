import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { itemKey } from '@/shared/keys';
import type { TrackKind } from '@/shared/types';
import {
  AUTO_ASSEMBLE_GIVE_UP_MS,
  AUTO_ASSEMBLE_WAIT_MS,
  getAutoAssembleDeadline,
  processAutoAssemblePending,
  scheduleAutoAssemble,
} from './auto-assemble';
import { resetDbForTest, upsertGoogleUser } from './db';
import { createEpisode, registerParticipant, startTake, stopTake } from './episodes';
import { enqueueAssembleJob, getLatestAssembleJob } from './jobs';
import { getStorage, resetStorageForTest } from './storage';

describe('녹화 정지 후 자동 합치기', () => {
  let tmpDir: string;

  before(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'podroom-auto-assemble-test-'));
    process.env.STORAGE = 'local';
    process.env.LOCAL_STORAGE_DIR = tmpDir;
    resetStorageForTest();
  });

  beforeEach(() => {
    process.env.DB = 'sqlite';
    process.env.LOCAL_DB_FILE = ':memory:';
    resetDbForTest();
  });

  after(async () => {
    resetStorageForTest();
    resetDbForTest();
    await rm(tmpDir, { recursive: true, force: true });
  });

  async function setup(suffix: string) {
    const owner = await upsertGoogleUser({
      googleSub: `sub-${suffix}`,
      email: `${suffix}@example.com`,
      name: suffix,
      picture: null,
      forceApproved: true,
    });
    const storage = getStorage();
    const episode = await createEpisode(storage, `회차 ${suffix}`);
    await registerParticipant(storage, episode.id, { id: 'p-host', displayName: '진행자', role: 'host' });
    await startTake(storage, episode.id);
    const stopped = await stopTake(storage, episode.id);
    assert.ok(stopped && stopped.take.stoppedAtMs !== null);
    const take = stopped.take as typeof stopped.take & { stoppedAtMs: number };
    await scheduleAutoAssemble({ episodeId: episode.id, takeId: take.id, ownerId: owner.id, stoppedAtMs: take.stoppedAtMs });
    return { owner, storage, episodeId: episode.id, take };
  }

  async function putTrack(episodeId: string, takeId: string, trackId: 'mic-01' | 'cam-01', kind: TrackKind, ended = true) {
    const storage = getStorage();
    for (let i = 0; i < 2; i++) {
      await storage.putBytes(itemKey(episodeId, takeId, 'p-host', trackId, i), new Uint8Array([1, 2, 3]));
    }
    await storage.putJson(itemKey(episodeId, takeId, 'p-host', trackId, 'meta'), {
      episodeId,
      takeId,
      participantId: 'p-host',
      trackId,
      kind,
      mimeType: 'video/webm',
      startedAtMs: 1_000,
      endedAtMs: ended ? 9_000 : null,
      chunkCount: ended ? 2 : null,
      timesliceMs: 4_000,
      hasAudio: kind === 'mic',
      width: null,
      height: null,
    });
  }

  it('업로드가 덜 끝나면 기다리고, 모두 끝나면 합치기 작업을 넣고 대기 줄을 지운다', async () => {
    const { storage, episodeId, take } = await setup('a');
    await putTrack(episodeId, take.id, 'mic-01', 'mic');
    await putTrack(episodeId, take.id, 'cam-01', 'cam', false);

    const now = take.stoppedAtMs + 30_000;
    assert.equal((await processAutoAssemblePending(storage, now))[0]?.outcome, 'waiting');
    assert.equal(await getLatestAssembleJob(episodeId, take.id), null);
    assert.equal(await getAutoAssembleDeadline(episodeId, take.id), take.stoppedAtMs + AUTO_ASSEMBLE_WAIT_MS);

    await putTrack(episodeId, take.id, 'cam-01', 'cam');
    assert.equal((await processAutoAssemblePending(storage, now + 15_000))[0]?.outcome, 'enqueued');
    assert.equal((await getLatestAssembleJob(episodeId, take.id))?.state, 'queued');
    assert.equal(await getAutoAssembleDeadline(episodeId, take.id), null);
    assert.deepEqual(await processAutoAssemblePending(storage, now + 30_000), []);
  });

  it('10분이 지나면 덜 올라온 트랙이 있어도 있는 트랙만으로 합친다', async () => {
    const { storage, episodeId, take } = await setup('b');
    await putTrack(episodeId, take.id, 'mic-01', 'mic'); // 카메라 트랙 없음
    assert.equal((await processAutoAssemblePending(storage, take.stoppedAtMs + AUTO_ASSEMBLE_WAIT_MS - 1))[0]?.outcome, 'waiting');
    assert.equal((await processAutoAssemblePending(storage, take.stoppedAtMs + AUTO_ASSEMBLE_WAIT_MS))[0]?.outcome, 'enqueued');
  });

  it('올라온 트랙이 하나도 없으면 10분이 지나도 기다리다 24시간 뒤 포기한다', async () => {
    const { storage, episodeId, take } = await setup('c');
    assert.equal((await processAutoAssemblePending(storage, take.stoppedAtMs + AUTO_ASSEMBLE_WAIT_MS))[0]?.outcome, 'waiting');
    assert.equal((await processAutoAssemblePending(storage, take.stoppedAtMs + AUTO_ASSEMBLE_GIVE_UP_MS))[0]?.outcome, 'dropped');
    assert.equal(await getLatestAssembleJob(episodeId, take.id), null);
  });

  it('사람이 먼저 합치기를 눌렀으면 새 작업을 넣지 않고 대기 줄만 지운다', async () => {
    const { owner, storage, episodeId, take } = await setup('d');
    await putTrack(episodeId, take.id, 'mic-01', 'mic');
    await putTrack(episodeId, take.id, 'cam-01', 'cam');
    const { job } = await enqueueAssembleJob({ episodeId, takeId: take.id, ownerId: owner.id });
    assert.equal((await processAutoAssemblePending(storage, take.stoppedAtMs + 1_000))[0]?.outcome, 'dropped');
    assert.equal((await getLatestAssembleJob(episodeId, take.id))?.id, job.id);
  });

  it('같은 계정의 다른 합치기가 진행 중이면 줄을 남겨 두고 다음 주기에 다시 시도한다', async () => {
    const { owner, storage, episodeId, take } = await setup('e');
    await putTrack(episodeId, take.id, 'mic-01', 'mic');
    await putTrack(episodeId, take.id, 'cam-01', 'cam');
    await enqueueAssembleJob({ episodeId: 'other-ep', takeId: 't01', ownerId: owner.id });
    assert.equal((await processAutoAssemblePending(storage, take.stoppedAtMs + 1_000))[0]?.outcome, 'busy');
    assert.notEqual(await getAutoAssembleDeadline(episodeId, take.id), null);
  });
});
