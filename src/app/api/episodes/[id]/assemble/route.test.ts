import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/server/auth';
import { createEpisodeAccess, resetDbForTest, upsertGoogleUser } from '@/server/db';
import { createEpisode, findIncompleteTracks, registerParticipant, startTake, stopTake } from '@/server/episodes';
import { getStorage, resetStorageForTest } from '@/server/storage';
import { itemKey } from '@/shared/keys';
import type {
  ApiError,
  AssembleStatusResponse,
  ParticipantInfo,
  Take,
  TrackKind,
  TrackMeta,
  TrackStatus,
} from '@/shared/types';
import { POST } from './route';

function makeMeta(overrides: Partial<TrackMeta> & { trackId: string; kind: TrackKind }): TrackMeta {
  return {
    episodeId: 'ep-1',
    takeId: 't01',
    participantId: 'p1',
    mimeType: overrides.kind === 'mic' ? 'audio/webm;codecs=opus' : 'video/webm;codecs=vp9',
    startedAtMs: 1_000,
    endedAtMs: 10_000,
    chunkCount: 3,
    timesliceMs: 4_000,
    hasAudio: overrides.kind === 'mic',
    width: overrides.kind === 'mic' ? null : 1280,
    height: overrides.kind === 'mic' ? null : 720,
    ...overrides,
  };
}

function makeTrack(overrides: Partial<TrackStatus> & { trackId: string }): TrackStatus {
  return {
    takeId: 't01',
    participantId: 'p1',
    meta: null,
    uploadedChunks: 3,
    bytes: 3_000,
    ...overrides,
  };
}

describe('findIncompleteTracks 단위 테스트', () => {
  const take: Take = { id: 't01', startAtMs: 1_000, stoppedAtMs: 10_000 };
  const participants: ParticipantInfo[] = [
    { id: 'p1', displayName: '진행자', role: 'host', joinedAtMs: 500 },
    { id: 'p2', displayName: '게스트', role: 'guest', joinedAtMs: 800 },
  ];

  it('빈 트랙이고 참가자도 없으면 빈 배열을 반환한다', () => {
    assert.deepEqual(findIncompleteTracks(take, [], []), []);
  });

  it('meta가 없는 트랙은 meta-missing으로 분류하고 같은 kind에 중복 track-missing을 추가하지 않는다', () => {
    const tracks: TrackStatus[] = [
      makeTrack({ participantId: 'p1', trackId: 'mic-01', meta: null, uploadedChunks: 2 }),
      makeTrack({
        participantId: 'p1',
        trackId: 'cam-01',
        meta: makeMeta({ participantId: 'p1', trackId: 'cam-01', kind: 'cam' }),
      }),
    ];
    const result = findIncompleteTracks(take, [participants[0]], tracks);
    assert.deepEqual(result, [
      {
        participantId: 'p1',
        displayName: '진행자',
        trackId: 'mic-01',
        kind: 'mic',
        reason: 'meta-missing',
        uploadedChunks: 2,
        expectedChunks: null,
      },
    ]);
  });

  it('endedAtMs 또는 chunkCount가 null이면 not-ended로 분류한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack({
        participantId: 'p1',
        trackId: 'mic-01',
        uploadedChunks: 2,
        meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic', endedAtMs: null, chunkCount: null }),
      }),
      makeTrack({
        participantId: 'p1',
        trackId: 'cam-01',
        uploadedChunks: 2,
        meta: makeMeta({ participantId: 'p1', trackId: 'cam-01', kind: 'cam', endedAtMs: 9_000, chunkCount: null }),
      }),
    ];
    const result = findIncompleteTracks(take, [participants[0]], tracks);
    assert.equal(result.length, 2);
    assert.equal(result[0].reason, 'not-ended');
    assert.equal(result[0].expectedChunks, null);
    assert.equal(result[1].reason, 'not-ended');
    assert.equal(result[1].expectedChunks, null);
  });

  it('uploadedChunks가 meta.chunkCount보다 적으면 chunks-missing으로 분류한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack({
        participantId: 'p1',
        trackId: 'mic-01',
        uploadedChunks: 2,
        meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic', chunkCount: 5 }),
      }),
      makeTrack({
        participantId: 'p1',
        trackId: 'cam-01',
        uploadedChunks: 3,
        meta: makeMeta({ participantId: 'p1', trackId: 'cam-01', kind: 'cam', chunkCount: 3 }),
      }),
    ];
    const result = findIncompleteTracks(take, [participants[0]], tracks);
    assert.deepEqual(result, [
      {
        participantId: 'p1',
        displayName: '진행자',
        trackId: 'mic-01',
        kind: 'mic',
        reason: 'chunks-missing',
        uploadedChunks: 2,
        expectedChunks: 5,
      },
    ]);
  });

  it('take 종료 전에 입장한 참가자의 mic/cam 트랙이 없으면 track-missing을 추가하고, 종료 후 입장자는 제외한다', () => {
    const lateGuest: ParticipantInfo = { id: 'p3', displayName: '지각생', role: 'guest', joinedAtMs: 20_000 };
    const tracks: TrackStatus[] = [
      makeTrack({
        participantId: 'p1',
        trackId: 'mic-01',
        meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic' }),
      }),
      makeTrack({
        participantId: 'p1',
        trackId: 'cam-01',
        meta: makeMeta({ participantId: 'p1', trackId: 'cam-01', kind: 'cam' }),
      }),
    ];
    const result = findIncompleteTracks(take, [...participants, lateGuest], tracks);
    assert.deepEqual(result, [
      {
        participantId: 'p2',
        displayName: '게스트',
        trackId: 'mic-01',
        kind: 'mic',
        reason: 'track-missing',
        uploadedChunks: 0,
        expectedChunks: null,
      },
      {
        participantId: 'p2',
        displayName: '게스트',
        trackId: 'cam-01',
        kind: 'cam',
        reason: 'track-missing',
        uploadedChunks: 0,
        expectedChunks: null,
      },
    ]);
  });

  it('다중 구간(mic-01 + mic-02, cam-01)이 모두 완료되면 빈 배열을 반환한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack({
        participantId: 'p1',
        trackId: 'mic-01',
        uploadedChunks: 2,
        meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic', chunkCount: 2 }),
      }),
      makeTrack({
        participantId: 'p1',
        trackId: 'mic-02',
        uploadedChunks: 3,
        meta: makeMeta({
          participantId: 'p1',
          trackId: 'mic-02',
          kind: 'mic',
          startedAtMs: 5_000,
          endedAtMs: 10_000,
          chunkCount: 3,
        }),
      }),
      makeTrack({
        participantId: 'p1',
        trackId: 'cam-01',
        uploadedChunks: 4,
        meta: makeMeta({ participantId: 'p1', trackId: 'cam-01', kind: 'cam', chunkCount: 4 }),
      }),
    ];
    assert.deepEqual(findIncompleteTracks(take, [participants[0]], tracks), []);
  });
});

describe('POST /api/episodes/[id]/assemble 통합 테스트', () => {
  let tmpDir: string;

  before(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'podroom-assemble-test-'));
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

  async function setupOwnerAndEpisode(withParticipant = true) {
    const user = await upsertGoogleUser({
      googleSub: 'sub-host',
      email: 'host@example.com',
      name: '진행자',
      picture: null,
      forceApproved: true,
    });
    const sessionToken = await signSessionToken(user.id);
    const storage = getStorage();
    const episode = await createEpisode(storage, '테스트 회차');
    await createEpisodeAccess({ episodeId: episode.id, ownerId: user.id, maxParticipants: 4 });
    if (withParticipant) {
      await registerParticipant(storage, episode.id, { id: 'p-host', displayName: '진행자', role: 'host' });
    }
    const started = await startTake(storage, episode.id);
    assert.ok(started);
    const stopped = await stopTake(storage, episode.id);
    assert.ok(stopped);
    return { user, sessionToken, storage, episode: stopped.episode, take: stopped.take };
  }

  async function postAssemble(episodeId: string, sessionToken: string, payload: Record<string, unknown>) {
    const req = new Request(`http://localhost:3210/api/episodes/${episodeId}/assemble`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3210',
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`,
      },
      body: JSON.stringify(payload),
    });
    return POST(req, { params: Promise.resolve({ id: episodeId }) });
  }

  async function putCompleteTrack(
    episodeId: string,
    takeId: string,
    participantId: string,
    trackId: string,
    kind: TrackKind,
    chunkCount: number,
  ) {
    const storage = getStorage();
    for (let i = 0; i < chunkCount; i++) {
      await storage.putBytes(itemKey(episodeId, takeId, participantId, trackId, i), new Uint8Array([1, 2, 3, 4]));
    }
    await storage.putJson(
      itemKey(episodeId, takeId, participantId, trackId, 'meta'),
      makeMeta({ episodeId, takeId, participantId, trackId, kind, chunkCount }),
    );
  }

  it('업로드 미완료 상태에서 POST하면 409와 INCOMPLETE_UPLOADS 및 incompleteTracks를 반환한다', async () => {
    const { sessionToken, storage, episode, take } = await setupOwnerAndEpisode();
    // mic-01은 조각 1/3만 업로드, cam-01은 아예 없음
    await storage.putBytes(itemKey(episode.id, take.id, 'p-host', 'mic-01', 0), new Uint8Array([1, 2, 3]));
    await storage.putJson(
      itemKey(episode.id, take.id, 'p-host', 'mic-01', 'meta'),
      makeMeta({ episodeId: episode.id, takeId: take.id, participantId: 'p-host', trackId: 'mic-01', kind: 'mic', chunkCount: 3 }),
    );

    const res = await postAssemble(episode.id, sessionToken, { takeId: take.id });
    assert.equal(res.status, 409);
    const body = (await res.json()) as ApiError;
    assert.equal(body.code, 'INCOMPLETE_UPLOADS');
    assert.ok(Array.isArray(body.incompleteTracks));
    assert.ok(body.incompleteTracks.length >= 2);
    assert.ok(body.incompleteTracks.some((t) => t.trackId === 'mic-01' && t.reason === 'chunks-missing'));
    assert.ok(body.incompleteTracks.some((t) => t.trackId === 'cam-01' && t.reason === 'track-missing'));
  });

  it('참가자나 업로드 트랙이 아예 0개여도 force 없이 POST하면 409 INCOMPLETE_UPLOADS를 반환한다', async () => {
    const { sessionToken, episode, take } = await setupOwnerAndEpisode(false);
    const res = await postAssemble(episode.id, sessionToken, { takeId: take.id });
    assert.equal(res.status, 409);
    const body = (await res.json()) as ApiError;
    assert.equal(body.code, 'INCOMPLETE_UPLOADS');
    assert.deepEqual(body.incompleteTracks, []);
  });

  it('미완료 상태에서도 force: true면 200과 queued 상태의 job을 반환한다', async () => {
    const { sessionToken, episode, take } = await setupOwnerAndEpisode();

    const blocked = await postAssemble(episode.id, sessionToken, { takeId: take.id });
    assert.equal(blocked.status, 409);

    const forced = await postAssemble(episode.id, sessionToken, { takeId: take.id, force: true });
    assert.equal(forced.status, 200);
    const body = (await forced.json()) as AssembleStatusResponse;
    assert.ok(body.job);
    assert.equal(body.job.state, 'queued');
  });

  it('모든 트랙이 완료된 상태에서 force 없이 POST하면 200과 queued 상태의 job을 반환한다', async () => {
    const { sessionToken, episode, take } = await setupOwnerAndEpisode();
    await putCompleteTrack(episode.id, take.id, 'p-host', 'mic-01', 'mic', 2);
    await putCompleteTrack(episode.id, take.id, 'p-host', 'cam-01', 'cam', 2);

    const res = await postAssemble(episode.id, sessionToken, { takeId: take.id });
    assert.equal(res.status, 200);
    const body = (await res.json()) as AssembleStatusResponse;
    assert.ok(body.job);
    assert.equal(body.job.state, 'queued');
    assert.equal(body.job.takeId, take.id);
  });

  it('이미 진행 중인 다른 take가 있으면 JobConflictError를 429로 반환한다', async () => {
    const { sessionToken, storage, episode, take: take1 } = await setupOwnerAndEpisode();
    await putCompleteTrack(episode.id, take1.id, 'p-host', 'mic-01', 'mic', 1);
    await putCompleteTrack(episode.id, take1.id, 'p-host', 'cam-01', 'cam', 1);

    const started2 = await startTake(storage, episode.id);
    assert.ok(started2);
    const stopped2 = await stopTake(storage, episode.id);
    assert.ok(stopped2);
    const take2 = stopped2.take;
    await putCompleteTrack(episode.id, take2.id, 'p-host', 'mic-01', 'mic', 1);
    await putCompleteTrack(episode.id, take2.id, 'p-host', 'cam-01', 'cam', 1);

    const res1 = await postAssemble(episode.id, sessionToken, { takeId: take1.id });
    assert.equal(res1.status, 200);

    const res2 = await postAssemble(episode.id, sessionToken, { takeId: take2.id });
    assert.equal(res2.status, 429);
    const err = (await res2.json()) as ApiError;
    assert.ok(err.error.includes('진행 중인 합치기 작업'));
  });
});
