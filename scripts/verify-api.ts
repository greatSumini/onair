// 공개 API(/api/v1) · MCP(/api/mcp) · CLI(packages/onair) E2E 검증.
// 사용: 격리 환경으로 띄운 로컬 서버와 **같은** STORAGE/DB 환경값으로 실행한다(합치기 완료를 워커 대신 흉내 내려고 DB·저장소를 직접 만진다).
//   STORAGE=local DB=sqlite LOCAL_STORAGE_DIR=/tmp/x/data LOCAL_DB_FILE=/tmp/x/db.sqlite pnpm verify:api --url http://localhost:3299
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { claimNextAssembleJob, completeAssembleJob } from '@/server/jobs';
import { getStorage } from '@/server/storage';
import { resultFileKey, resultsPrefix } from '@/shared/keys';
import type {
  ApiKeysResponse,
  ApiMeResponse,
  AssembleStatusResponse,
  CalendarConnectionResponse,
  CalendarEventResponse,
  CreateApiKeyResponse,
  EpisodeWithLinks,
  ListEpisodesResponse,
} from '@/shared/types';

const run = promisify(execFile);
const CLI = resolve(import.meta.dirname, '../packages/onair/bin/onair.mjs');

let passed = 0;
const pass = (label: string) => {
  passed += 1;
  console.log(`✓ ${label}`);
};

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { url: { type: 'string', default: 'http://localhost:3299' } } });
  const baseUrl = values.url.replace(/\/$/, '');
  const stamp = Date.now().toString(36);

  async function devLogin(email: string, extra: Record<string, unknown> = {}) {
    const res = await fetch(`${baseUrl}/api/auth/dev-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, name: email.split('@')[0], approved: true, ...extra }),
    });
    assert.equal(res.status, 200, 'dev-login');
    return (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  }
  const web = (cookie: string, method: string, path: string, body?: unknown) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: { cookie, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  const v1 = (key: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${baseUrl}/api/v1${path}`, {
      method,
      headers: {
        ...(key ? { authorization: `Bearer ${key}` } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  const hostCookie = await devLogin(`api-host-${stamp}@sec.local`);
  const otherCookie = await devLogin(`api-other-${stamp}@sec.local`);
  const adminCookie = await devLogin(`api-admin-${stamp}@sec.local`, { asAdmin: true });
  // 신청 없이 가입 즉시 진행자가 되므로, 막히는 계정은 운영자가 차단(rejected)한 계정뿐이다
  const blockedEmail = `api-blocked-${stamp}@sec.local`;
  const pendingCookie = await devLogin(blockedEmail, { approved: false });
  const blockedMe = (await (await web(pendingCookie, 'GET', '/api/auth/me')).json()) as { user: { id: string } };
  assert.equal((await web(adminCookie, 'POST', `/api/admin/users/${blockedMe.user.id}`, { action: 'reject' })).status, 200);

  // ── 키 발급 ──
  assert.equal((await web(pendingCookie, 'POST', '/api/keys', { name: 'x' })).status, 403);
  pass('[keys] 거절된 계정은 키를 만들 수 없다 (403)');
  assert.equal((await web(hostCookie, 'POST', '/api/keys', { name: '' })).status, 400);
  const createdRes = await web(hostCookie, 'POST', '/api/keys', { name: '검증용' });
  assert.equal(createdRes.status, 200);
  const created = (await createdRes.json()) as CreateApiKeyResponse;
  const hostKey = created.rawKey;
  assert.match(hostKey, /^oak_/);
  const listed = (await (await web(hostCookie, 'GET', '/api/keys')).json()) as ApiKeysResponse;
  assert.equal(listed.keys.length, 1);
  assert.ok(!JSON.stringify(listed).includes(hostKey), '키 목록에 원문이 나오면 안 된다');
  pass('[keys] 발급 응답에만 원문이 있고 목록에는 힌트만 나온다');

  const crossSite = await fetch(`${baseUrl}/api/keys`, {
    method: 'POST',
    headers: { cookie: hostCookie, origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'csrf' }),
  });
  assert.equal(crossSite.status, 403);
  assert.equal((await v1(hostKey, 'GET', '/../keys')).status, 401, 'API 키로는 키 목록을 볼 수 없다');
  assert.equal(
    (await fetch(`${baseUrl}/api/keys`, { method: 'POST', headers: { authorization: `Bearer ${hostKey}`, 'content-type': 'application/json' }, body: '{"name":"x"}' })).status,
    401,
  );
  pass('[keys] 교차 출처 발급 차단(403) · API 키로 키 발급 불가(401)');

  const otherKey = ((await (await web(otherCookie, 'POST', '/api/keys', { name: 'other' })).json()) as CreateApiKeyResponse).rawKey;
  const adminKey = ((await (await web(adminCookie, 'POST', '/api/keys', { name: 'admin' })).json()) as CreateApiKeyResponse).rawKey;

  // ── v1 인증 ──
  assert.equal((await v1(null, 'GET', '/me')).status, 401);
  assert.equal((await v1('oak_wrong', 'GET', '/me')).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/v1/me`, { headers: { cookie: hostCookie } })).status, 401, '세션 쿠키만으로는 v1을 못 부른다');
  const me = (await (await v1(hostKey, 'GET', '/me')).json()) as ApiMeResponse;
  assert.equal(me.user.email, `api-host-${stamp}@sec.local`);
  assert.equal(me.quota.usedThisMonth, 0);
  pass('[v1] 키 없음·틀린 키·쿠키만 → 401, 올바른 키 → /me');

  // 기존 웹 라우트는 API 키를 받지 않는다(쿠키 전용 유지)
  assert.equal((await fetch(`${baseUrl}/api/episodes`, { headers: { authorization: `Bearer ${hostKey}` } })).status, 401);
  pass('[v1] 기존 /api/episodes는 API 키로 열리지 않는다 (401)');

  // ── 회차 ──
  assert.equal((await v1(hostKey, 'POST', '/episodes', { name: '' })).status, 400);
  const epRes = await v1(hostKey, 'POST', '/episodes', { name: `api-test-${stamp}` }, { origin: 'https://agent.example' });
  assert.equal(epRes.status, 201, 'Origin이 달라도 Bearer 요청은 통과한다');
  const ep = (await epRes.json()) as EpisodeWithLinks;
  assert.equal(ep.hostUrl, `${baseUrl}/${ep.episode.id}`);
  assert.ok(ep.guestUrl.startsWith(`${baseUrl}/${ep.episode.id}?t=`));
  const epId = ep.episode.id;
  const list = (await (await v1(hostKey, 'GET', '/episodes')).json()) as ListEpisodesResponse;
  assert.equal(list.episodes.length, 1);
  assert.equal(list.quota?.usedThisMonth, 1);
  // 웹(쿠키)에서도 같은 회차가 보인다 = 같은 로직
  const webList = (await (await web(hostCookie, 'GET', '/api/episodes')).json()) as ListEpisodesResponse;
  assert.deepEqual(webList.episodes.map((e) => e.episode.id), [epId]);
  pass('[v1] 회차 생성(201, 전체 주소 링크) · 목록 · 한도 차감 · 웹과 같은 데이터');

  // 게스트 링크가 실제로 입장되는지
  const guestToken = new URL(ep.guestUrl).searchParams.get('t');
  const joinRes = await fetch(`${baseUrl}/api/episodes/${epId}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: guestToken, displayName: '게스트A' }),
  });
  assert.equal(joinRes.status, 200);
  pass('[v1] 응답의 guestUrl로 게스트가 실제 입장된다');

  // ── 소유권 ──
  for (const [label, key] of [['타인', otherKey], ['운영자', adminKey]] as const) {
    assert.equal((await v1(key, 'GET', `/episodes/${epId}`)).status, 403, `${label} 키 status`);
    assert.equal((await v1(key, 'POST', `/episodes/${epId}/invite/rotate`)).status, 403, `${label} 키 rotate`);
    assert.equal(
      (await v1(key, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(Date.now() + 3_600_000).toISOString() })).status,
      403,
      `${label} 키 calendar`,
    );
    assert.equal((await v1(key, 'POST', `/episodes/${epId}/assemble`, {})).status, 403, `${label} 키 assemble`);
    assert.equal((await v1(key, 'GET', `/episodes/${epId}/assemble`)).status, 403, `${label} 키 assemble 조회`);
  }
  assert.equal((await v1(hostKey, 'GET', '/episodes/..%2F..%2Fx')).status, 404);
  assert.equal((await v1(hostKey, 'GET', '/episodes/nope-0000')).status, 404);
  pass('[v1] 남의 회차는 403 — 운영자 계정의 키도 운영자 권한이 없다');

  // ── 캘린더 일정 (게스트 링크를 일정 끝 + 1일까지 살린다) ──
  const farStart = Date.now() + 20 * 86_400_000;
  assert.equal((await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: '2026-12-06T20:00:00' })).status, 400, '시간대 없는 시각');
  assert.equal((await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(Date.now() - 7_200_000).toISOString() })).status, 400, '지난 시각');
  assert.equal((await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(Date.now() + 61 * 86_400_000).toISOString() })).status, 400, '60일 초과');
  const calRes = await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(farStart).toISOString(), durationMinutes: 90 });
  assert.equal(calRes.status, 200);
  const cal = (await calRes.json()) as CalendarEventResponse;
  assert.equal(cal.title, `api-test-${stamp}`);
  assert.equal(cal.endAtMs - cal.startAtMs, 90 * 60_000);
  assert.ok(cal.guestExpiresAtMs >= cal.endAtMs + 86_400_000, '게스트 링크가 일정 끝 + 1일까지 유효');
  assert.ok(cal.googleCalendarUrl.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'));
  assert.ok(cal.ics.includes('BEGIN:VEVENT') && cal.description.includes(cal.guestUrl));
  const webCal = await web(hostCookie, 'POST', `/api/episodes/${epId}/calendar`, { startAt: new Date(farStart).toISOString() });
  assert.equal(webCal.status, 200, '웹(쿠키)에서도 같은 함수');
  const calJoin = await fetch(`${baseUrl}/api/episodes/${epId}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: new URL(cal.guestUrl).searchParams.get('t'), displayName: '캘린더게스트' }),
  });
  assert.equal(calJoin.status, 200, '캘린더 게스트 링크로 입장된다');
  const calendarGuestToken = new URL(cal.guestUrl).searchParams.get('t');
  pass('[v1] 캘린더 일정: 잘못된 시각 400 · 링크 수명 일정 끝 + 1일 · Google 주소 · .ics · 입장 가능');

  // ── Google 캘린더 정식 연동 (심사 전에는 운영자만 연결) ──
  const hostConn = (await (await web(hostCookie, 'GET', '/api/calendar')).json()) as CalendarConnectionResponse;
  assert.deepEqual([hostConn.available, hostConn.connected], [false, false], '일반 진행자에게는 연결 기능이 안 보인다');
  assert.equal((await fetch(`${baseUrl}/api/calendar/connect`, { headers: { cookie: hostCookie }, redirect: 'manual' })).status, 403);
  const adminConn = (await (await web(adminCookie, 'GET', '/api/calendar')).json()) as CalendarConnectionResponse;
  assert.deepEqual([adminConn.available, adminConn.connected], [true, false]);
  const connectRes = await fetch(`${baseUrl}/api/calendar/connect`, { headers: { cookie: adminCookie }, redirect: 'manual' });
  assert.equal(connectRes.status, 302);
  const consent = new URL(connectRes.headers.get('location') ?? '');
  assert.equal(consent.host, 'accounts.google.com');
  assert.ok(consent.searchParams.get('scope')?.includes('calendar.events.owned'));
  assert.equal(consent.searchParams.get('access_type'), 'offline');
  assert.equal(consent.searchParams.get('include_granted_scopes'), 'true');
  assert.ok(consent.searchParams.get('redirect_uri')?.endsWith('/api/auth/google/callback'), '로그인과 같은 콜백');
  assert.ok(connectRes.headers.get('set-cookie')?.includes('onair_oauth='));
  const notConnected = await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(farStart).toISOString(), addToGoogleCalendar: true });
  assert.equal(notConnected.status, 409);
  assert.equal(((await notConnected.json()) as { code?: string }).code, 'CALENDAR_NOT_CONNECTED');
  assert.equal(
    (await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(farStart).toISOString(), guestEmails: ['g@example.com'] })).status,
    400,
    '초대 메일은 바로 넣기와 함께만',
  );
  assert.equal(
    (await v1(hostKey, 'POST', `/episodes/${epId}/calendar`, { startAt: new Date(farStart).toISOString(), addToGoogleCalendar: true, guestEmails: ['x'] })).status,
    400,
    '이메일 형식',
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/calendar`, { method: 'DELETE', headers: { cookie: adminCookie, origin: 'https://evil.example' } })).status,
    403,
    '교차 출처 연결 끊기 차단',
  );
  pass('[calendar] 연결은 운영자만(일반 403) · 동의 주소(offline·추가 동의·같은 콜백) · 미연결 409 · 초대 메일 검증 400');

  // ── 현황 · 초대 재발급 ──
  const status = (await (await v1(hostKey, 'GET', `/episodes/${epId}`)).json()) as {
    participants: { displayName: string }[];
    links: { guestUrl: string };
  };
  assert.deepEqual(status.participants.map((p) => p.displayName), ['게스트A', '캘린더게스트']);
  const rotated = (await (await v1(hostKey, 'POST', `/episodes/${epId}/invite/rotate`)).json()) as { guestUrl: string; inviteVersion: number };
  assert.equal(rotated.inviteVersion, 2);
  const oldJoin = await fetch(`${baseUrl}/api/episodes/${epId}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: guestToken, displayName: '게스트B' }),
  });
  assert.equal(oldJoin.status, 403);
  const oldCalendarJoin = await fetch(`${baseUrl}/api/episodes/${epId}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: calendarGuestToken, displayName: '게스트C' }),
  });
  assert.equal(oldCalendarJoin.status, 403, '재발급하면 캘린더에 넣은 링크도 막힌다');
  pass('[v1] 현황 조회 · 초대 재발급 뒤 옛 링크·캘린더 링크 입장 거부(403)');

  // ── 합치기 ──
  assert.equal((await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, {})).status, 404, 'take가 없으면 404');
  assert.equal((await web(hostCookie, 'POST', `/api/episodes/${epId}/take`, { action: 'start' })).status, 200);
  assert.equal((await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, {})).status, 409, '녹화 중이면 409');
  assert.equal((await web(hostCookie, 'POST', `/api/episodes/${epId}/take`, { action: 'stop' })).status, 200);
  const incomplete = await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, {});
  assert.equal(incomplete.status, 409);
  assert.equal(((await incomplete.json()) as { code: string }).code, 'INCOMPLETE_UPLOADS');
  // 웹 라우트도 같은 오류 본문(code)을 그대로 준다
  const webIncomplete = await web(hostCookie, 'POST', `/api/episodes/${epId}/assemble`, { takeId: 't01' });
  assert.equal(webIncomplete.status, 409);
  assert.equal(((await webIncomplete.json()) as { code: string }).code, 'INCOMPLETE_UPLOADS');
  pass('[v1] 합치기 가드: take 없음 404 · 녹화 중 409 · 업로드 미완 409 INCOMPLETE_UPLOADS(웹과 동일)');

  const queued = (await (await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, { force: true })).json()) as AssembleStatusResponse & { takeId: string };
  assert.equal(queued.takeId, 't01');
  assert.equal(queued.job?.state, 'queued');
  const again = (await (await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, { force: true })).json()) as AssembleStatusResponse;
  assert.equal(again.job?.id, queued.job?.id, '같은 take 재요청은 같은 작업');
  pass('[v1] force 합치기 등록(takeId 생략 → 마지막 take) · 멱등');

  // 워커 대신 작업을 끝낸다: 결과 파일 2개를 저장소에 놓고 succeeded로 바꾼다
  const storage = getStorage();
  const job = await claimNextAssembleJob('verify-api-worker');
  assert.equal(job?.id, queued.job?.id, '검증 서버와 같은 DB를 봐야 한다(LOCAL_DB_FILE 확인)');
  const scratch = await mkdtemp(join(tmpdir(), 'onair-verify-'));
  const fixtures = [
    { path: 'manifest.json', body: JSON.stringify({ version: 1, episode: { id: epId } }) },
    { path: '진행자/mic.wav', body: 'RIFF-fake-wav-'.repeat(1000) },
  ];
  const files = [];
  for (const [i, fixture] of fixtures.entries()) {
    const local = join(scratch, `f${i}`);
    await writeFile(local, fixture.body);
    const key = resultFileKey(epId, 't01', job!.id, fixture.path);
    const size = await storage.uploadFile(local, key);
    files.push({ path: fixture.path, key, size, sha256: createHash('sha256').update(fixture.body).digest('hex') });
  }
  assert.equal(await completeAssembleJob(job!.id, 'verify-api-worker', resultsPrefix(epId, 't01', job!.id), files), true);

  const done = (await (await v1(hostKey, 'GET', `/episodes/${epId}/assemble`)).json()) as AssembleStatusResponse;
  assert.equal(done.job?.state, 'succeeded');
  assert.equal(done.files.length, 2);
  const dl = await fetch(new URL(done.files[1].downloadUrl!, baseUrl));
  assert.equal(await dl.text(), fixtures[1].body);
  pass('[v1] 합치기 완료 뒤 files[].downloadUrl로 실제 파일이 받아진다');

  // 끝난 take를 다시 요청해도 새 작업이 생기지 않는다(재시도 안전). redo일 때만 새로 합친다 — 맨 끝에서 확인
  const reused = (await (await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, {})).json()) as AssembleStatusResponse;
  assert.equal(reused.job?.id, job!.id);
  assert.equal(reused.job?.state, 'succeeded');
  pass('[v1] 끝난 take 재요청은 끝난 결과를 그대로 준다(재합치기 없음)');

  // ── 웹훅 ──
  assert.equal((await v1(hostKey, 'PUT', '/webhook', { url: 'http://10.0.0.1/hook', events: ['assemble.succeeded'] })).status, 400);
  assert.equal((await v1(hostKey, 'POST', '/webhook/test')).status, 400, '저장 전 테스트는 400');
  assert.equal((await v1(hostKey, 'GET', '/webhook')).status, 200);
  pass('[v1] 웹훅: 사설 IP 거부(400) · 미설정 테스트 400 · 조회 200');

  // ── MCP ──
  const mcpNoKey = await fetch(`${baseUrl}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  assert.equal(mcpNoKey.status, 401);
  assert.ok(mcpNoKey.headers.get('www-authenticate')?.startsWith('Bearer'));
  assert.equal((await fetch(`${baseUrl}/api/mcp`)).status, 405);
  pass('[mcp] 키 없이는 401(WWW-Authenticate) · GET은 405');

  const connect = async (key: string) => {
    const client = new Client({ name: 'verify-api', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${baseUrl}/api/mcp`), {
        requestInit: { headers: { authorization: `Bearer ${key}` } },
      }),
    );
    return client;
  };
  const textOf = (result: unknown) => JSON.parse((result as { content: { text: string }[] }).content[0].text);
  const mcp = await connect(hostKey);
  assert.equal(mcp.getServerVersion()?.name, 'onair');
  assert.ok(mcp.getInstructions()?.includes('녹화 자체는 사람이'));
  const tools = (await mcp.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(tools, [
    'create_calendar_event',
    'create_episode',
    'get_assemble_status',
    'get_episode_status',
    'get_webhook',
    'list_episodes',
    'request_assemble',
    'rotate_guest_invite',
    'set_webhook',
    'test_webhook',
  ]);
  pass('[mcp] 공식 SDK 클라이언트로 연결 · 도구 10개 · 녹화 시작/정지 도구 없음');

  const mcpList = textOf(await mcp.callTool({ name: 'list_episodes', arguments: {} }));
  assert.equal(mcpList.episodes[0].id, epId);
  assert.equal(mcpList.quota.usedThisMonth, 1);
  const mcpCreated = textOf(await mcp.callTool({ name: 'create_episode', arguments: { name: `mcp-test-${stamp}` } }));
  assert.ok(mcpCreated.guestUrl.startsWith(`${baseUrl}/${mcpCreated.id}?t=`));
  const mcpAsm = textOf(await mcp.callTool({ name: 'get_assemble_status', arguments: { episodeId: epId } }));
  assert.equal(mcpAsm.state, 'succeeded');
  assert.equal(mcpAsm.files.length, 2);
  assert.ok(!JSON.stringify(mcpAsm).includes('idempotencyKey'), 'MCP 응답에 내부 필드를 싣지 않는다');
  const mcpStatus = textOf(await mcp.callTool({ name: 'get_episode_status', arguments: { episodeId: epId } }));
  assert.equal(mcpStatus.takes[0].recording, false);
  const mcpCal = textOf(
    await mcp.callTool({ name: 'create_calendar_event', arguments: { episodeId: mcpCreated.id, startAt: new Date(Date.now() + 86_400_000).toISOString() } }),
  );
  assert.equal(mcpCal.title, `mcp-test-${stamp}`);
  assert.ok(typeof mcpCal.startAt === 'string' && mcpCal.startAt.endsWith('Z'), 'MCP는 ISO 시각');
  assert.ok(mcpCal.googleCalendarUrl.includes('calendar.google.com') && mcpCal.ics.includes('BEGIN:VCALENDAR'));
  pass('[mcp] list_episodes · create_episode · get_assemble_status · get_episode_status · create_calendar_event가 v1과 같은 데이터를 준다');

  const mcpErr = await mcp.callTool({ name: 'request_assemble', arguments: { episodeId: mcpCreated.id } });
  assert.equal(mcpErr.isError, true);
  assert.equal(textOf(mcpErr).status, 404);
  const otherMcp = await connect(otherKey);
  const forbidden = await otherMcp.callTool({ name: 'get_episode_status', arguments: { episodeId: epId } });
  assert.equal(forbidden.isError, true);
  assert.equal(textOf(forbidden).status, 403);
  await mcp.close();
  await otherMcp.close();
  pass('[mcp] 업무 오류는 isError 도구 응답으로 · 남의 회차 403');

  // ── CLI ──
  const home = await mkdtemp(join(tmpdir(), 'onair-cli-home-'));
  const cliEnv = { ...process.env, ONAIR_URL: baseUrl, XDG_CONFIG_HOME: home, ONAIR_API_KEY: '' };
  const cli = (...args: string[]) => run(process.execPath, [CLI, ...args], { env: cliEnv });
  await assert.rejects(() => cli('list'), /API 키가 없습니다/);
  await assert.rejects(() => cli('login', '--key', 'oak_wrong'), /올바르지 않거나/);
  assert.match((await cli('login', '--key', hostKey)).stdout, /로그인했습니다/);
  const saved = JSON.parse(await readFile(join(home, 'onair', 'config.json'), 'utf8'));
  assert.equal(saved.apiKey, hostKey);
  assert.match((await cli('whoami')).stdout, /이번 달 회차 2\/10/);
  assert.match((await cli('list')).stdout, new RegExp(epId));
  const cliCreated = JSON.parse((await cli('create', `cli-test-${stamp}`, '--json')).stdout) as EpisodeWithLinks;
  assert.ok(cliCreated.guestUrl.includes(cliCreated.episode.id));
  assert.match((await cli('status', epId)).stdout, /t01 끝남/);
  assert.match((await cli('assemble', epId, '--wait')).stdout, /take t01: 완료/);
  pass('[cli] login(틀린 키 거부) · whoami · list · create --json · status · assemble --wait');

  const outDir = join(scratch, 'out');
  assert.match((await cli('download', epId, '--out', outDir)).stdout, /결과 폴더/);
  assert.equal(await readFile(join(outDir, '진행자', 'mic.wav'), 'utf8'), fixtures[1].body);
  assert.match((await cli('download', epId, '--out', outDir)).stderr, /이미 받음/);
  await assert.rejects(() => cli('download', cliCreated.episode.id), /아직 녹화한 take가 없습니다/);
  pass('[cli] download: sha256 검증 후 폴더 저장 · 다시 받으면 건너뜀 · take 없으면 안내');

  await assert.rejects(() => cli('webhook', 'set', 'http://192.168.0.1/x'), /오류/);
  assert.match((await cli('webhook', 'get')).stdout, /설정돼 있지 않습니다/);
  assert.match((await cli('invite', 'rotate', epId)).stdout, /새 게스트 초대 링크/);
  pass('[cli] webhook get/set 검증 오류 · invite rotate');

  const redo = (await (await v1(hostKey, 'POST', `/episodes/${epId}/assemble`, { redo: true, force: true })).json()) as AssembleStatusResponse;
  assert.notEqual(redo.job?.id, job!.id);
  assert.equal(redo.job?.state, 'queued');
  assert.equal(redo.job?.generation, 2);
  pass('[v1] redo: true면 새 작업(generation 2)으로 다시 합친다');

  // ── 폐기 · 호출 제한 ──
  assert.equal((await web(otherCookie, 'DELETE', `/api/keys/${created.key.id}`)).status, 404, '남의 키는 폐기 못 한다');
  assert.equal((await web(hostCookie, 'DELETE', `/api/keys/${created.key.id}`)).status, 200);
  assert.equal((await v1(hostKey, 'GET', '/me')).status, 401);
  await assert.rejects(() => cli('list'), /키를 다시 확인하세요/);
  pass('[keys] 폐기 즉시 v1·CLI 401 · 남의 키 폐기 불가(404)');

  let limited = 0;
  for (let i = 0; i < 130; i++) {
    const res = await v1(otherKey, 'GET', '/me');
    if (res.status === 429) limited += 1;
  }
  assert.ok(limited >= 1 && limited <= 130, `분당 상한을 넘으면 429가 나와야 한다 (429 ${limited}회)`);
  pass(`[keys] 키당 분당 호출 제한 동작 (130회 중 429 ${limited}회)`);

  console.log(`\n${passed}개 검증 통과`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
