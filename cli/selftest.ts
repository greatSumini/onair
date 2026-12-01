// SaaS 오픈베타 + Mac mini 워커 전체 끝 상태 자동 검증:
// 랜딩(/) → 로그인(dev-login) → 베타 신청 → /admin 승인 → /dashboard 회차 생성 → 진행자(세션)+게스트(무로그인 링크) Chrome 3인 녹화 → 업로드 → [결과 만들기] → worker --once → 웹 다운로드 200 OK + 캡처 증거.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { getStorage } from '@/server/storage';
import { episodePrefix } from '@/shared/keys';
import { formatBytes } from '@/shared/summary';
import type { DevLoginResponse, Manifest } from '@/shared/types';
import { runWorkerOnce } from '../worker/index';
import { runPull } from './index';

export interface SelftestOptions {
  baseUrl: string;
  adminKey: string;
  people: number;
  seconds: number;
  scenario?: 'default' | 'device-loss';
  /** 화면 캡처·로그를 둘 폴더 */
  evidenceDir: string;
  headless: boolean;
}

const NAMES = ['바이브마피아', '게으른세무사', '조명근', '게스트4', '게스트5'];

function probeDurationMs(file: string): number {
  const result = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
    encoding: 'utf8',
  });
  return Math.round(Number(result.stdout.trim()) * 1000);
}

export async function runSelftest(options: SelftestOptions): Promise<void> {
  const { baseUrl, people, seconds } = options;
  const scenario = options.scenario ?? 'default';
  const stamp = `${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}-${scenario}`;
  const evidenceDir = join(options.evidenceDir, stamp);
  await mkdir(evidenceDir, { recursive: true });
  const log = (line: string) => console.log(`[selftest:${scenario}] ${line}`);

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: options.headless,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const pages: Page[] = [];
  const consoleLines: string[] = [];
  let episodeId = '';
  let downloadedFilesCount = 0;

  try {
    // 1. 진행자 컨텍스트: 랜딩 캡처 → dev-login(pending) → 베타 신청서 제출
    const hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const host = await hostContext.newPage();
    host.on('console', (m) => consoleLines.push(`[${NAMES[0]}] ${m.type()}: ${m.text()}`));
    host.on('pageerror', (e) => consoleLines.push(`[${NAMES[0]}] pageerror: ${e.message}`));

    await host.goto(`${baseUrl}/`);
    await host.getByTestId('google-login-cta').waitFor({ timeout: 15_000 });
    await host.screenshot({ path: join(evidenceDir, '1-landing.png') });
    log('랜딩페이지 확인');

    const hostEmail = `host-${stamp}@test.local`;
    const devLoginRes = await host.request.post(`${baseUrl}/api/auth/dev-login`, {
      data: { email: hostEmail, name: NAMES[0] },
    });
    if (!devLoginRes.ok()) throw new Error(`진행자 dev-login 실패 (${devLoginRes.status()}): ${await devLoginRes.text()}`);
    const { user: hostUser } = (await devLoginRes.json()) as DevLoginResponse;

    await host.goto(`${baseUrl}/dashboard`);
    await host.getByTestId('beta-channel').waitFor({ timeout: 15_000 });
    await host.getByTestId('beta-channel').fill(`AI 해자를 찾아서 (${stamp})`);
    await host.getByTestId('beta-people').selectOption('3');
    await host.getByTestId('beta-note').fill('오픈베타 자동 검증 신청서입니다.');
    await host.getByTestId('beta-submit').click();
    await host.getByTestId('beta-pending').waitFor({ timeout: 15_000 });
    await host.screenshot({ path: join(evidenceDir, '2-beta-pending.png') });
    log(`베타 신청 제출 완료 (${hostUser.id})`);

    // 2. 운영자 컨텍스트: /admin에서 승인
    const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminContext.newPage();
    const adminLoginRes = await adminPage.request.post(`${baseUrl}/api/auth/dev-login`, {
      data: { email: 'admin@podroom.local', name: '운영자', asAdmin: true },
    });
    if (!adminLoginRes.ok()) throw new Error(`운영자 dev-login 실패 (${adminLoginRes.status()})`);

    await adminPage.goto(`${baseUrl}/admin`);
    const approveBtn = adminPage.getByTestId(`approve-${hostUser.id}`);
    await approveBtn.waitFor({ timeout: 15_000 });
    await adminPage.screenshot({ path: join(evidenceDir, '3-admin.png') });
    await approveBtn.click();
    await adminPage.waitForTimeout(600);
    await adminContext.close();
    log('어드민 승인 완료');

    // 3. 승인된 진행자: /dashboard에서 회차 생성 → 진행자 입장 + 게스트 초대 링크 획득
    await host.goto(`${baseUrl}/dashboard`);
    await host.getByTestId('episode-name').waitFor({ timeout: 15_000 });
    await host.getByTestId('episode-name').fill(`selftest ${stamp}`);
    await host.getByTestId('create-episode').click();
    await host.getByTestId('guest-link').waitFor({ timeout: 15_000 });
    await host.screenshot({ path: join(evidenceDir, '4-dashboard.png') });

    const guestUrl = (await host.getByTestId('guest-link').textContent())?.trim() ?? '';
    const hostHref = (await host.getByTestId('host-link').getAttribute('href')) ?? '';
    if (!guestUrl || !hostHref) throw new Error('생성된 회차 링크를 읽지 못했습니다');
    episodeId = hostHref.replace(/^\//, '').split('?')[0];
    log(`회차 생성: ${episodeId}`);

    // 4. 진행자(세션, 토큰 없음) + 게스트(무로그인 초대 링크) 입장
    await host.goto(`${baseUrl}${hostHref}`);
    await host.getByTestId('display-name').fill(NAMES[0]);
    await host.screenshot({ path: join(evidenceDir, '5-check.png') });
    await host.getByTestId('enter-room').click();
    await host.getByTestId('toggle-mic').waitFor({ timeout: 30_000 });
    pages.push(host);
    log(`${NAMES[0]} (진행자 세션) 입장`);

    for (let i = 1; i < people; i++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.on('console', (m) => consoleLines.push(`[${NAMES[i]}] ${m.type()}: ${m.text()}`));
      page.on('pageerror', (e) => consoleLines.push(`[${NAMES[i]}] pageerror: ${e.message}`));
      await page.goto(guestUrl);
      await page.getByTestId('display-name').fill(NAMES[i]);
      await page.getByTestId('enter-room').click();
      await page.getByTestId('toggle-mic').waitFor({ timeout: 30_000 });
      pages.push(page);
      log(`${NAMES[i]} (게스트 링크) 입장`);
    }

    await host.waitForFunction(
      (n) => document.querySelectorAll('[data-testid="peer-tile"]').length === n,
      people,
      { timeout: 30_000 },
    );

    // 5. 녹화 시작 → 기다림(또는 장치 끊김 재현) → 정지 → 전원 업로드 완료
    await host.getByTestId('start-take').click();
    for (const page of pages) await page.getByTestId('rec-indicator').waitFor({ timeout: 15_000 });
    if (scenario === 'device-loss') {
      log('녹화 시작. 6초 후 진행자 마이크 끊김 재현');
      await host.waitForTimeout(6_000);
      const ended = await host.evaluate(() => {
        if (!window.__podroomTest) throw new Error('window.__podroomTest 훅이 등록되지 않았습니다');
        return window.__podroomTest.endTrack('mic');
      });
      if (ended.readyState !== 'ended') {
        throw new Error(`endTrack 이후 readyState가 ended가 아닙니다: ${ended.readyState}`);
      }
      await host.getByTestId('lost-track-banner').waitFor({ timeout: 10_000 });
      await host.screenshot({ path: join(evidenceDir, '6-device-lost.png') });
      log(`마이크 끊김 감지 확인 (readyState=${ended.readyState}, deviceId=${ended.deviceId ?? 'none'})`);

      await host.getByTestId('open-device-settings-from-banner').click();
      await host.getByTestId('reconnect-mic').waitFor({ timeout: 10_000 });
      await host.getByTestId('reconnect-mic').click();
      await host.getByTestId('lost-track-banner').waitFor({ state: 'hidden', timeout: 15_000 });
      await host.keyboard.press('Escape');
      log('같은 마이크 재연결 성공 → 6초 추가 녹화');
      await host.waitForTimeout(6_000);
      await host.screenshot({ path: join(evidenceDir, '6-device-reconnected.png') });
    } else {
      log(`녹화 시작. ${seconds}초 기다림`);
      await host.waitForTimeout(Math.max(2000, (seconds * 1000) / 2));
      await host.screenshot({ path: join(evidenceDir, '6-room.png') });
      await pages[people - 1].screenshot({ path: join(evidenceDir, '6-room-guest.png') });
      await host.waitForTimeout(Math.max(2000, (seconds * 1000) / 2));
    }
    await host.getByTestId('stop-take').click();
    log('녹화 정지. 업로드 기다림');

    for (const page of pages) await page.getByTestId('upload-done').waitFor({ timeout: 120_000 });
    await host.screenshot({ path: join(evidenceDir, '7-done.png') });

    // 6. 결과 화면에서 [결과 만들기] → Mac mini 워커 1건 처리 → 웹 다운로드 검증
    await host.goto(`${baseUrl}/${episodeId}/result`);
    await host.getByTestId('request-assemble').waitFor({ timeout: 20_000 });
    await host.getByTestId('request-assemble').click();
    await host.getByTestId('assemble-status').waitFor({ timeout: 15_000 });
    log('합치기 작업 등록 완료 → Mac mini 워커 실행');

    const processed = await runWorkerOnce({ workerId: 'selftest-worker', workRoot: join(evidenceDir, 'worker-tmp') });
    if (!processed) throw new Error('워커가 대기 중인 합치기 작업을 선점하지 못했습니다');

    await host.getByTestId('assemble-done').waitFor({ timeout: 20_000 });
    await host.getByTestId('reassemble').waitFor({ timeout: 10_000 });
    await host.screenshot({ path: join(evidenceDir, '8-result.png') });

    const links = await host.getByTestId('result-file-link').evaluateAll((els) =>
      els.map((el) => ({ href: el.getAttribute('href') ?? '', download: el.getAttribute('download') ?? '' })),
    );
    if (links.length === 0) throw new Error('결과 화면에 다운로드 링크가 없습니다');
    let manifestFromWeb: Manifest | null = null;
    for (const link of links) {
      const fullUrl = link.href.startsWith('http') ? link.href : `${baseUrl}${link.href}`;
      const res = await host.request.get(fullUrl);
      if (!res.ok()) throw new Error(`완성 파일 다운로드 실패 (${res.status()}): ${link.href}`);
      const buf = await res.body();
      if (buf.byteLength === 0) throw new Error(`완성 파일 크기가 0바이트입니다: ${link.href}`);
      if (link.download === 'manifest.json') {
        manifestFromWeb = JSON.parse(buf.toString('utf8')) as Manifest;
      }
      downloadedFilesCount += 1;
    }
    if (!manifestFromWeb) throw new Error('웹 완성 파일 목록에 manifest.json이 없습니다');
    if (scenario === 'device-loss') {
      const hostPerson = manifestFromWeb.participants.find((p) => p.role === 'host');
      const hostMic = hostPerson?.files.find((f) => f.kind === 'mic');
      if (!hostMic || !hostMic.sourceTrackIds.includes('mic-01') || !hostMic.sourceTrackIds.includes('mic-02')) {
        throw new Error(
          `device-loss manifest 검증 실패: host mic sourceTrackIds=${JSON.stringify(hostMic?.sourceTrackIds ?? null)}`,
        );
      }
      log(`device-loss 다중 구간 합치기 확인: ${hostMic.sourceTrackIds.join(', ')}`);
    }
    log(`웹 완성 파일 ${downloadedFilesCount}개 다운로드 200 OK 확인`);
  } catch (error) {
    await Promise.all(
      pages.map((page, i) => page.screenshot({ path: join(evidenceDir, `fail-${i}.png`) }).catch(() => undefined)),
    );
    await writeFile(join(evidenceDir, 'console.log'), consoleLines.join('\n'));
    throw error;
  } finally {
    await writeFile(join(evidenceDir, 'console.log'), consoleLines.join('\n'));
    await browser.close();
  }

  // 7. 저장소 최대 조각 크기 기록 + 기존 CLI fallback(pull) 호환성 검증
  const storedObjects = await getStorage().list(episodePrefix(episodeId));
  const chunkSizes = storedObjects.filter((o) => o.key.endsWith('.bin')).map((o) => o.size);
  const maxChunkBytes = chunkSizes.length ? Math.max(...chunkSizes) : 0;
  log(`원본 조각 ${chunkSizes.length}개 · 최대 조각 크기 ${formatBytes(maxChunkBytes)} (${maxChunkBytes}B)`);

  const outDir = await runPull({ episodeId, outRoot: join(evidenceDir, 'out') });
  const manifest = JSON.parse(await readFile(join(outDir, 'manifest.json'), 'utf8')) as Manifest;
  const problems: string[] = [];
  if (manifest.participants.length !== people) problems.push(`참가자 ${manifest.participants.length}명 (기대 ${people})`);
  const rows: string[] = [];
  for (const person of manifest.participants) {
    for (const kind of ['mic', 'cam'] as const) {
      const file = person.files.find((f) => f.kind === kind);
      if (!file) {
        problems.push(`${person.displayName}: ${kind} 파일 없음`);
        continue;
      }
      const full = join(outDir, file.path);
      if (!existsSync(full)) {
        problems.push(`${file.path}: 파일이 없음`);
        continue;
      }
      const measured = probeDurationMs(full);
      rows.push(
        `${file.path}\t${measured}ms\t어긋남 ${file.recordedSkewMs}ms${file.warnings.length ? `\t⚠ ${file.warnings.join(' / ')}` : ''}`,
      );
      if (Math.abs(measured - manifest.durationMs) > 1500) {
        problems.push(`${file.path}: 길이 ${measured}ms (take ${manifest.durationMs}ms)`);
      }
      if (file.warnings.length) problems.push(`${file.path}: ${file.warnings.join(' / ')}`);
    }
  }
  const report = [
    `[${scenario}] 회차 ${episodeId} · take 길이 ${manifest.durationMs}ms · 최대 어긋남 ${manifest.maxSkewMs}ms · 최대 조각 ${formatBytes(maxChunkBytes)} · 웹 완성 파일 ${downloadedFilesCount}개 200 OK`,
    ...rows,
    problems.length ? `문제 ${problems.length}건:\n- ${problems.join('\n- ')}` : '문제 없음',
    `증거 폴더: ${evidenceDir}`,
  ].join('\n');
  await writeFile(join(evidenceDir, 'report.txt'), report);
  console.log(`\n${report}`);
  if (problems.length) throw new Error('selftest 실패');
}
