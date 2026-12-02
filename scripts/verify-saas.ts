// SaaS 보안 Negative 테스트 + 워커 동시성/lease 회수/멱등성 테스트.
// 사용: pnpm exec tsx scripts/verify-saas.ts --url http://localhost:3210
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { buildBetaApplicationPayload } from '@/server/discord';
import { loadEnv } from '@/server/env';
import {
  claimNextAssembleJob,
  completeAssembleJob,
  enqueueAssembleJob,
  getAssembleJobById,
  heartbeatAssembleJob,
} from '@/server/jobs';
import type { BetaApplication, DevLoginResponse, EpisodeWithLinks, JoinResponse, User } from '@/shared/types';

function extractCookies(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(';')[0]).join('; ');
}

async function runUnitChecks(): Promise<void> {
  // 1) 프로덕션 STORAGE fail-open 차단 & VERCEL dev-login fail-closed
  const savedEnv = { ...process.env };
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    process.env.LINK_SECRET = 'x';
    process.env.SESSION_SECRET = 'x'.repeat(32);
    process.env.LIVEKIT_URL = 'wss://x';
    process.env.LIVEKIT_API_KEY = 'x';
    process.env.LIVEKIT_API_SECRET = 'x';
    process.env.STORAGE = 'local';
    assert.throws(() => loadEnv(), /STORAGE=r2/, '프로덕션에서 STORAGE=local은 차단되어야 한다');

    process.env.STORAGE = 'r2';
    process.env.R2_ACCOUNT_ID = 'acc';
    process.env.R2_ACCESS_KEY_ID = 'key';
    process.env.R2_SECRET_ACCESS_KEY = 'sec';
    process.env.R2_BUCKET = 'b';
    process.env.DB = 'd1-gateway';
    process.env.D1_GATEWAY_URL = 'https://gw.example';
    process.env.D1_GATEWAY_TOKEN = 'tok';
    delete process.env.VERCEL;
    assert.equal(loadEnv().devLogin.enabled, false, '프로덕션에서는 VERCEL 여부와 무관하게 devLogin이 비활성이어야 한다');
    process.env.VERCEL = '1';
    assert.equal(loadEnv().devLogin.enabled, false, 'VERCEL=1에서는 devLogin이 무조건 비활성이어야 한다');
  } finally {
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
  }
  console.log('✓ [unit] 프로덕션 fail-open 차단 및 VERCEL=1 dev-login fail-closed');

  // 2) Discord @everyone 멘션 주입 차단
  const fakeUser: User = {
    id: 'u_test',
    googleSub: 'sub_test',
    email: 'a@b.com',
    name: '@everyone 공격자',
    picture: null,
    status: 'pending',
    isAdmin: false,
    createdAtMs: Date.now(),
    approvedAtMs: null,
  };
  const fakeApp: BetaApplication = {
    userId: 'u_test',
    channelName: '@here 테스트',
    peopleCount: 3,
    frequency: '주 1회',
    note: '<@&12345> @everyone',
    createdAtMs: Date.now(),
  };
  const payload = buildBetaApplicationPayload(fakeUser, fakeApp);
  assert.deepEqual(payload.allowed_mentions, { parse: [] });
  assert.ok(!payload.content.includes('@everyone'), '@ 문자는 zero-width space로 무해화되어야 한다');
  console.log('✓ [unit] Discord allowed_mentions 비움 및 @everyone 무해화');
}

async function runHttpAndWorkerChecks(baseUrl: string): Promise<void> {
  const stamp = Date.now().toString(36);

  // 운영자 로그인
  const adminRes = await fetch(`${baseUrl}/api/auth/dev-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `admin-${stamp}@sec.local`, name: '어드민', asAdmin: true }),
  });
  assert.equal(adminRes.status, 200);
  const adminCookie = extractCookies(adminRes);

  // 진행자 로그인(승인 상태로 시작)
  const hostRes = await fetch(`${baseUrl}/api/auth/dev-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `host-${stamp}@sec.local`, name: '진행자', approved: true }),
  });
  assert.equal(hostRes.status, 200);
  const { user: hostUser } = (await hostRes.json()) as DevLoginResponse;
  const hostCookie = extractCookies(hostRes);

  // 타인 로그인(승인 상태)
  const otherRes = await fetch(`${baseUrl}/api/auth/dev-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `other-${stamp}@sec.local`, name: '타인', approved: true }),
  });
  assert.equal(otherRes.status, 200);
  const otherCookie = extractCookies(otherRes);

  // 3) CSRF 교차 출처 Origin 차단
  const csrfRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      cookie: hostCookie,
      origin: 'https://evil.example',
      'content-type': 'application/json',
    },
    body: '{}',
  });
  assert.equal(csrfRes.status, 403, '교차 출처 Origin mutation은 403이어야 한다');
  console.log('✓ [http] 교차 출처 Origin CSRF 차단 (403)');

  // 4) OAuth 콜백 state/쿠키 불일치 거부 + onair_oauth 쿠키 삭제
  const oauthFail = await fetch(`${baseUrl}/api/auth/google/callback?code=fake&state=wrong`);
  assert.equal(oauthFail.status, 400);
  const oauthSetCookies = oauthFail.headers.getSetCookie?.().join('; ') ?? '';
  assert.ok(oauthSetCookies.includes('onair_oauth=') && oauthSetCookies.includes('Max-Age=0'), 'onair_oauth 쿠키가 즉시 만료되어야 한다');
  console.log('✓ [http] OAuth 콜백 state 불일치 거부(400) + onair_oauth 즉시 만료');

  // 회차 생성 + 녹화 시작
  const epRes = await fetch(`${baseUrl}/api/episodes`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ name: `sec-test-${stamp}` }),
  });
  assert.equal(epRes.status, 200);
  const ep = (await epRes.json()) as EpisodeWithLinks;
  const guestToken = new URL(`${baseUrl}${ep.guestPath}`).searchParams.get('t')!;

  const takeStartRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/take`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'start' }),
  });
  assert.equal(takeStartRes.status, 200);
  const { take } = (await takeStartRes.json()) as { take: { id: string } };

  // 게스트 A, B 입장
  const joinA = (await (
    await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: guestToken, displayName: '게스트A' }),
    })
  ).json()) as JoinResponse;
  const joinB = (await (
    await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: guestToken, displayName: '게스트B' }),
    })
  ).json()) as JoinResponse;

  // 5) P0-2: 게스트 A 토큰으로 게스트 B의 participantId에 업로드 URL 요청 → 403
  const hijackRes = await fetch(`${baseUrl}/api/upload-url`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      participantToken: joinA.participantToken,
      participantId: joinB.participantId,
      takeId: take.id,
      trackId: 'mic-01',
      items: [0],
    }),
  });
  assert.equal(hijackRes.status, 403, '타인 participantId 업로드 시도는 403이어야 한다');

  // 6) P0-2: participantToken 없이 guest 초대 토큰만으로 업로드 URL 요청 → 403
  const noPartTokRes = await fetch(`${baseUrl}/api/upload-url`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      token: guestToken,
      participantId: joinA.participantId,
      takeId: take.id,
      trackId: 'mic-01',
      items: [0],
    }),
  });
  assert.equal(noPartTokRes.status, 403, 'participantToken 없는 업로드는 403이어야 한다');
  console.log('✓ [http] P0-2 타인 트랙 덮어쓰기 및 participantToken 누락 차단 (403)');

  // 6-b) M2 S4: 잘못된 trackId(400), 크기 상한 초과(413/400), 미래 조각 번호(409) 차단
  const badTrackRes = await fetch(`${baseUrl}/api/upload-url`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      participantToken: joinA.participantToken,
      takeId: take.id,
      trackId: 'evil-track',
      items: [0],
    }),
  });
  assert.equal(badTrackRes.status, 400, '잘못된 trackId 형식은 400이어야 한다');

  const oversizeRes = await fetch(`${baseUrl}/api/upload-url`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      participantToken: joinA.participantToken,
      takeId: take.id,
      trackId: 'mic-01',
      items: [0],
      sizes: { '0': 64 * 1024 * 1024 },
    }),
  });
  assert.ok(oversizeRes.status === 413 || oversizeRes.status === 400, '크기 상한 초과는 413/400이어야 한다');

  const futureSeqRes = await fetch(`${baseUrl}/api/upload-url`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      participantToken: joinA.participantToken,
      takeId: take.id,
      trackId: 'mic-01',
      items: [99999],
    }),
  });
  assert.equal(futureSeqRes.status, 409, '경과 시간 대비 과도한 조각 번호는 409여야 한다');
  console.log('✓ [http] M2 S4 trackId(400) · 크기 상한(413/400) · 조각 번호 상한(409) 차단');

  // 6-c) M2 S6: 게스트 초대 링크 재발급 권한(401/403) 및 구 링크 즉시 무효화(403)
  const guestRotateRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/invite/rotate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.ok(guestRotateRes.status === 401 || guestRotateRes.status === 403, '비로그인/게스트 링크 재발급은 거부되어야 한다');

  const rotateRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/invite/rotate`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(rotateRes.status, 200, '진행자 초대 링크 재발급은 200이어야 한다');
  const rotated = (await rotateRes.json()) as { guestPath: string; inviteVersion: number };
  assert.equal(rotated.inviteVersion, 2);

  const oldGuestJoinRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: guestToken, displayName: '옛링크게스트' }),
  });
  assert.equal(oldGuestJoinRes.status, 403, '재발급 후 옛 게스트 링크는 403이어야 한다');

  const newGuestToken = new URL(`${baseUrl}${rotated.guestPath}`).searchParams.get('t')!;
  const newGuestJoinRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: newGuestToken, displayName: '새링크게스트' }),
  });
  assert.equal(newGuestJoinRes.status, 200, '재발급된 새 게스트 링크는 200이어야 한다');
  console.log('✓ [http] M2 S6 게스트 초대 링크 재발급 및 구 링크 즉시 무효화 (403)');

  // 7) P0-3: 게스트가 take 정지 시도 → 401/403
  const guestTakeRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/take`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: guestToken, action: 'stop' }),
  });
  assert.ok(guestTakeRes.status === 401 || guestTakeRes.status === 403, '게스트 take 제어는 거부되어야 한다');

  // 8) P0-3: 타인(승인된 다른 유저)이 assemble 요청 → 403
  const otherAssembleRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/assemble`, {
    method: 'POST',
    headers: { cookie: otherCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ takeId: take.id }),
  });
  assert.equal(otherAssembleRes.status, 403, '타인의 합치기 요청은 403이어야 한다');

  // 9) readiness: 녹화 정지 전 assemble 요청 → 409
  const earlyAssembleRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/assemble`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ takeId: take.id }),
  });
  assert.equal(earlyAssembleRes.status, 409, '녹화 진행 중 합치기 요청은 409여야 한다');
  console.log('✓ [http] P0-3 권한 차단(401/403) 및 녹화 중 합치기 차단(409)');

  // 녹화 정지
  const takeStopRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/take`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'stop' }),
  });
  assert.equal(takeStopRes.status, 200);

  // 9-b) M1 A1: 녹화 정지 후에도 업로드된 트랙이 없거나 미완료면 force 없이 assemble 차단 (409 INCOMPLETE_UPLOADS)
  const incompleteAssembleRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/assemble`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ takeId: take.id }),
  });
  assert.equal(incompleteAssembleRes.status, 409, '업로드 미완료 상태에서 force 없는 합치기는 409여야 한다');
  const incompleteBody = (await incompleteAssembleRes.json()) as { code?: string };
  assert.equal(incompleteBody.code, 'INCOMPLETE_UPLOADS', '미완료 차단 응답은 INCOMPLETE_UPLOADS 코드를 포함해야 한다');
  console.log('✓ [http] M1 A1 업로드 미완료 상태 합치기 차단 (409 INCOMPLETE_UPLOADS)');

  // 10) P0-5: idempotency + 동시 claim 1개만 성공 + running 상태 partial 비노출 + lease 만료 재회수
  const idemKey = `idem-${stamp}`;
  const q1 = await enqueueAssembleJob({
    episodeId: ep.episode.id,
    takeId: take.id,
    ownerId: hostUser.id,
    idempotencyKey: idemKey,
  });
  const q2 = await enqueueAssembleJob({
    episodeId: ep.episode.id,
    takeId: take.id,
    ownerId: hostUser.id,
    idempotencyKey: idemKey,
  });
  assert.equal(q1.job.id, q2.job.id, '동일 멱등키 재요청은 같은 job을 반환해야 한다');
  assert.equal(q2.created, false);

  const now = Date.now();
  const [c1, c2] = await Promise.all([
    claimNextAssembleJob('worker-A', 10_000, now),
    claimNextAssembleJob('worker-B', 10_000, now),
  ]);
  const claimed = [c1, c2].filter((x): x is NonNullable<typeof x> => x !== null);
  assert.equal(claimed.length, 1, '동시 claim은 정확히 한 워커만 성공해야 한다');
  assert.equal(claimed[0].id, q1.job.id);
  assert.equal(claimed[0].attempt, 1);

  // running 상태에서는 files가 빈 배열이어야 함(partial 비노출)
  const runningStatusRes = await fetch(
    `${baseUrl}/api/episodes/${ep.episode.id}/assemble?takeId=${encodeURIComponent(take.id)}`,
    { headers: { cookie: hostCookie } },
  );
  assert.equal(runningStatusRes.status, 200);
  const runningStatus = (await runningStatusRes.json()) as { files: unknown[] };
  assert.equal(runningStatus.files.length, 0, 'running 중에는 partial 결과 파일이 노출되면 안 된다');

  // heartbeat로 lease 연장 확인
  const hbOk = await heartbeatAssembleJob(claimed[0].id, claimed[0].leaseOwner!, 10_000, '인코딩 중', now + 5_000);
  assert.equal(hbOk, true);

  // lease 만료 전에는 다른 워커가 못 뺏음
  const stolenTooEarly = await claimNextAssembleJob('worker-C', 10_000, now + 12_000);
  assert.equal(stolenTooEarly, null, 'lease 유효 중에는 다른 워커가 선점할 수 없다');

  // lease 만료 후에는 worker-C가 안전하게 재회수
  const reclaimed = await claimNextAssembleJob('worker-C', 10_000, now + 20_000);
  assert.ok(reclaimed && reclaimed.id === q1.job.id && reclaimed.leaseOwner === 'worker-C' && reclaimed.attempt === 2);

  // 옛 워커가 뒤늦게 완료 호출해도 거부됨
  const staleComplete = await completeAssembleJob(claimed[0].id, claimed[0].leaseOwner!, 'results/stale/', []);
  assert.equal(staleComplete, false, 'lease를 잃은 옛 워커의 완료 전환은 거부되어야 한다');
  // 새 워커가 정상 완료
  const freshComplete = await completeAssembleJob(reclaimed.id, 'worker-C', `results/${ep.episode.id}/${take.id}/${reclaimed.id}/`, []);
  assert.equal(freshComplete, true);
  assert.equal((await getAssembleJobById(reclaimed.id))?.state, 'succeeded');
  console.log('✓ [worker] P0-5 멱등 등록 · 동시 claim 1개 · partial 비노출 · lease 만료 재회수 · stale 완료 차단');

  // 11) P1: 운영자가 승인 취소(reject)하면 기존 진행자 세션으로 즉시 회차 생성 불가
  const rejectRes = await fetch(`${baseUrl}/api/admin/applications/${encodeURIComponent(hostUser.id)}`, {
    method: 'POST',
    headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'reject' }),
  });
  assert.equal(rejectRes.status, 200);

  const revokedCreateRes = await fetch(`${baseUrl}/api/episodes`, {
    method: 'POST',
    headers: { cookie: hostCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'should-fail' }),
  });
  assert.equal(revokedCreateRes.status, 403, '승인 취소된 유저의 기존 세션은 즉시 거부되어야 한다');
  console.log('✓ [http] P1 승인 취소된 유저 기존 세션 즉시 거부 (403)');
}

async function main() {
  const { values } = parseArgs({
    options: { url: { type: 'string', default: 'http://localhost:3210' } },
  });
  await runUnitChecks();
  await runHttpAndWorkerChecks(values.url);
  console.log('\n모든 보안 Negative 및 워커 장애/동시성 테스트 통과!');
}

main().catch((error) => {
  console.error('검증 실패:', error);
  process.exitCode = 1;
});
