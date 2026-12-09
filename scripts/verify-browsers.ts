// 게스트 브라우저별 끝까지 검증: 진행자는 Chrome, 게스트는 브라우저마다 바꿔 입장 → 녹화 → 업로드 → 합치기 결과에
// 게스트의 mic.wav·cam.mp4가 녹화 길이만큼 들어 있는지 본다. 지원하지 않는 환경(휴대폰·인앱)은 입장 전 안내 화면이 뜨는지만 본다.
// 사용: tsx scripts/verify-browsers.ts --url http://localhost:3299 [--guests chrome,edge,whale,safari,firefox,mobile,kakao] [--seconds 15] [--out /tmp/verify-browsers]
// 서버는 격리된 STORAGE=local · DB=sqlite · 로컬 LiveKit(pnpm livekit)으로 띄우고, 워커(pnpm worker)도 같은 env로 띄운다.
// 엔진: Chrome·Edge·웨일은 Chromium(UA만 바꿈), Safari는 Playwright WebKit, Firefox는 Playwright Firefox — `playwright-core install webkit firefox` 필요.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, firefox, webkit, type Browser, type BrowserContext, type Page } from 'playwright-core';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3299' },
    guests: { type: 'string', default: 'chrome,edge,whale,safari,firefox,mobile,kakao-ios,kakao-android,kakao-pc,opera' },
    seconds: { type: 'string', default: '15' },
    out: { type: 'string', default: '/tmp/verify-browsers' },
  },
});
const baseUrl = values.url as string;
const seconds = Number(values.seconds);
const out = values.out as string;

const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const GUESTS: Record<string, { engine: 'chromium' | 'webkit' | 'firefox'; ua?: string; mobile?: boolean; expect: 'record' | 'blocked' }> = {
  chrome: { engine: 'chromium', ua: CHROME_UA, expect: 'record' },
  edge: { engine: 'chromium', ua: `${CHROME_UA} Edg/143.0.0.0`, expect: 'record' },
  whale: { engine: 'chromium', ua: CHROME_UA.replace('Safari/537.36', 'Whale/4.35.351.12 Safari/537.36'), expect: 'record' },
  safari: { engine: 'webkit', expect: 'record' },
  firefox: { engine: 'firefox', expect: 'record' },
  mobile: {
    engine: 'chromium',
    mobile: true,
    ua: 'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    expect: 'blocked',
  },
  'kakao-pc': { engine: 'chromium', ua: `${CHROME_UA} KAKAOTALK 4.0.0`, expect: 'blocked' },
  opera: { engine: 'chromium', ua: `${CHROME_UA} OPR/120.0.0.0`, expect: 'blocked' },
  'kakao-ios': {
    engine: 'webkit',
    mobile: true,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 26.1.0',
    expect: 'blocked',
  },
  'kakao-android': {
    engine: 'chromium',
    mobile: true,
    ua: 'Mozilla/5.0 (Linux; Android 15; SM-S928N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 KAKAOTALK 26.1.0',
    expect: 'blocked',
  },
};

async function launch(engine: 'chromium' | 'webkit' | 'firefox'): Promise<Browser> {
  if (engine === 'webkit') return webkit.launch();
  if (engine === 'firefox') {
    return firefox.launch({
      firefoxUserPrefs: {
        'media.navigator.streams.fake': true,
        'media.navigator.permission.disabled': true,
        'media.autoplay.default': 0,
      },
    });
  }
  return chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  });
}

async function newContext(browser: Browser, engine: string, ua?: string, mobile?: boolean): Promise<BrowserContext> {
  return browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    userAgent: ua,
    // Firefox는 permissions의 camera·microphone을 받지 않는다(위 prefs로 허용)
    permissions: engine === 'firefox' ? [] : ['camera', 'microphone'],
    ...(mobile && engine !== 'firefox' ? { isMobile: engine === 'chromium', hasTouch: true } : {}),
  });
}

async function enter(page: Page, url: string, name: string): Promise<void> {
  await page.goto(url);
  await page.getByTestId('display-name').fill(name);
  await page.getByTestId('enter-room').click();
  await page.getByTestId('toggle-mic').waitFor({ timeout: 45_000 });
}

function probeSeconds(url: string): number {
  const raw = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', url]).toString().trim();
  return Number(raw);
}

interface Row {
  guest: string;
  ok: boolean;
  detail: string;
}

async function runRecord(name: string, host: Page, hostBrowser: Browser): Promise<Row> {
  const spec = GUESTS[name];
  // Safari는 일반 창처럼 프로필을 남겨야 브라우저 저장소(OPFS)가 열린다 — 임시 프로필은 사생활 보호 창처럼 메모리 보관으로 떨어진다
  const persistent =
    spec.engine === 'webkit'
      ? await webkit.launchPersistentContext(await mkdtemp(join(tmpdir(), 'onair-webkit-')), {
          viewport: { width: 1440, height: 900 },
          permissions: ['camera', 'microphone'],
        })
      : null;
  const guestBrowser = persistent ? null : await launch(spec.engine);
  const logs: string[] = [];
  let guest: Page | null = null;
  try {
    guest = persistent ? await persistent.newPage() : await (await newContext(guestBrowser!, spec.engine, spec.ua, spec.mobile)).newPage();
    guest.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    guest.on('console', (m) => m.type() === 'error' && logs.push(`console: ${m.text()}`));

    const stamp = `${name}-${Date.now().toString(36)}`;
    const created = await host.request.post(`${baseUrl}/api/episodes`, { data: { name: `브라우저 ${stamp}` }, headers: { origin: baseUrl } });
    assert.equal(created.status(), 200, await created.text());
    const { episode, hostPath, guestUrl } = (await created.json()) as { episode: { id: string }; hostPath: string; guestUrl: string };

    await enter(host, `${baseUrl}${hostPath}`, '진행자');
    const guestName = `게스트${name}`;
    await enter(guest, guestUrl.replace(/^https?:\/\/[^/]+/, baseUrl), guestName);
    await host.waitForFunction(() => document.querySelectorAll('[data-testid="peer-tile"]').length === 2, null, { timeout: 45_000 });

    await host.getByTestId('start-take').click();
    await host.waitForTimeout(seconds * 1000);
    await guest.screenshot({ path: join(out, `${name}-room.png`) });
    await host.getByTestId('stop-take').click();
    const degraded = await guest.getByTestId('storage-degraded-banner').count();
    await guest.getByTestId('upload-done').waitFor({ timeout: 120_000 });
    await guest.screenshot({ path: join(out, `${name}-done.png`) });
    await host.getByTestId('upload-done').waitFor({ timeout: 120_000 });

    // 자동 합치기(워커)를 기다린다
    let files: { path: string; downloadUrl?: string }[] = [];
    let state = '';
    for (let i = 0; i < 90; i++) {
      const res = await host.request.get(`${baseUrl}/api/episodes/${episode.id}/assemble?takeId=t01`);
      const body = (await res.json()) as { job: { state: string; error: string | null } | null; files: typeof files };
      state = body.job?.state ?? 'none';
      if (state === 'failed') return { guest: name, ok: false, detail: `합치기 실패: ${body.job?.error}` };
      if (state === 'succeeded') {
        files = body.files;
        break;
      }
      await host.waitForTimeout(2000);
    }
    if (state !== 'succeeded') return { guest: name, ok: false, detail: `합치기 대기 시간 초과(state=${state})` };

    const mine = files.filter((f) => f.path.includes(guestName));
    const mic = mine.find((f) => f.path.endsWith('mic.wav'));
    const cam = mine.find((f) => f.path.endsWith('cam.mp4'));
    if (!mic?.downloadUrl || !cam?.downloadUrl) {
      return { guest: name, ok: false, detail: `게스트 파일 없음: ${files.map((f) => f.path).join(', ')}` };
    }
    const fetchTo = async (url: string, file: string): Promise<number> => {
      const res = await host.request.get(url.startsWith('http') ? url : `${baseUrl}${url}`);
      assert.equal(res.status(), 200, `${file} 받기 실패 ${res.status()}`);
      await writeFile(join(out, file), await res.body());
      return probeSeconds(join(out, file));
    };
    const micSec = await fetchTo(mic.downloadUrl, `${name}-mic.wav`);
    const camSec = await fetchTo(cam.downloadUrl, `${name}-cam.mp4`);
    const ok = micSec >= seconds - 3 && camSec >= seconds - 3 && degraded === 0;
    const errors = logs.filter((l) => !/favicon|DevTools|Download the React/.test(l)).slice(0, 3);
    return {
      guest: name,
      ok,
      detail: `mic.wav ${micSec.toFixed(1)}초 · cam.mp4 ${camSec.toFixed(1)}초 · 저장소 ${degraded ? '메모리 대체(실패)' : '정상'}${errors.length ? ` · 오류 ${errors.join(' | ').slice(0, 300)}` : ''}`,
    };
  } catch (e) {
    if (guest) {
      await guest.screenshot({ path: join(out, `${name}-fail.png`) }).catch(() => undefined);
      logs.push(`화면: ${(await guest.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)}`);
    }
    return { guest: name, ok: false, detail: `${e instanceof Error ? e.message.split('\n')[0] : String(e)} · ${logs.slice(0, 3).join(' | ').slice(0, 300)}` };
  } finally {
    await (persistent ?? guestBrowser)?.close();
    void hostBrowser;
  }
}

async function runBlocked(name: string, host: Page): Promise<Row> {
  const spec = GUESTS[name];
  const browser = await launch(spec.engine);
  try {
    const page = await (await newContext(browser, spec.engine, spec.ua, spec.mobile)).newPage();
    const created = await host.request.post(`${baseUrl}/api/episodes`, { data: { name: `안내 ${name}` }, headers: { origin: baseUrl } });
    const { guestUrl } = (await created.json()) as { guestUrl: string };
    await page.goto(guestUrl.replace(/^https?:\/\/[^/]+/, baseUrl));
    const gate = page.getByTestId('browser-gate');
    await gate.waitFor({ timeout: 15_000 });
    const kind = await gate.getAttribute('data-kind');
    const enterVisible = await page.getByTestId('enter-room').count();
    await page.screenshot({ path: join(out, `${name}-gate.png`), fullPage: true });
    return { guest: name, ok: enterVisible === 0, detail: `안내 화면(${kind}) · 입장 버튼 ${enterVisible ? '보임' : '없음'}` };
  } catch (e) {
    return { guest: name, ok: false, detail: `안내 화면이 뜨지 않음: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}` };
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  await mkdir(out, { recursive: true });
  const hostBrowser = await launch('chromium');
  const host = await (await newContext(hostBrowser, 'chromium', CHROME_UA)).newPage();
  const login = await host.request.post(`${baseUrl}/api/auth/dev-login`, {
    data: { email: `browsers-${Date.now().toString(36)}@test.local`, name: '진행자', asAdmin: true, approved: true },
  });
  assert.equal(login.status(), 200, await login.text());

  const rows: Row[] = [];
  for (const name of (values.guests as string).split(',')) {
    assert.ok(GUESTS[name], `모르는 게스트 환경: ${name}`);
    const row = GUESTS[name].expect === 'record' ? await runRecord(name, host, hostBrowser) : await runBlocked(name, host);
    console.log(`${row.ok ? 'PASS' : 'FAIL'} ${row.guest}: ${row.detail}`);
    rows.push(row);
  }
  await hostBrowser.close();
  await writeFile(join(out, 'result.json'), JSON.stringify(rows, null, 2));
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
