// 통화방 검증: Chrome 여러 개에 1080p 가짜 카메라를 넣고 입장시켜
//  1) 상대 카메라가 몇 p로 오는지(WebRTC getStats) — 2명이면 1080p, 3명이면 540p, 다시 2명이면 1080p
//  2) 채팅이 오가고 안 읽음 표시가 뜨는지
//  3) 녹화 중 배경 흐림·없애기를 켜고 꺼도 녹화기의 원본 카메라가 1080p 그대로 이어지는지 + 상대 화면 스크린샷
// 사용: tsx scripts/verify-room-media.ts --url http://localhost:3299 --video /tmp/cam1080.y4m --host-video /tmp/person1080.y4m --storage-dir /tmp/data --out /tmp/verify-room-media
// 영상 만들기: ffmpeg -f lavfi -i testsrc2=size=1920x1080:rate=30 -t 4 -pix_fmt yuv420p /tmp/cam1080.y4m
//  (배경 처리를 눈으로 보려면 --host-video에 사람이 나오는 1080p y4m을 넣는다)
// 서버는 격리된 STORAGE=local · DB=sqlite와 로컬 LiveKit(pnpm livekit, devkey/secret)으로 띄운다.
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright-core';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3299' },
    video: { type: 'string' },
    'host-video': { type: 'string' },
    'storage-dir': { type: 'string' },
    out: { type: 'string', default: '/tmp/verify-room-media' },
    /** 돌릴 단계(쉼표): quality,chat,bg. 기본은 전부 */
    phases: { type: 'string', default: 'quality,chat,bg' },
    /** 배경 처리(WebGL)를 실제 GPU로 돌린다 */
    gpu: { type: 'boolean', default: false },
  },
});
const phases = new Set((values.phases as string).split(','));
const baseUrl = values.url as string;
const out = values.out as string;
assert.ok(values.video, '--video(1080p y4m)가 필요하다');
assert.ok(values['storage-dir'], '--storage-dir(서버의 LOCAL_STORAGE_DIR)가 필요하다');

// 페이지가 만든 RTCPeerConnection을 모아 getStats로 영상 크기를 읽는다
const COLLECT_PCS = `
  (() => {
    const Native = window.RTCPeerConnection;
    window.__pcs = [];
    window.RTCPeerConnection = function (...args) {
      const pc = new Native(...args);
      window.__pcs.push(pc);
      return pc;
    };
    window.RTCPeerConnection.prototype = Native.prototype;
    Object.setPrototypeOf(window.RTCPeerConnection, Native);
  })();
`;

async function launch(video: string): Promise<Browser> {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${video}`,
      '--autoplay-policy=no-user-gesture-required',
      ...(values.gpu ? ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] : []),
    ],
  });
}

async function openPage(browser: Browser, name: string, logs: string[]): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.addInitScript(COLLECT_PCS);
  page.on('pageerror', (e) => logs.push(`[${name}] pageerror: ${e.message}`));
  return page;
}

async function enter(page: Page, url: string, name: string): Promise<void> {
  await page.goto(url);
  await page.getByTestId('display-name').fill(name);
  await page.getByTestId('enter-room').click();
  await page.getByTestId('toggle-mic').waitFor({ timeout: 30_000 });
}

/** 지금 프레임이 들어오고 있는 받는 영상(inbound-rtp video)의 높이. 큰 것부터 */
async function inboundHeights(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const heights: number[] = [];
    for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs) {
      if (pc.connectionState === 'closed') continue;
      (await pc.getStats()).forEach((s) => {
        if (s.type === 'inbound-rtp' && s.kind === 'video' && s.frameHeight && s.framesPerSecond > 0) heights.push(s.frameHeight as number);
      });
    }
    return heights.sort((a, b) => b - a);
  });
}

/** 내보내는 카메라 층별 높이·fps·제한 사유 */
async function outboundLayers(page: Page): Promise<{ rid: string; height: number; fps: number; limit: string }[]> {
  return page.evaluate(async () => {
    const layers: { rid: string; height: number; fps: number; limit: string }[] = [];
    for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs) {
      if (pc.connectionState === 'closed') continue;
      (await pc.getStats()).forEach((s) => {
        if (s.type === 'outbound-rtp' && s.kind === 'video') {
          layers.push({ rid: s.rid ?? '-', height: s.frameHeight ?? 0, fps: Math.round(s.framesPerSecond ?? 0), limit: s.qualityLimitationReason ?? '' });
        }
      });
    }
    return layers.sort((a, b) => b.height - a.height);
  });
}

/** 받는 영상 높이가 조건을 만족할 때까지 기다리고 걸린 초를 돌려준다. 시간 안에 안 되면 throw */
async function waitHeights(page: Page, label: string, ok: (h: number[]) => boolean, timeoutMs: number): Promise<number> {
  const started = Date.now();
  let heights: number[] = [];
  while (Date.now() - started < timeoutMs) {
    heights = await inboundHeights(page);
    if (ok(heights)) {
      const sec = (Date.now() - started) / 1000;
      console.log(`✓ ${label}: ${heights.join(', ')}p (${sec.toFixed(1)}초)`);
      return sec;
    }
    await page.waitForTimeout(1000);
  }
  throw new Error(`${label}: ${timeoutMs / 1000}초 안에 조건을 못 맞춤. 마지막 값 ${heights.join(', ')}p`);
}

async function camState(page: Page) {
  return page.evaluate(() => window.__podroomTest?.camState());
}

/** 카메라 메뉴에서 배경을 고르고 처리가 끝날 때까지 기다린 초 */
async function chooseBackground(page: Page, mode: 'off' | 'blur' | 'hide'): Promise<number> {
  const started = Date.now();
  await page.getByTestId('cam-menu').click();
  if (mode === 'blur') await page.screenshot({ path: join(out, '3-cam-menu.png') });
  await page.getByTestId(`bg-${mode}`).click();
  await page.waitForSelector(`[data-testid="bg-${mode}"][aria-checked="true"]:not([disabled])`, { timeout: 60_000 });
  const sec = (Date.now() - started) / 1000;
  await page.keyboard.press('Escape');
  return sec;
}

async function findFiles(dir: string, match: (path: string) => boolean): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isFile() && match(path)) found.push(path);
  }
  return found;
}

async function main(): Promise<void> {
  await mkdir(out, { recursive: true });
  const logs: string[] = [];
  const browsers: Browser[] = [];
  const browser = async (video: string) => {
    const b = await launch(video);
    browsers.push(b);
    return b;
  };
  try {
    const host = await openPage(await browser((values['host-video'] ?? values.video) as string), 'host', logs);
    const stamp = Date.now().toString(36);
    const login = await host.request.post(`${baseUrl}/api/auth/dev-login`, {
      data: { email: `media-${stamp}@test.local`, name: '진행자', asAdmin: true, approved: true },
    });
    assert.equal(login.status(), 200, await login.text());
    const created = await host.request.post(`${baseUrl}/api/episodes`, {
      data: { name: `영상 검증 ${stamp}` },
      headers: { origin: baseUrl },
    });
    assert.equal(created.status(), 200, await created.text());
    const { episode, hostPath, guestUrl } = (await created.json()) as { episode: { id: string }; hostPath: string; guestUrl: string };
    console.log(`회차 ${episode.id}`);
    const guestPath = guestUrl.replace(/^https?:\/\/[^/]+/, baseUrl);

    await enter(host, `${baseUrl}${hostPath}`, '진행자');
    const guest = await openPage(await browser(values.video as string), 'guest', logs);
    await enter(guest, guestPath, '게스트');

    // ── 1. 화질 ──
    if (phases.has('quality')) {
    await waitHeights(guest, '2명 — 게스트가 받는 진행자 카메라', (h) => h.length === 1 && h[0] >= 1080, 60_000);
    console.log('  진행자 송출 층', JSON.stringify(await outboundLayers(host)));
    await guest.screenshot({ path: join(out, '1-quality-2p.png') });

    const third = await openPage(await browser(values.video as string), 'third', logs);
    await enter(third, guestPath, '세번째');
    await waitHeights(guest, '3명 — 게스트가 받는 카메라 둘', (h) => h.length === 2 && h.every((x) => x <= 540), 40_000);
    await guest.screenshot({ path: join(out, '1-quality-3p.png') });

    await third.getByTestId('leave').click();
    await waitHeights(guest, '다시 2명 — 게스트가 받는 진행자 카메라', (h) => h.length === 1 && h[0] >= 1080, 60_000);
    }

    // ── 2. 채팅 ──
    if (phases.has('chat')) {
    await host.getByTestId('toggle-chat').click();
    await host.getByTestId('chat-input').fill('오늘 대본 링크 https://onair.so/docs');
    await host.getByTestId('chat-input').press('Enter');
    await guest.waitForSelector('[data-testid="chat-unread"]:has-text("1")', { timeout: 10_000 });
    console.log('✓ 채팅: 게스트에게 안 읽음 1 표시');
    await guest.screenshot({ path: join(out, '2-chat-unread.png') });
    await guest.getByTestId('toggle-chat').click();
    await guest.waitForSelector('[data-testid="chat-message"]:has-text("오늘 대본 링크")', { timeout: 5_000 });
    assert.equal(await guest.getByTestId('chat-unread').count(), 0, '열면 안 읽음 표시가 사라진다');
    await guest.getByTestId('chat-input').fill('확인했어요!');
    await guest.getByTestId('chat-input').press('Enter');
    await host.waitForSelector('[data-testid="chat-message"]:has-text("확인했어요")', { timeout: 10_000 });
    assert.equal(await host.getByTestId('chat-message').count(), 2);
    console.log('✓ 채팅: 양쪽에 두 줄씩 보임');
    await host.screenshot({ path: join(out, '2-chat-host.png') });
    await host.getByTestId('toggle-chat').click();
    await guest.getByTestId('toggle-chat').click();
    }

    // ── 3. 녹화 중 배경 ──
    if (phases.has('bg')) {
    await host.getByTestId('start-take').click();
    await host.waitForTimeout(4000);
    console.log('  배경 끔 — 진행자 송출', JSON.stringify(await outboundLayers(host)), '원본', JSON.stringify(await camState(host)));

    for (const mode of ['blur', 'hide'] as const) {
      const sec = await chooseBackground(host, mode);
      await host.waitForTimeout(5000);
      const state = await camState(host);
      console.log(`✓ 배경 ${mode} 켜는 데 ${sec.toFixed(1)}초 — 진행자 송출`, JSON.stringify(await outboundLayers(host)), '원본', JSON.stringify(state));
      assert.equal(state?.readyState, 'live', '배경 처리 중에도 원본 카메라는 살아 있어야 한다');
      assert.equal(state?.height, 1080, '원본 카메라는 1080p 그대로');
      await guest.screenshot({ path: join(out, `3-bg-${mode}-guest-view.png`) });
      await host.screenshot({ path: join(out, `3-bg-${mode}-host-view.png`) });
    }
    await chooseBackground(host, 'off');
    await host.waitForTimeout(3000);
    const after = await camState(host);
    assert.equal(after?.readyState, 'live', '배경을 끈 뒤에도 원본 카메라는 살아 있어야 한다');
    console.log('✓ 배경 끔 — 원본', JSON.stringify(after));
    await guest.screenshot({ path: join(out, '3-bg-off-guest-view.png') });

    await host.getByTestId('stop-take').click();
    await host.getByTestId('upload-done').waitFor({ timeout: 120_000 });

    // 녹화된 진행자 카메라 메타: 1080p, 조각이 끊기지 않고 이어졌는지
    const metas = await findFiles(values['storage-dir'] as string, (p) => p.includes(episode.id) && /\/cam[^/]*\/meta\.json$/.test(p));
    console.log('  카메라 메타 파일', metas.map((m) => m.replace(values['storage-dir'] as string, '')));
    const parsed = await Promise.all(metas.map(async (m) => JSON.parse(await readFile(m, 'utf8')) as { participantId: string; width: number; height: number; chunkCount: number; startedAtMs: number; endedAtMs: number; background?: string }));
    for (const meta of parsed) {
      console.log(`  녹화 카메라 ${meta.participantId}: ${meta.width}x${meta.height}, 조각 ${meta.chunkCount}개, ${((meta.endedAtMs - meta.startedAtMs) / 1000).toFixed(1)}초, 배경 ${meta.background ?? '안 씀'}`);
    }
    assert.ok(parsed.length >= 1, '카메라 녹화 메타가 있어야 한다');
    assert.ok(parsed.every((m) => m.height === 1080), '녹화 카메라는 모두 1080p');
    // 진행자는 흐림 → 없애기 → 끔 순서로 바꿨다. 합치기가 마지막으로 켠 '없애기'로 사본을 만들도록 meta에 남아야 한다
    assert.equal(parsed.find((m) => m.participantId.startsWith('h_'))?.background, 'hide');
    assert.equal(parsed.find((m) => m.participantId.startsWith('g_'))?.background, undefined);
    }
    console.log(`\n스크린샷: ${out}`);
  } finally {
    if (logs.length) console.log(logs.join('\n'));
    await Promise.all(browsers.map((b) => b.close()));
  }
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
