// CLI 단일 실행 파일 릴리스: Bun으로 플랫폼별 컴파일 → sha256 → 저장소 `cli/<버전>/` 업로드 → manifest → latest 교체.
// 사용: pnpm release:cli [--env ../podcast-room/.env.worker] [--dry] [--force]
//   --env   저장소(R2) 접속 값을 읽을 env 파일. 없으면 .env.cli → .env.local → 로컬 폴더(.data)
//   --dry   빌드와 서명 검증까지만(업로드 안 함)
//   --force 이미 올라간 버전을 덮어쓴다(기본은 거부 — 같은 버전의 내용이 바뀌면 설치본의 sha256 검증이 깨진다)
// macOS에서 돌린다(Intel mac 빌드는 ad-hoc 재서명이 필요하다).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { getStorage } from '@/server/storage';
import {
  CLI_LATEST_KEY,
  CLI_PLATFORMS,
  cliBinaryKey,
  cliFileName,
  cliManifestKey,
  type CliPlatform,
  type CliReleaseManifest,
} from '@/shared/cli-release';
import { formatBytes } from '@/shared/summary';

const BUN_VERSION = '1.4.5';
const ROOT = resolve(import.meta.dirname, '..');
const ENTRY = join(ROOT, 'packages/podroom/bin/podroom.mjs');

async function sha256Of(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(filePath), hash);
  return hash.digest('hex');
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { env: { type: 'string' }, dry: { type: 'boolean', default: false }, force: { type: 'boolean', default: false } },
  });
  const envFile = values.env ?? ['.env.cli', '.env.local'].find((f) => existsSync(f));
  if (envFile) process.loadEnvFile(envFile);

  const version = (JSON.parse(readFileSync(join(ROOT, 'packages/podroom/package.json'), 'utf8')) as { version: string }).version;
  if (!readFileSync(ENTRY, 'utf8').includes(`const VERSION = '${version}';`)) {
    throw new Error(`podroom.mjs의 VERSION이 package.json(${version})과 다릅니다`);
  }
  if (process.platform !== 'darwin') throw new Error('macOS에서 실행해 주세요(Intel mac 빌드 재서명에 codesign이 필요합니다)');

  const storage = getStorage();
  console.log(`podroom ${version} · 저장소 ${storage.kind}${values.dry ? ' · dry' : ''}`);
  if (!values.dry && !values.force && (await storage.getJson(cliManifestKey(version)))) {
    throw new Error(`${version}은 이미 배포됐습니다. packages/podroom의 버전을 올리거나 --force를 붙이세요`);
  }

  const work = await mkdtemp(join(tmpdir(), 'podroom-release-'));
  try {
    const manifest: CliReleaseManifest = { version, publishedAtMs: Date.now(), files: {} };
    for (const [platform, target] of Object.entries(CLI_PLATFORMS) as [CliPlatform, string][]) {
      const out = join(work, cliFileName(platform));
      execFileSync(
        'npx',
        ['-y', `bun@${BUN_VERSION}`, 'build', '--compile', '--minify', `--target=${target}`,
          '--define', 'process.env.PODROOM_STANDALONE="1"', ENTRY, '--outfile', out],
        { stdio: ['ignore', 'ignore', 'inherit'], cwd: work },
      );
      if (platform.startsWith('darwin')) {
        // Bun이 다른 아키텍처용으로 낸 mac 바이너리는 서명이 깨져 나온다 — 지우고 ad-hoc으로 다시 서명한다
        try {
          execFileSync('codesign', ['--verify', out], { stdio: 'ignore' });
        } catch {
          execFileSync('codesign', ['--remove-signature', out]);
          execFileSync('codesign', ['-s', '-', out], { stdio: 'ignore' });
          execFileSync('codesign', ['--verify', out]);
        }
      }
      const file = { key: cliBinaryKey(version, platform), sha256: await sha256Of(out), size: statSync(out).size };
      manifest.files[platform] = file;
      console.log(`  ${platform.padEnd(18)} ${formatBytes(file.size).padStart(8)}  ${file.sha256.slice(0, 12)}…`);
      if (!values.dry) await storage.uploadFile(out, file.key, 'application/octet-stream');
    }
    // 지금 맥에서 도는 빌드는 실제로 실행해 버전을 확인한다
    const own = join(work, cliFileName(process.arch === 'arm64' ? 'darwin-arm64' : 'darwin-x64'));
    const printed = execFileSync(own, ['--version'], { encoding: 'utf8' }).trim();
    if (printed !== version) throw new Error(`빌드한 실행 파일의 버전이 다릅니다: ${printed}`);

    if (values.dry) return console.log('dry: 업로드하지 않았습니다');
    await storage.putJson(cliManifestKey(version), manifest);
    await storage.putJson(CLI_LATEST_KEY, manifest); // 마지막: 여기서부터 설치 스크립트가 이 버전을 받는다
    console.log(`배포했습니다: ${version} (${Object.keys(manifest.files).length}개 플랫폼)`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
