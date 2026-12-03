// 실시간 전사 끝까지 검증: 진행자(운영자)·게스트 Chrome 2개에 실제 녹음을 가짜 마이크로 넣고 녹화 → 서로의 자막이 뜨는지 → D1(SQLite)에 문장·세션이 쌓였는지 본다.
// 사용: tsx scripts/verify-transcript.ts --url http://localhost:3299 --host-audio host.wav --guest-audio guest.wav --seconds 45 --out /tmp/evidence
// 서버는 ASSEMBLYAI_API_KEY와 함께 격리된 STORAGE=local · DB=sqlite로 띄운다(같은 LOCAL_DB_FILE을 이 스크립트에도 넘긴다).
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright-core';
import { getDb } from '@/server/db';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3299' },
    'host-audio': { type: 'string' },
    'guest-audio': { type: 'string' },
    seconds: { type: 'string', default: '45' },
    out: { type: 'string', default: '/tmp/verify-transcript' },
  },
});
const baseUrl = values.url as string;
const seconds = Number(values.seconds);
const out = values.out as string;

async function launch(audio: string): Promise<Browser> {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${audio}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
}

async function enter(page: Page, url: string, name: string): Promise<void> {
  await page.goto(url);
  await page.getByTestId('display-name').fill(name);
  await page.getByTestId('enter-room').click();
  await page.getByTestId('toggle-mic').waitFor({ timeout: 30_000 });
}

async function main(): Promise<void> {
  await mkdir(out, { recursive: true });
  const hostBrowser = await launch(values['host-audio'] as string);
  const guestBrowser = await launch(values['guest-audio'] as string);
  const logs: string[] = [];
  try {
    const host = await (await hostBrowser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    const guest = await (await guestBrowser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    for (const [n, p] of [['host', host], ['guest', guest]] as const) {
      p.on('console', (m) => logs.push(`[${n}] ${m.type()}: ${m.text()}`));
      p.on('pageerror', (e) => logs.push(`[${n}] pageerror: ${e.message}`));
    }

    const stamp = Date.now().toString(36);
    const login = await host.request.post(`${baseUrl}/api/auth/dev-login`, {
      data: { email: `stt-${stamp}@test.local`, name: '진행자', asAdmin: true, approved: true },
    });
    assert.equal(login.status(), 200, await login.text());
    const created = await host.request.post(`${baseUrl}/api/episodes`, {
      data: { name: `전사 검증 ${stamp}` },
      headers: { origin: baseUrl },
    });
    assert.equal(created.status(), 200, await created.text());
    const { episode, hostPath, guestUrl } = (await created.json()) as { episode: { id: string }; hostPath: string; guestUrl: string };

    // transcript.ready 웹훅을 받을 로컬 수신기(개발 모드는 localhost http를 허용한다)
    const received: { event: string; body: { transcript?: { segments: unknown[]; summary: string | null } } }[] = [];
    const receiver = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        received.push({ event: String(req.headers['x-onair-event']), body: JSON.parse(raw) });
        res.end('ok');
      });
    });
    await new Promise<void>((r) => receiver.listen(0, '127.0.0.1', () => r()));
    const hookPort = (receiver.address() as { port: number }).port;
    const hook = await host.request.put(`${baseUrl}/api/webhooks/settings`, {
      data: { url: `http://127.0.0.1:${hookPort}/hook`, enabled: true, events: ['transcript.ready'] },
      headers: { origin: baseUrl },
    });
    assert.equal(hook.status(), 200, await hook.text());

    await enter(host, `${baseUrl}${hostPath}`, '최수민');
    await enter(guest, guestUrl.replace(/^https?:\/\/[^/]+/, baseUrl), '최원혁');
    await host.waitForFunction(() => document.querySelectorAll('[data-testid="peer-tile"]').length === 2, null, { timeout: 30_000 });

    const t0 = Date.now();
    await host.getByTestId('start-take').click();
    await host.getByTestId('caption-panel').waitFor({ timeout: 15_000 });
    await host.getByTestId('caption-line').first().waitFor({ timeout: 30_000 });
    console.log(`첫 자막까지 ${((Date.now() - t0) / 1000).toFixed(1)}초(녹화 준비 1.5초 포함)`);
    await host.waitForTimeout(Math.max(0, seconds * 1000 - (Date.now() - t0)));
    await host.screenshot({ path: join(out, 'host-room.png') });
    await guest.screenshot({ path: join(out, 'guest-room.png') });

    const speakersOnHost = await host.$$eval('[data-testid="caption-line"] span.font-semibold, [data-testid="caption-live"] span.font-semibold', (els) => [...new Set(els.map((e) => e.textContent))]);
    const speakersOnGuest = await guest.$$eval('[data-testid="caption-line"] span.font-semibold, [data-testid="caption-live"] span.font-semibold', (els) => [...new Set(els.map((e) => e.textContent))]);
    console.log('진행자 화면 화자', speakersOnHost, '게스트 화면 화자', speakersOnGuest);
    assert.ok(speakersOnHost.length === 2, '진행자 화면에 두 사람 자막이 모두 떠야 한다');
    assert.ok(speakersOnGuest.length === 2, '게스트 화면에 두 사람 자막이 모두 떠야 한다');

    const stoppedAt = Date.now();
    await host.getByTestId('stop-take').click();
    await host.getByTestId('upload-done').waitFor({ timeout: 120_000 });

    // 녹화를 멈추면 20초 뒤 대본을 마무리(요약)하고 transcript.ready를 보낸다
    type View = { state: string; summary: string | null; segments: unknown[] };
    let view: View | null = null as View | null;
    for (let i = 0; i < 40; i++) {
      const res = await host.request.get(`${baseUrl}/api/episodes/${episode.id}/transcript?takeId=t01`);
      view = (await res.json()) as View;
      if (view?.state === 'ready' && received.length) break;
      await host.waitForTimeout(2000);
    }
    console.log(`정지 후 대본 마무리까지 ${((Date.now() - stoppedAt) / 1000).toFixed(1)}초 · state=${view?.state} · 요약 ${view?.summary ? '있음' : '없음'}`);
    if (view?.summary) console.log(view.summary);
    assert.equal(view?.state, 'ready');
    assert.equal(received.length, 1, 'transcript.ready 웹훅이 한 번 와야 한다');
    assert.equal(received[0].event, 'transcript.ready');
    assert.equal(received[0].body.transcript?.segments.length, view?.segments.length);
    receiver.close();

    await host.goto(`${baseUrl}/${episode.id}/result`);
    await host.getByTestId('transcript-panel').waitFor({ timeout: 30_000 });
    await host.screenshot({ path: join(out, 'result-transcript.png'), fullPage: true });

    const db = getDb();
    const segs = await db.query<{ participant_id: string; n: number; chars: number }>(
      'SELECT participant_id, COUNT(*) AS n, SUM(LENGTH(text)) AS chars FROM transcript_segments WHERE episode_id = ? GROUP BY participant_id',
      [episode.id],
    );
    const sessions = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM stt_sessions WHERE episode_id = ?', [episode.id]);
    console.log('저장된 문장', segs.results, '발급 세션', sessions.results[0]);
    assert.equal(segs.results.length, 2, '두 참가자의 문장이 저장돼야 한다');
    const sample = await db.query<{ start_ms: number; text: string }>(
      'SELECT start_ms, text FROM transcript_segments WHERE episode_id = ? ORDER BY start_ms LIMIT 6',
      [episode.id],
    );
    for (const r of sample.results) console.log(`  ${(r.start_ms / 1000).toFixed(1)}s ${r.text}`);
    console.log('✓ 실시간 전사 검증 통과');
  } finally {
    const errors = logs.filter((l) => /error|pageerror/i.test(l));
    if (errors.length) console.log('브라우저 오류 로그:\n' + errors.slice(0, 20).join('\n'));
    await hostBrowser.close();
    await guestBrowser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
