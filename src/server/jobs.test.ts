import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { resetDbForTest, upsertGoogleUser } from './db';
import {
  JobConflictError,
  MAX_JOB_ATTEMPTS,
  claimNextAssembleJob,
  completeAssembleJob,
  enqueueAssembleJob,
  expireExhaustedAssembleJobs,
  failAssembleJob,
  getAssembleJobById,
  getLatestAssembleJob,
  listRecentAssembleJobs,
} from './jobs';

async function createOwner(suffix = '1') {
  return upsertGoogleUser({
    googleSub: `sub-owner-${suffix}`,
    email: `owner-${suffix}@example.com`,
    name: `Owner ${suffix}`,
    picture: null,
    forceApproved: true,
  });
}

describe('assemble_jobs 큐 상태 머신 · 재시도 상한 · 만료 정리', () => {
  beforeEach(() => {
    process.env.DB = 'sqlite';
    process.env.LOCAL_DB_FILE = ':memory:';
    resetDbForTest();
  });

  it('lease 만료를 MAX_JOB_ATTEMPTS(3)회 반복하면 4번째 claim은 null을 반환하고 작업이 failed로 전환된다', async () => {
    const owner = await createOwner();
    const t0 = Date.now() - 60_000;
    const { job } = await enqueueAssembleJob({
      episodeId: 'ep-01',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: t0,
    });
    assert.equal(job.state, 'queued');
    assert.equal(job.attempt, 0);

    const leaseMs = 5_000;
    for (let attempt = 1; attempt <= MAX_JOB_ATTEMPTS; attempt++) {
      const claimAt = t0 + attempt * 10_000;
      const claimed = await claimNextAssembleJob(`worker-${attempt}`, leaseMs, claimAt);
      assert.ok(claimed, `${attempt}번째 claim이 성공해야 한다`);
      assert.equal(claimed.id, job.id);
      assert.equal(claimed.state, 'running');
      assert.equal(claimed.attempt, attempt);
      assert.equal(claimed.leaseOwner, `worker-${attempt}`);
      assert.equal(claimed.leaseExpiresAtMs, claimAt + leaseMs);
    }

    const afterExhaustedAt = t0 + (MAX_JOB_ATTEMPTS + 1) * 10_000;
    const fourth = await claimNextAssembleJob('worker-4', leaseMs, afterExhaustedAt);
    assert.equal(fourth, null);

    const failed = await getAssembleJobById(job.id, afterExhaustedAt);
    assert.ok(failed);
    assert.equal(failed.state, 'failed');
    assert.equal(failed.attempt, MAX_JOB_ATTEMPTS);
    assert.equal(failed.leaseExpiresAtMs, null);
    assert.equal(failed.progressText, '실패');
    assert.ok(failed.error?.includes('최대 재시도 초과'));
    assert.equal(failed.finishedAtMs, afterExhaustedAt);
  });

  it('상한 도달 + lease 만료 상태에서 같은 owner가 새 enqueueAssembleJob을 호출하면 429 없이 generation 2로 등록된다', async () => {
    const owner = await createOwner();
    const base = Date.now() - 60_000;
    const first = await enqueueAssembleJob({
      episodeId: 'ep-02',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: base,
    });
    assert.equal(first.job.generation, 1);

    for (let i = 1; i <= MAX_JOB_ATTEMPTS; i++) {
      const claimed = await claimNextAssembleJob(`w-${i}`, 1_000, base + i * 5_000);
      assert.ok(claimed);
    }

    // 마지막 lease가 현재 시각 기준으로 이미 만료된 상태 -> enqueueAssembleJob이 failed 정리 후 generation 2 등록
    const second = await enqueueAssembleJob({
      episodeId: 'ep-02',
      takeId: 't01',
      ownerId: owner.id,
    });
    assert.equal(second.created, true);
    assert.equal(second.job.generation, 2);
    assert.equal(second.job.state, 'queued');
    assert.notEqual(second.job.id, first.job.id);

    const firstAfter = await getAssembleJobById(first.job.id);
    assert.equal(firstAfter?.state, 'failed');
  });

  it('상한 도달 + lease 만료 상태에서 같은 owner가 다른 take에 새 작업을 등록해도 JobConflictError가 발생하지 않는다', async () => {
    const owner = await createOwner();
    const base = Date.now() - 60_000;
    await enqueueAssembleJob({
      episodeId: 'ep-02b',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: base,
    });

    for (let i = 1; i <= MAX_JOB_ATTEMPTS; i++) {
      assert.ok(await claimNextAssembleJob(`w-${i}`, 1_000, base + i * 5_000));
    }

    const otherTake = await enqueueAssembleJob({
      episodeId: 'ep-02b',
      takeId: 't02',
      ownerId: owner.id,
    });
    assert.equal(otherTake.created, true);
    assert.equal(otherTake.job.takeId, 't02');
    assert.equal(otherTake.job.generation, 1);
  });

  it('상한 도달 + lease 만료 상태에서 getLatestAssembleJob · getAssembleJobById · listRecentAssembleJobs 조회 시 즉시 failed를 반환한다', async () => {
    const owner = await createOwner();
    const base = Date.now() - 60_000;
    const { job: jobA } = await enqueueAssembleJob({
      episodeId: 'ep-03a',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: base,
    });
    for (let i = 1; i <= MAX_JOB_ATTEMPTS; i++) {
      assert.ok(await claimNextAssembleJob(`w-${i}`, 1_000, base + i * 5_000));
    }

    const latest = await getLatestAssembleJob('ep-03a', 't01');
    assert.ok(latest);
    assert.equal(latest.id, jobA.id);
    assert.equal(latest.state, 'failed');
    assert.equal(latest.leaseExpiresAtMs, null);

    // 별도 job으로 getAssembleJobById 단독 호출 경로 검증
    const { job: jobB } = await enqueueAssembleJob({
      episodeId: 'ep-03b',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: base,
    });
    for (let i = 1; i <= MAX_JOB_ATTEMPTS; i++) {
      assert.ok(await claimNextAssembleJob(`wb-${i}`, 1_000, base + i * 5_000));
    }
    const byId = await getAssembleJobById(jobB.id);
    assert.ok(byId);
    assert.equal(byId.state, 'failed');

    // 별도 job으로 listRecentAssembleJobs 단독 호출 경로 검증
    const { job: jobC } = await enqueueAssembleJob({
      episodeId: 'ep-03c',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: base,
    });
    for (let i = 1; i <= MAX_JOB_ATTEMPTS; i++) {
      assert.ok(await claimNextAssembleJob(`wc-${i}`, 1_000, base + i * 5_000));
    }
    const recent = await listRecentAssembleJobs(10);
    const foundC = recent.find((j) => j.id === jobC.id);
    assert.ok(foundC);
    assert.equal(foundC.state, 'failed');
  });

  it('expireExhaustedAssembleJobs는 attempt < MAX이거나 lease가 유효한 작업은 건드리지 않는다', async () => {
    const owner = await createOwner();
    const now = Date.now();
    const { job } = await enqueueAssembleJob({
      episodeId: 'ep-04',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: now,
    });

    // attempt 1, lease 만료 -> 아직 재시도 가능하므로 failed로 전환되면 안 됨
    assert.ok(await claimNextAssembleJob('w1', 1_000, now));
    assert.equal(await expireExhaustedAssembleJobs(now + 5_000), 0);

    // attempt 2, 3까지 진행하되 attempt 3의 lease가 아직 유효할 때
    assert.ok(await claimNextAssembleJob('w2', 1_000, now + 5_000));
    assert.ok(await claimNextAssembleJob('w3', 10_000, now + 10_000));
    assert.equal(await expireExhaustedAssembleJobs(now + 15_000), 0);
    assert.equal((await getAssembleJobById(job.id, now + 15_000))?.state, 'running');

    // attempt 3의 lease 만료 후에는 1건 정리
    assert.equal(await expireExhaustedAssembleJobs(now + 25_000), 1);
    assert.equal((await getAssembleJobById(job.id, now + 25_000))?.state, 'failed');
  });

  it('같은 idempotencyKey 재요청은 created: false로 같은 job을 반환하고, 활성 job 중 다른 take 등록 시 JobConflictError가 발생한다', async () => {
    const owner = await createOwner();
    const first = await enqueueAssembleJob({
      episodeId: 'ep-05',
      takeId: 't01',
      ownerId: owner.id,
      idempotencyKey: 'idem-1',
    });
    assert.equal(first.created, true);

    const dup = await enqueueAssembleJob({
      episodeId: 'ep-05',
      takeId: 't01',
      ownerId: owner.id,
      idempotencyKey: 'idem-1',
    });
    assert.equal(dup.created, false);
    assert.equal(dup.job.id, first.job.id);

    await assert.rejects(
      () =>
        enqueueAssembleJob({
          episodeId: 'ep-05',
          takeId: 't02',
          ownerId: owner.id,
        }),
      (err: unknown) => err instanceof JobConflictError,
    );
  });

  it('lease 유효 중에는 타 워커가 claim할 수 없고, 만료 후 재선점되면 stale 워커의 completeAssembleJob은 false를 반환한다', async () => {
    const owner = await createOwner();
    const now = Date.now();
    await enqueueAssembleJob({
      episodeId: 'ep-06',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: now,
    });

    const first = await claimNextAssembleJob('worker-A', 10_000, now);
    assert.ok(first);
    assert.equal(first.leaseOwner, 'worker-A');

    // lease 유효 중 타 워커 claim 불가
    const blocked = await claimNextAssembleJob('worker-B', 10_000, now + 5_000);
    assert.equal(blocked, null);

    // lease 만료 후 worker-B가 재선점
    const reclaimed = await claimNextAssembleJob('worker-B', 10_000, now + 15_000);
    assert.ok(reclaimed);
    assert.equal(reclaimed.id, first.id);
    assert.equal(reclaimed.attempt, 2);
    assert.equal(reclaimed.leaseOwner, 'worker-B');

    // stale 워커 완료 시도 실패
    const staleOk = await completeAssembleJob(first.id, 'worker-A', 'results/stale/', []);
    assert.equal(staleOk, false);

    // 현재 lease 보유 워커 완료 성공
    const freshOk = await completeAssembleJob(first.id, 'worker-B', 'results/ep-06/t01/', []);
    assert.equal(freshOk, true);
    assert.equal((await getAssembleJobById(first.id))?.state, 'succeeded');
  });

  it('failAssembleJob은 attempt < MAX면 queued로 복귀하고 attempt === MAX면 failed로 전환한다', async () => {
    const owner = await createOwner();
    const now = Date.now();
    const { job } = await enqueueAssembleJob({
      episodeId: 'ep-07',
      takeId: 't01',
      ownerId: owner.id,
      nowMs: now,
    });

    // attempt 1 실패 -> queued 복귀
    const c1 = await claimNextAssembleJob('w1', 60_000, now);
    assert.ok(c1);
    assert.equal(c1.attempt, 1);
    assert.equal(await failAssembleJob(job.id, 'w1', '일시 오류 1'), true);
    const after1 = await getAssembleJobById(job.id);
    assert.equal(after1?.state, 'queued');
    assert.equal(after1?.leaseOwner, null);
    assert.equal(after1?.leaseExpiresAtMs, null);
    assert.equal(after1?.error, '일시 오류 1');

    // attempt 2 실패 -> queued 복귀
    const c2 = await claimNextAssembleJob('w2', 60_000, now + 1_000);
    assert.ok(c2);
    assert.equal(c2.attempt, 2);
    assert.equal(await failAssembleJob(job.id, 'w2', '일시 오류 2'), true);
    const after2 = await getAssembleJobById(job.id);
    assert.equal(after2?.state, 'queued');

    // attempt 3 (MAX_JOB_ATTEMPTS) 실패 -> failed 최종 전환
    const c3 = await claimNextAssembleJob('w3', 60_000, now + 2_000);
    assert.ok(c3);
    assert.equal(c3.attempt, MAX_JOB_ATTEMPTS);
    assert.equal(await failAssembleJob(job.id, 'w3', '최종 실패'), true);
    const after3 = await getAssembleJobById(job.id);
    assert.equal(after3?.state, 'failed');
    assert.equal(after3?.error, '최종 실패');
    assert.ok(after3?.finishedAtMs !== null);
  });
});
