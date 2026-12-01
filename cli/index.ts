// CLI 진입점: pull(받기·합치기) · clean(저장소 정리) · list(회차 목록) · selftest(자동 시험). `pnpm cli <명령>`
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { assembleTake, ensureFfmpeg } from '@/media/assemble';
import { buildManifest, episodeFolderName, participantFolders } from '@/media/manifest';
import { pullTake } from '@/media/pull';
import { listEpisodes } from '@/server/episodes';
import { getStorage } from '@/server/storage';
import { formatBytes, formatDuration } from '@/shared/summary';
import { planClean, runClean } from './clean';

export interface RunPullOptions {
  episodeId: string;
  takeId?: string;
  /** 결과 폴더를 만들 곳. 기본 ./out-episodes */
  outRoot: string;
}

/** 받기 → 합치기 → manifest.json. 결과 폴더 경로를 돌려준다 */
export async function runPull(options: RunPullOptions): Promise<string> {
  await ensureFfmpeg();
  const storage = getStorage();
  const outRoot = resolve(options.outRoot);
  let lastShown = 0;
  const pulled = await pullTake(storage, options.episodeId, {
    takeId: options.takeId,
    cacheDir: join(outRoot, '.cache'),
    onProgress: (done, total) => {
      if (done === total || Date.now() - lastShown > 1000) {
        lastShown = Date.now();
        process.stdout.write(`\r조각 받는 중 ${done}/${total}`);
      }
    },
  });
  process.stdout.write('\n');
  for (const warning of pulled.warnings) console.log(`주의: ${warning}`);

  const folders = participantFolders(pulled.participants);
  const outDir = join(outRoot, episodeFolderName(pulled.episode, pulled.take.id));
  await mkdir(outDir, { recursive: true });
  const files = await assembleTake(pulled, {
    outDir,
    folders,
    workDir: join(outRoot, '.cache', pulled.episode.id, pulled.take.id, '_work'),
    onLog: (line) => console.log(line),
  });
  const manifest = buildManifest(pulled, files, folders);
  await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  console.log(`\n${pulled.episode.name} · ${pulled.take.id} · 길이 ${formatDuration(manifest.durationMs)} · 최대 어긋남 ${manifest.maxSkewMs}ms`);
  for (const person of manifest.participants) {
    for (const file of person.files) {
      const flag = file.warnings.length ? `  ⚠ ${file.warnings.join(' / ')}` : '';
      console.log(`  ${file.path}  ${formatDuration(file.durationMs)}  시작 +${file.startOffsetMs}ms${flag}`);
    }
  }
  console.log(`\n결과 폴더: ${outDir}`);
  return outDir;
}

const HELP = `사용법
  pnpm cli list                              회차 목록
  pnpm cli pull <회차 id> [--take t01] [--out 폴더]   조각을 받아 결과 폴더를 만든다
  pnpm cli clean <회차 id> [--yes] [--all]    저장소의 조각을 지운다(--yes 없으면 목록만)
  pnpm cli selftest [--url 주소] [--people 3] [--seconds 20] [--scenario default|device-loss] [--admin-key 키] [--headed]

저장소 설정은 .env.cli(없으면 .env.local)에서 읽는다. 없으면 로컬 폴더(.data)를 쓴다.`;

async function main(): Promise<void> {
  for (const file of ['.env.cli', '.env.local']) {
    if (existsSync(file)) {
      process.loadEnvFile(file);
      break;
    }
  }
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      take: { type: 'string' },
      out: { type: 'string', default: 'out-episodes' },
      yes: { type: 'boolean', default: false },
      all: { type: 'boolean', default: false },
      url: { type: 'string', default: 'http://localhost:3210' },
      people: { type: 'string', default: '3' },
      seconds: { type: 'string', default: '20' },
      scenario: { type: 'string', default: 'default' },
      'admin-key': { type: 'string', default: process.env.ADMIN_KEY ?? 'dev' },
      headed: { type: 'boolean', default: false },
    },
  });
  const [command, episodeId] = positionals;

  if (command === 'list') {
    const episodes = await listEpisodes(getStorage());
    for (const e of episodes) console.log(`${e.id}  take ${e.takes.length}개  ${e.name}`);
    if (!episodes.length) console.log('회차가 없습니다');
  } else if (command === 'pull' && episodeId) {
    await runPull({ episodeId, takeId: values.take, outRoot: values.out });
  } else if (command === 'clean' && episodeId) {
    const storage = getStorage();
    const plan = await planClean(storage, episodeId, !values.all);
    console.log(`${storage.kind} 저장소 · 회차 ${episodeId} · 객체 ${plan.keys.length}개 · ${formatBytes(plan.totalBytes)}`);
    if (!values.yes) console.log('지우려면 --yes를 붙여 다시 실행하세요. (받은 결과 폴더는 지우지 않습니다)');
    else console.log(`${await runClean(storage, plan)}개를 지웠습니다`);
  } else if (command === 'selftest') {
    const scenario = values.scenario;
    if (scenario !== 'default' && scenario !== 'device-loss') {
      throw new Error(`지원하지 않는 scenario입니다: ${scenario} (default | device-loss)`);
    }
    const { runSelftest } = await import('./selftest');
    await runSelftest({
      baseUrl: values.url,
      adminKey: values['admin-key'],
      people: scenario === 'device-loss' ? Math.min(Number(values.people), 2) : Number(values.people),
      seconds: Number(values.seconds),
      scenario,
      evidenceDir: resolve('.selftest'),
      headless: !values.headed,
    });
  } else {
    console.log(HELP);
    if (command) process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
