// 사람 없이 끝 상태를 한 번 돌린다: 가짜 카메라·마이크를 단 Chrome 여러 개로 입장 → 녹화 시작 → 정지 → 업로드 → pull → 결과 폴더 확인.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import type { EpisodeWithLinks, Manifest } from '@/shared/types';
import { runPull } from './index';

export interface SelftestOptions {
  baseUrl: string;
  adminKey: string;
  people: number;
  seconds: number;
  /** 화면 캡처·로그를 둘 폴더 */
  evidenceDir: string;
  headless: boolean;
}

const NAMES = ['바이브마피아', '게으른세무사', '조명근', '게스트4', '게스트5'];

function probeDurationMs(file: string): number {
  const result = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Math.round(Number(result.stdout.trim()) * 1000);
}

export async function runSelftest(options: SelftestOptions): Promise<void> {
  const { baseUrl, people, seconds } = options;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const evidenceDir = join(options.evidenceDir, stamp);
  await mkdir(evidenceDir, { recursive: true });
  const log = (line: string) => console.log(`[selftest] ${line}`);

  // 1. 회차 만들기
  const created = await fetch(`${baseUrl}/api/episodes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-key': options.adminKey },
    body: JSON.stringify({ name: `selftest ${stamp}` }),
  });
  if (!created.ok) throw new Error(`회차를 만들지 못했습니다 (${created.status}): ${await created.text()}`);
  const { episode, hostPath, guestPath } = (await created.json()) as EpisodeWithLinks;
  log(`회차 ${episode.id}`);

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: options.headless,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  });
  const pages: Page[] = [];
  const consoleLines: string[] = [];
  try {
    // 2. 입장 (사람마다 별도 컨텍스트 = 별도 참가자)
    for (let i = 0; i < people; i++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.on('console', (m) => consoleLines.push(`[${NAMES[i]}] ${m.type()}: ${m.text()}`));
      page.on('pageerror', (e) => consoleLines.push(`[${NAMES[i]}] pageerror: ${e.message}`));
      await page.goto(`${baseUrl}${i === 0 ? hostPath : guestPath}`);
      await page.getByTestId('display-name').fill(NAMES[i]);
      if (i === 0) await page.screenshot({ path: join(evidenceDir, '2-check.png') });
      await page.getByTestId('enter-room').click();
      await page.getByTestId('toggle-mic').waitFor({ timeout: 30_000 });
      pages.push(page);
      log(`${NAMES[i]} 입장`);
    }
    const host = pages[0];
    await host.waitForFunction((n) => document.querySelectorAll('[data-testid="peer-tile"]').length === n, people, { timeout: 30_000 });

    // 3. 녹화 시작 → 기다림 → 정지
    await host.getByTestId('start-take').click();
    for (const page of pages) await page.getByTestId('rec-indicator').waitFor({ timeout: 15_000 });
    log(`녹화 시작. ${seconds}초 기다림`);
    await host.waitForTimeout(Math.max(2000, (seconds * 1000) / 2));
    await host.screenshot({ path: join(evidenceDir, '3-room.png') });
    await pages[people - 1].screenshot({ path: join(evidenceDir, '3-room-guest.png') });
    await host.waitForTimeout(Math.max(2000, (seconds * 1000) / 2));
    await host.getByTestId('stop-take').click();
    log('녹화 정지. 업로드 기다림');

    // 4. 모든 사람의 업로드 완료
    for (const page of pages) await page.getByTestId('upload-done').waitFor({ timeout: 120_000 });
    await host.screenshot({ path: join(evidenceDir, '4-done.png') });
    await host.goto(`${baseUrl}/${episode.id}/result?t=${new URL(baseUrl + hostPath).searchParams.get('t')}`);
    await host.waitForTimeout(2500);
    await host.screenshot({ path: join(evidenceDir, '5-result.png') });
  } catch (error) {
    await Promise.all(pages.map((page, i) => page.screenshot({ path: join(evidenceDir, `fail-${i}.png`) }).catch(() => undefined)));
    await writeFile(join(evidenceDir, 'console.log'), consoleLines.join('\n'));
    throw error;
  } finally {
    await writeFile(join(evidenceDir, 'console.log'), consoleLines.join('\n'));
    await browser.close();
  }

  // 5. 받기·합치기와 결과 확인
  const outDir = await runPull({ episodeId: episode.id, outRoot: join(evidenceDir, 'out') });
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
      rows.push(`${file.path}\t${measured}ms\t어긋남 ${file.recordedSkewMs}ms${file.warnings.length ? `\t⚠ ${file.warnings.join(' / ')}` : ''}`);
      if (Math.abs(measured - manifest.durationMs) > 1500) problems.push(`${file.path}: 길이 ${measured}ms (take ${manifest.durationMs}ms)`);
      if (file.warnings.length) problems.push(`${file.path}: ${file.warnings.join(' / ')}`);
    }
  }
  const report = [
    `회차 ${episode.id} · take 길이 ${manifest.durationMs}ms · 최대 어긋남 ${manifest.maxSkewMs}ms`,
    ...rows,
    problems.length ? `문제 ${problems.length}건:\n- ${problems.join('\n- ')}` : '문제 없음',
    `증거 폴더: ${evidenceDir}`,
  ].join('\n');
  await writeFile(join(evidenceDir, 'report.txt'), report);
  console.log(`\n${report}`);
  if (problems.length) throw new Error('selftest 실패');
}
