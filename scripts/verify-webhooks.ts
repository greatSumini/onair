// 완료 웹훅 SSRF 방어 · HMAC 서명 · 재시도 · 페이로드/직접 다운로드 · API 권한 검증 스크립트.
// 사용: STORAGE=local DB=sqlite LOCAL_STORAGE_DIR=... LOCAL_DB_FILE=... tsx scripts/verify-webhooks.ts [--url http://127.0.0.1:3299]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  deleteUserWebhook,
  getUserWebhook,
  listJobWebhookDeliveries,
  listUserWebhookDeliveries,
  toPublicWebhookConfig,
  upsertGoogleUser,
  upsertUserWebhook,
} from '@/server/db';
import { createEpisode, registerParticipant, startTake, stopTake } from '@/server/episodes';
import {
  claimNextAssembleJob,
  completeAssembleJob,
  enqueueAssembleJob,
  failAssembleJob,
  getAssembleJobById,
  MAX_JOB_ATTEMPTS,
} from '@/server/jobs';
import { getStorage } from '@/server/storage';
import {
  deliverWebhook,
  dispatchAssembleFailedWebhook,
  dispatchAssembleSucceededWebhook,
  isBlockedIpAddress,
  sendTestWebhook,
  signWebhookPayload,
  validateAuthHeader,
  validateWebhookUrl,
  verifyWebhookSignature,
  WEBHOOK_DOWNLOAD_TTL_SEC,
} from '@/server/webhook';
import { episodeKey, itemKey, resultFileKey, resultsPrefix } from '@/shared/keys';
import { runWorkerOnce } from '../worker/index';
import type {
  AssembleStatusResponse,
  AssembleSucceededWebhookPayload,
  DevLoginResponse,
  EpisodeWithLinks,
  Manifest,
  ResendAssembleWebhookResponse,
  TestWebhookResponse,
  TrackMeta,
  UpdateWebhookSettingsResponse,
  WebhookSettingsResponse,
} from '@/shared/types';

interface ReceivedRequest {
  path: string;
  headers: http.IncomingHttpHeaders;
  rawBody: string;
  json: Record<string, unknown>;
}

async function startMockReceiver(): Promise<{
  baseUrl: string;
  received: ReceivedRequest[];
  resetFlaky: () => void;
  close: () => Promise<void>;
}> {
  const received: ReceivedRequest[] = [];
  let flakyCount = 0;

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
      const path = req.url ?? '/';
      received.push({ path, headers: req.headers, rawBody, json: parsed });

      if (path === '/ok') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ received: true }));
        return;
      }
      if (path === '/large-ok') {
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.end('OK-' + 'x'.repeat(2048));
        return;
      }
      if (path === '/flaky') {
        flakyCount += 1;
        if (flakyCount < 3) {
          res.writeHead(503, { 'content-type': 'text/plain' });
          res.end(`temporary outage #${flakyCount}`);
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ recoveredAt: flakyCount }));
        return;
      }
      if (path === '/redirect') {
        res.writeHead(302, { location: '/ok' });
        res.end('redirecting');
        return;
      }
      if (path === '/fail-400') {
        res.writeHead(400, { 'content-type': 'text/plain' });
        res.end('bad payload');
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    received,
    resetFlaky: () => {
      flakyCount = 0;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function runUnitAndServiceChecks(): Promise<void> {
  // 1) IP / SSRF 차단 검증 (프로덕션 기준)
  for (const blocked of [
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '::ffff:10.0.0.5',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'ff02::1',
  ]) {
    assert.equal(isBlockedIpAddress(blocked, false), true, `IP ${blocked} 는 프로덕션에서 차단되어야 한다`);
  }
  assert.equal(isBlockedIpAddress('93.184.216.34', false), false);
  assert.equal(isBlockedIpAddress('127.0.0.1', true), false, '개발 모드 loopback은 허용되어야 한다');
  assert.equal(isBlockedIpAddress('169.254.169.254', true), true, '개발 모드에서도 클라우드 메타데이터 IP는 차단되어야 한다');

  for (const badUrl of [
    'http://93.184.216.34/hook',
    'http://127.0.0.1:8080/hook',
    'https://127.0.0.1/hook',
    'https://10.0.0.1/hook',
    'https://192.168.0.1/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://[::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://mybox.local/hook',
    'https://user:pass@93.184.216.34/hook',
    'ftp://93.184.216.34/hook',
  ]) {
    await assert.rejects(
      () => validateWebhookUrl(badUrl, { allowDevLoopback: false }),
      `프로덕션 검증은 ${badUrl} 을 거부해야 한다`,
    );
  }
  const okProd = await validateWebhookUrl('https://93.184.216.34/webhooks/podroom', { allowDevLoopback: false });
  assert.equal(okProd.pinnedAddress, '93.184.216.34');
  assert.equal(okProd.pinnedFamily, 4);

  assert.throws(() => validateAuthHeader('Bearer abc\r\nX-Injected: 1'), '개행 헤더 주입은 거부되어야 한다');
  assert.equal(validateAuthHeader('Bearer valid-token-1234'), 'Bearer valid-token-1234');
  console.log('✓ [unit] SSRF IP/URL 차단(IPv4·IPv6·IPv4-mapped·메타데이터·자격증명) 및 헤더 주입 차단');

  // 2) HMAC 서명 및 검증
  const sig = signWebhookPayload('whsec_test', 1700000000, '{"hello":"world"}');
  assert.equal(verifyWebhookSignature('whsec_test', 1700000000, '{"hello":"world"}', sig), true);
  assert.equal(verifyWebhookSignature('whsec_test', 1700000000, '{"hello":"tampered"}', sig), false);
  assert.equal(verifyWebhookSignature('whsec_wrong', 1700000000, '{"hello":"world"}', sig), false);
  assert.equal(verifyWebhookSignature('whsec_test', 1700000001, '{"hello":"world"}', sig), false);
  console.log('✓ [unit] HMAC-SHA256 서명 생성·검증 및 변조 거부');

  // 3) 실제 로컬 수신 서버로 전송·재시도·대용량 응답·리다이렉트 차단·4xx 비재시도·페이로드/파일 검증
  const receiver = await startMockReceiver();
  try {
    const stamp = Date.now().toString(36);
    const user = await upsertGoogleUser({
      googleSub: `wh-sub-${stamp}`,
      email: `wh-${stamp}@test.local`,
      name: '웹훅테스터',
      picture: null,
      forceApproved: true,
    });

    const saved = await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/ok`,
      enabled: true,
      events: ['assemble.succeeded'],
      authHeader: 'Bearer super-secret-agent-token-9999',
    });
    assert.ok(saved.signingSecret.startsWith('whsec_'));
    const pub = toPublicWebhookConfig(saved);
    assert.equal(pub.hasAuthHeader, true);
    assert.equal(pub.authHeaderHint, 'Bearer ••••9999');
    assert.ok(!JSON.stringify(pub).includes('super-secret-agent-token'));

    // 테스트 발송
    const testDelivery = await sendTestWebhook(user.id);
    assert.equal(testDelivery.state, 'succeeded');
    assert.equal(testDelivery.httpStatus, 200);
    assert.equal(testDelivery.event, 'webhook.test');
    const lastTestReq = receiver.received.at(-1)!;
    assert.equal(lastTestReq.headers['x-podroom-event'], 'webhook.test');
    assert.equal(lastTestReq.headers['x-podroom-delivery'], testDelivery.id);
    assert.equal(lastTestReq.headers.authorization, 'Bearer super-secret-agent-token-9999');
    assert.equal(
      verifyWebhookSignature(
        saved.signingSecret,
        Number(lastTestReq.headers['x-podroom-timestamp']),
        lastTestReq.rawBody,
        String(lastTestReq.headers['x-podroom-signature']),
      ),
      true,
    );
    assert.equal(lastTestReq.json.test, true);
    console.log('✓ [service] 테스트 웹훅 서명 · Authorization 헤더 · 마스킹 검증');

    // 완료 작업 + 스토리지 파일 업로드 후 assemble.succeeded 웹훅 발송
    const storage = getStorage();
    const episode = await createEpisode(storage, 'EP99 · 웹훅 검증');
    const started = await startTake(storage, episode.id);
    assert.ok(started);
    const stopped = await stopTake(storage, episode.id);
    assert.ok(stopped);

    const { job: queuedJob } = await enqueueAssembleJob({
      episodeId: episode.id,
      takeId: stopped.take.id,
      ownerId: user.id,
    });
    const claimed = await claimNextAssembleJob('test-worker', 30_000);
    assert.ok(claimed && claimed.id === queuedJob.id);

    const wavBytes = Buffer.from('RIFF-dummy-wav-content-for-agent');
    const wavKey = resultFileKey(episode.id, stopped.take.id, claimed.id, '진행자/mic.wav');
    await storage.putBytes(wavKey, wavBytes, 'audio/wav');
    const wavSha = createHash('sha256').update(wavBytes).digest('hex');

    const manifest: Manifest = {
      version: 1,
      episode: { id: episode.id, name: episode.name },
      take: stopped.take,
      durationMs: 12_000,
      maxSkewMs: 5,
      participants: [
        {
          id: 'p_host',
          displayName: '진행자',
          role: 'host',
          folder: '진행자',
          files: [
            {
              path: '진행자/mic.wav',
              kind: 'mic',
              startOffsetMs: 0,
              durationMs: 12_000,
              recordedSkewMs: 5,
              warnings: [],
              sourceTrackIds: ['mic-01'],
            },
          ],
        },
      ],
      generatedAtMs: Date.now(),
    };
    const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2));
    const manifestKey = resultFileKey(episode.id, stopped.take.id, claimed.id, 'manifest.json');
    await storage.putBytes(manifestKey, manifestBytes, 'application/json');
    const manifestSha = createHash('sha256').update(manifestBytes).digest('hex');

    const completedOk = await completeAssembleJob(
      claimed.id,
      'test-worker',
      resultsPrefix(episode.id, stopped.take.id, claimed.id),
      [
        { path: '진행자/mic.wav', key: wavKey, size: wavBytes.byteLength, sha256: wavSha },
        { path: 'manifest.json', key: manifestKey, size: manifestBytes.byteLength, sha256: manifestSha },
      ],
    );
    assert.equal(completedOk, true);
    const completedJob = (await getAssembleJobById(claimed.id))!;

    const succDelivery = await dispatchAssembleSucceededWebhook({ storage, job: completedJob });
    assert.ok(succDelivery && succDelivery.state === 'succeeded' && succDelivery.httpStatus === 200);
    const succReq = receiver.received.at(-1)!;
    const succPayload = succReq.json as unknown as AssembleSucceededWebhookPayload;
    assert.equal(succPayload.event, 'assemble.succeeded');
    assert.equal(succPayload.episode.id, episode.id);
    assert.equal(succPayload.episode.name, 'EP99 · 웹훅 검증');
    assert.equal(succPayload.result.manifest?.participants[0]?.displayName, '진행자');
    assert.equal(succPayload.result.files.length, 2);
    assert.ok(
      succPayload.result.downloadExpiresAtMs - succPayload.sentAtMs >= (WEBHOOK_DOWNLOAD_TTL_SEC - 10) * 1000,
      '다운로드 만료 시각은 24시간 뒤여야 한다',
    );
    assert.ok(succPayload.result.files.every((f) => f.downloadUrl.startsWith('http://') || f.downloadUrl.startsWith('https://')));

    const jobDeliveries = await listJobWebhookDeliveries(completedJob.id);
    assert.equal(jobDeliveries.length, 1);
    assert.equal(jobDeliveries[0].id, succDelivery.id);
    console.log('✓ [service] assemble.succeeded 페이로드(manifest 인라인 + 24시간 절대 URL + 기록)');

    // 대용량 응답(>512B) 안전 절단 및 200 성공 판정
    const largeCfg = await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/large-ok`,
      enabled: true,
      events: ['assemble.succeeded'],
    });
    const largeDel = await deliverWebhook({
      config: largeCfg,
      payload: { ...succPayload, deliveryId: `whd_large_${stamp}` },
      episodeId: episode.id,
      takeId: stopped.take.id,
      jobId: completedJob.id,
      maxAttempts: 1,
    });
    assert.equal(largeDel.state, 'succeeded');
    assert.equal(largeDel.httpStatus, 200);
    assert.ok(largeDel.responseSnippet && largeDel.responseSnippet.length <= 300);

    // 503 일시 장애 → 3회 재시도 후 복구 + 동일 X-PodRoom-Delivery 멱등 ID
    receiver.resetFlaky();
    const flakyCfg = await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/flaky`,
      enabled: true,
      events: ['assemble.succeeded'],
    });
    const beforeFlakyCount = receiver.received.length;
    const flakyDel = await deliverWebhook({
      config: flakyCfg,
      payload: { ...succPayload, deliveryId: `whd_flaky_${stamp}` },
      episodeId: episode.id,
      takeId: stopped.take.id,
      jobId: completedJob.id,
      maxAttempts: 3,
      retryDelaysMs: [0, 50, 50],
    });
    assert.equal(flakyDel.state, 'succeeded');
    assert.equal(flakyDel.attempts, 3);
    assert.equal(flakyDel.httpStatus, 200);
    const flakyReqs = receiver.received.slice(beforeFlakyCount);
    assert.equal(flakyReqs.length, 3);
    assert.ok(flakyReqs.every((r) => r.headers['x-podroom-delivery'] === `whd_flaky_${stamp}`));

    // 302 리다이렉트 차단 (따라가지 않고 즉시 실패)
    const redirCfg = await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/redirect`,
      enabled: true,
      events: ['assemble.succeeded'],
    });
    const redirDel = await deliverWebhook({
      config: redirCfg,
      payload: { ...succPayload, deliveryId: `whd_redir_${stamp}` },
      episodeId: episode.id,
      takeId: stopped.take.id,
      jobId: completedJob.id,
      maxAttempts: 3,
      retryDelaysMs: [0, 50, 50],
    });
    assert.equal(redirDel.state, 'failed');
    assert.equal(redirDel.attempts, 1, '리다이렉트는 재시도하지 않고 즉시 실패해야 한다');
    assert.equal(redirDel.httpStatus, 302);

    // 400 클라이언트 오류 비재시도
    const bad400Cfg = await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/fail-400`,
      enabled: true,
      events: ['assemble.succeeded'],
    });
    const bad400Del = await deliverWebhook({
      config: bad400Cfg,
      payload: { ...succPayload, deliveryId: `whd_400_${stamp}` },
      episodeId: episode.id,
      takeId: stopped.take.id,
      jobId: completedJob.id,
      maxAttempts: 3,
      retryDelaysMs: [0, 50, 50],
    });
    assert.equal(bad400Del.state, 'failed');
    assert.equal(bad400Del.attempts, 1, '4xx는 재시도하지 않아야 한다');
    assert.equal(bad400Del.httpStatus, 400);
    console.log('✓ [service] 대용량 응답 절단 · 503 재시도(동일 deliveryId) · 302 리다이렉트 차단 · 400 비재시도');

    // assemble.failed 이벤트 토글 동작 확인
    const started2 = await startTake(storage, episode.id);
    assert.ok(started2);
    const stopped2 = await stopTake(storage, episode.id);
    assert.ok(stopped2);
    const { job: failJobSeed } = await enqueueAssembleJob({
      episodeId: episode.id,
      takeId: stopped2.take.id,
      ownerId: user.id,
    });
    for (let i = 0; i < MAX_JOB_ATTEMPTS; i += 1) {
      const c = await claimNextAssembleJob('test-worker', 30_000);
      assert.ok(c && c.id === failJobSeed.id);
      await failAssembleJob(c.id, 'test-worker', 'ffmpeg exited with code 1');
    }
    const failedJob = (await getAssembleJobById(failJobSeed.id))!;
    assert.equal(failedJob.state, 'failed');

    await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/ok`,
      enabled: true,
      events: ['assemble.succeeded'],
    });
    assert.equal(await dispatchAssembleFailedWebhook({ storage, job: failedJob }), null, '미구독 시 실패 웹훅은 보내지 않는다');

    await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/ok`,
      enabled: true,
      events: ['assemble.succeeded', 'assemble.failed'],
    });
    const failDel = await dispatchAssembleFailedWebhook({ storage, job: failedJob });
    assert.ok(failDel && failDel.state === 'succeeded' && failDel.event === 'assemble.failed');
    assert.equal(receiver.received.at(-1)?.headers['x-podroom-event'], 'assemble.failed');

    // 비활성화 상태에서는 자동 발송 생략, 수동 재전송(force)은 동작
    await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/ok`,
      enabled: false,
      events: ['assemble.succeeded', 'assemble.failed'],
    });
    assert.equal(await dispatchAssembleSucceededWebhook({ storage, job: completedJob }), null);
    const forcedDel = await dispatchAssembleSucceededWebhook({ storage, job: completedJob, force: true });
    assert.ok(forcedDel && forcedDel.state === 'succeeded');

    assert.ok((await listUserWebhookDeliveries(user.id, 10)).length >= 5);

    // 4) 실제 worker/index.ts(runWorkerOnce) + ffmpeg 합치기 완료 시 자동 웹훅 발송 검증
    const webmSample = execFileSync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'libopus', '-f', 'webm', 'pipe:1'],
      { maxBuffer: 5 * 1024 * 1024 },
    );
    const epWorker = await createEpisode(storage, 'EP-Worker-AutoWebhook');
    await registerParticipant(storage, epWorker.id, { id: 'p_host_w', displayName: '진행자', role: 'host' });
    const startedW = await startTake(storage, epWorker.id);
    assert.ok(startedW);
    const stoppedW = await stopTake(storage, epWorker.id);
    assert.ok(stoppedW);
    // startTake는 준비 리드타임(TAKE_START_LEAD_MS)을 더해 미래 시각으로 시작하므로, 테스트용으로 1.5초 길이의 정상 테이크로 보정한다
    stoppedW.take.stoppedAtMs = stoppedW.take.startAtMs + 1500;
    await storage.putJson(episodeKey(epWorker.id), stoppedW.episode);
    const trackMeta: TrackMeta = {
      episodeId: epWorker.id,
      takeId: stoppedW.take.id,
      participantId: 'p_host_w',
      trackId: 'mic-01',
      kind: 'mic',
      mimeType: 'audio/webm;codecs=opus',
      startedAtMs: stoppedW.take.startAtMs,
      endedAtMs: stoppedW.take.startAtMs + 1000,
      chunkCount: 1,
      timesliceMs: 1000,
      hasAudio: true,
      width: null,
      height: null,
    };
    await storage.putBytes(itemKey(epWorker.id, stoppedW.take.id, 'p_host_w', 'mic-01', 0), webmSample, 'audio/webm');
    await storage.putJson(itemKey(epWorker.id, stoppedW.take.id, 'p_host_w', 'mic-01', 'meta'), trackMeta);

    const activeCfg = await upsertUserWebhook({
      userId: user.id,
      url: `${receiver.baseUrl}/ok`,
      enabled: true,
      events: ['assemble.succeeded'],
      authHeader: 'Bearer worker-auto-token-1234',
    });
    const { job: workerJob } = await enqueueAssembleJob({
      episodeId: epWorker.id,
      takeId: stoppedW.take.id,
      ownerId: user.id,
    });

    const workRoot = mkdtempSync(join(tmpdir(), 'podroom-worker-wh-'));
    try {
      const processed = await runWorkerOnce({ workerId: 'wh-e2e-worker', workRoot });
      assert.equal(processed, true);
    } finally {
      rmSync(workRoot, { recursive: true, force: true });
    }

    const doneWorkerJob = (await getAssembleJobById(workerJob.id))!;
    assert.equal(doneWorkerJob.state, 'succeeded');
    const autoReq = receiver.received.at(-1)!;
    assert.equal(autoReq.headers['x-podroom-event'], 'assemble.succeeded');
    assert.equal(autoReq.headers.authorization, 'Bearer worker-auto-token-1234');
    assert.equal(
      verifyWebhookSignature(
        activeCfg.signingSecret,
        Number(autoReq.headers['x-podroom-timestamp']),
        autoReq.rawBody,
        String(autoReq.headers['x-podroom-signature']),
      ),
      true,
    );
    const autoPayload = autoReq.json as unknown as AssembleSucceededWebhookPayload;
    assert.equal(autoPayload.job.id, workerJob.id);
    assert.ok(autoPayload.result.files.some((f) => f.path === '진행자/mic.wav'));
    assert.ok(autoPayload.result.files.some((f) => f.path === 'manifest.json'));
    assert.equal(autoPayload.result.manifest?.participants[0]?.displayName, '진행자');
    const workerDeliveries = await listJobWebhookDeliveries(workerJob.id);
    assert.equal(workerDeliveries.length, 1);
    assert.equal(workerDeliveries[0].state, 'succeeded');
    console.log('✓ [worker] runWorkerOnce 실제 ffmpeg 합치기 완료 → 자동 웹훅 발송 + 서명/manifest/파일 목록 검증');

    await deleteUserWebhook(user.id);
    assert.equal(await getUserWebhook(user.id), null);
    console.log('✓ [service] 실패 이벤트 토글 · 일시 중지 vs 수동 재전송 · 삭제 검증');
  } finally {
    await receiver.close();
  }
}

function extractCookies(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(';')[0]).join('; ');
}

async function runHttpE2eChecks(baseUrl: string): Promise<void> {
  const receiver = await startMockReceiver();
  try {
    const stamp = Date.now().toString(36);
    const hostLogin = await fetch(`${baseUrl}/api/auth/dev-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: `wh-host-${stamp}@sec.local`, name: '웹훅진행자', approved: true }),
    });
    assert.equal(hostLogin.status, 200);
    const { user: hostUser } = (await hostLogin.json()) as DevLoginResponse;
    const hostCookie = extractCookies(hostLogin);

    const otherLogin = await fetch(`${baseUrl}/api/auth/dev-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: `wh-other-${stamp}@sec.local`, name: '타인', approved: true }),
    });
    assert.equal(otherLogin.status, 200);
    const otherCookie = extractCookies(otherLogin);

    // 1) CSRF 교차 출처 차단
    const csrfRes = await fetch(`${baseUrl}/api/webhooks/settings`, {
      method: 'PUT',
      headers: { cookie: hostCookie, origin: 'https://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ url: `${receiver.baseUrl}/ok`, enabled: true, events: ['assemble.succeeded'] }),
    });
    assert.equal(csrfRes.status, 403);

    // 2) SSRF URL 저장 거부 (클라우드 메타데이터)
    const ssrfRes = await fetch(`${baseUrl}/api/webhooks/settings`, {
      method: 'PUT',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        url: 'https://169.254.169.254/latest/meta-data/',
        enabled: true,
        events: ['assemble.succeeded'],
      }),
    });
    assert.equal(ssrfRes.status, 400);

    // 3) 설정 저장 + GET 조회(authHeader 원문 미노출 확인) + 테스트 발송
    const putRes = await fetch(`${baseUrl}/api/webhooks/settings`, {
      method: 'PUT',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        url: `${receiver.baseUrl}/ok`,
        enabled: true,
        events: ['assemble.succeeded', 'assemble.failed'],
        authHeader: 'Bearer e2e-agent-key-7777',
      }),
    });
    assert.equal(putRes.status, 200);
    const { webhook } = (await putRes.json()) as UpdateWebhookSettingsResponse;
    assert.equal(webhook.hasAuthHeader, true);
    assert.equal(webhook.authHeaderHint, 'Bearer ••••7777');
    assert.ok(webhook.signingSecret.startsWith('whsec_'));

    const getRes = await fetch(`${baseUrl}/api/webhooks/settings`, { headers: { cookie: hostCookie } });
    assert.equal(getRes.status, 200);
    const settingsJson = (await getRes.json()) as WebhookSettingsResponse;
    assert.equal(settingsJson.webhook?.url, `${receiver.baseUrl}/ok`);
    assert.ok(!JSON.stringify(settingsJson).includes('e2e-agent-key-7777'));

    const testRes = await fetch(`${baseUrl}/api/webhooks/test`, {
      method: 'POST',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(testRes.status, 200);
    const { delivery: testDel } = (await testRes.json()) as TestWebhookResponse;
    assert.equal(testDel.state, 'succeeded');
    assert.equal(receiver.received.at(-1)?.headers.authorization, 'Bearer e2e-agent-key-7777');
    console.log('✓ [http] 설정 저장 · 마스킹 · CSRF/SSRF 차단 · POST /api/webhooks/test 성공');

    // 4) 회차 생성 → 합치기 완료 → 수동 재전송 → AI 에이전트가 쿠키 없이 downloadUrl로 원본 파일 직접 다운로드!
    const epRes = await fetch(`${baseUrl}/api/episodes`, {
      method: 'POST',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: `EP-E2E-${stamp}` }),
    });
    assert.equal(epRes.status, 200);
    const ep = (await epRes.json()) as EpisodeWithLinks;

    const takeStart = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/take`, {
      method: 'POST',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'start' }),
    });
    assert.equal(takeStart.status, 200);
    const { take } = (await takeStart.json()) as { take: { id: string } };
    const takeStop = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/take`, {
      method: 'POST',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'stop' }),
    });
    assert.equal(takeStop.status, 200);

    const { job } = await enqueueAssembleJob({ episodeId: ep.episode.id, takeId: take.id, ownerId: hostUser.id });
    const claimed = await claimNextAssembleJob('e2e-worker', 30_000);
    assert.ok(claimed && claimed.id === job.id);

    const storage = getStorage();
    const audioPayload = Buffer.from('FAKE-WAV-FOR-AI-EDITOR-AGENT-0123456789');
    const audioKey = resultFileKey(ep.episode.id, take.id, claimed.id, '진행자/mic.wav');
    await storage.putBytes(audioKey, audioPayload, 'audio/wav');
    const audioSha = createHash('sha256').update(audioPayload).digest('hex');

    const manifestBody: Manifest = {
      version: 1,
      episode: { id: ep.episode.id, name: ep.episode.name },
      take: { id: take.id, startAtMs: Date.now() - 5000, stoppedAtMs: Date.now() },
      durationMs: 5000,
      maxSkewMs: 3,
      participants: [],
      generatedAtMs: Date.now(),
    };
    const manifestKey = resultFileKey(ep.episode.id, take.id, claimed.id, 'manifest.json');
    const manifestBuf = Buffer.from(JSON.stringify(manifestBody));
    await storage.putBytes(manifestKey, manifestBuf, 'application/json');
    const manifestSha = createHash('sha256').update(manifestBuf).digest('hex');

    await completeAssembleJob(claimed.id, 'e2e-worker', resultsPrefix(ep.episode.id, take.id, claimed.id), [
      { path: '진행자/mic.wav', key: audioKey, size: audioPayload.byteLength, sha256: audioSha },
      { path: 'manifest.json', key: manifestKey, size: manifestBuf.byteLength, sha256: manifestSha },
    ]);

    // 타인 재전송 차단 (403)
    const otherResend = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/assemble/webhook`, {
      method: 'POST',
      headers: { cookie: otherCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ takeId: take.id }),
    });
    assert.equal(otherResend.status, 403);

    // 소유자 재전송 성공
    const resendRes = await fetch(`${baseUrl}/api/episodes/${ep.episode.id}/assemble/webhook`, {
      method: 'POST',
      headers: { cookie: hostCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ takeId: take.id }),
    });
    assert.equal(resendRes.status, 200);
    const { delivery: resendDel } = (await resendRes.json()) as ResendAssembleWebhookResponse;
    assert.equal(resendDel.state, 'succeeded');

    // 수신된 페이로드의 downloadUrl로 쿠키 없이 파일 다운로드 + SHA-256 일치 검증!
    const receivedWebhook = receiver.received.at(-1)!;
    const payload = receivedWebhook.json as unknown as AssembleSucceededWebhookPayload;
    assert.equal(payload.event, 'assemble.succeeded');
    assert.equal(payload.result.manifest?.episode.id, ep.episode.id);
    const micFile = payload.result.files.find((f) => f.path === '진행자/mic.wav');
    assert.ok(micFile, '진행자/mic.wav 항목이 페이로드에 있어야 한다');

    const dlRes = await fetch(micFile.downloadUrl);
    assert.equal(dlRes.status, 200, 'AI 에이전트는 쿠키 없이 downloadUrl만으로 파일을 받을 수 있어야 한다');
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    assert.equal(createHash('sha256').update(dlBuf).digest('hex'), micFile.sha256);

    // GET /api/episodes/[id]/assemble 에 webhookConfigured & webhookDeliveries 반영 확인
    const assembleRes = await fetch(
      `${baseUrl}/api/episodes/${ep.episode.id}/assemble?takeId=${encodeURIComponent(take.id)}`,
      { headers: { cookie: hostCookie } },
    );
    assert.equal(assembleRes.status, 200);
    const assembleJson = (await assembleRes.json()) as AssembleStatusResponse;
    assert.equal(assembleJson.webhookConfigured, true);
    assert.equal(assembleJson.webhookDeliveries?.[0]?.id, resendDel.id);

    // DELETE 설정 삭제
    const delRes = await fetch(`${baseUrl}/api/webhooks/settings`, {
      method: 'DELETE',
      headers: { cookie: hostCookie },
    });
    assert.equal(delRes.status, 200);
    const afterDel = (await (await fetch(`${baseUrl}/api/webhooks/settings`, { headers: { cookie: hostCookie } })).json()) as WebhookSettingsResponse;
    assert.equal(afterDel.webhook, null);
    console.log('✓ [http] 수동 재전송 · 타인 403 차단 · 에이전트 무인증 파일 다운로드(SHA-256 일치) · 설정 삭제');
  } finally {
    await receiver.close();
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { url: { type: 'string' } },
  });
  await runUnitAndServiceChecks();
  if (values.url) {
    await runHttpE2eChecks(values.url);
  }
  console.log('\n모든 완료 웹훅 검증 통과!');
}

main().catch((error) => {
  console.error('웹훅 검증 실패:', error);
  process.exitCode = 1;
});
