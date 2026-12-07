// 녹화 중 배경 흐림·없애기를 쓴 사람에게 cam.mp4의 배경 처리 사본을 만들어 주는 macOS 도구(background-matte.swift)를 고르고 빌드한다.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { TrackBackground, TrackMeta } from '@/shared/types';

/** 사람 폴더 안 사본 파일 이름 */
export const BACKGROUND_FILE: Record<TrackBackground, string> = { blur: 'cam-blur.mp4', hide: 'cam-nobg.mp4' };
export const BACKGROUND_LABEL: Record<TrackBackground, string> = { blur: '배경 흐림', hide: '배경 없애기' };

/** 한 사람의 카메라 트랙들 중 배경 처리를 켠 가장 늦은 트랙의 처리. 아무 트랙도 안 켰으면 null */
export function cameraBackgroundMode(metas: Pick<TrackMeta, 'startedAtMs' | 'background'>[]): TrackBackground | null {
  const used = metas.filter((m) => m.background === 'blur' || m.background === 'hide');
  if (used.length === 0) return null;
  return used.reduce((a, b) => (b.startedAtMs >= a.startedAtMs ? b : a)).background ?? null;
}

let tool: Promise<string | null> | null = null;

/**
 * 배경 처리 도구 경로. macOS(Vision)에서만 쓸 수 있고, 처음 부를 때 swiftc로 ~/Library/Caches/onair에 빌드해 둔다(소스가 바뀌면 다시 빌드).
 * macOS가 아니거나 swiftc·소스가 없으면 null — 호출하는 쪽은 사본 없이 원본만 낸다.
 */
export function ensureMatteTool(log: (line: string) => void): Promise<string | null> {
  tool ??= buildMatteTool(log).catch((error: unknown) => {
    tool = null; // 다음 작업에서 다시 빌드해 본다
    log(`배경 처리 도구를 빌드하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  });
  return tool;
}

async function buildMatteTool(log: (line: string) => void): Promise<string | null> {
  if (process.platform !== 'darwin') {
    log('macOS가 아니라 배경 처리 사본은 만들지 않습니다(원본 cam.mp4만 냅니다).');
    return null;
  }
  const source = fileURLToPath(new URL('./background-matte.swift', import.meta.url));
  if (!existsSync(source)) return null;
  const hash = createHash('sha256').update(await readFile(source)).digest('hex').slice(0, 12);
  const dir = join(homedir(), 'Library', 'Caches', 'onair');
  const bin = join(dir, `onair-matte-${hash}`);
  if (existsSync(bin)) return bin;
  await mkdir(dir, { recursive: true });
  log('배경 처리 도구를 빌드하는 중(처음 한 번, 약 15초)');
  const tmp = `${bin}.${process.pid}.tmp`;
  try {
    await promisify(execFile)('swiftc', ['-O', '-o', tmp, source], { timeout: 5 * 60_000 });
    await rename(tmp, bin);
  } finally {
    await rm(tmp, { force: true });
  }
  return bin;
}
