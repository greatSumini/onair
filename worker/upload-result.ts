// 완성된 결과 폴더(사람별 mic.wav·cam.mp4·screen-NN.mp4 + manifest.json)를 스트리밍 멀티파트로 업로드하고 manifest를 마지막에 게시한다.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { contentTypeOf, type Storage } from '@/server/storage';
import { resultFileKey, resultsPrefix } from '@/shared/keys';
import type { AssembleResultFile } from '@/shared/types';

export interface UploadResultOptions {
  storage: Storage;
  episodeId: string;
  takeId: string;
  jobId: string;
  outDir: string;
  signal?: AbortSignal;
  onProgress?: (uploadedCount: number, totalCount: number, currentPath: string) => void;
}

export interface UploadResultOutput {
  resultPrefix: string;
  files: AssembleResultFile[];
}

interface CollectedFile {
  relPath: string;
  fullPath: string;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  throw signal.reason instanceof Error ? signal.reason : new Error(`업로드가 중단되었습니다 (${String(signal.reason ?? 'aborted')})`);
}

async function collectFiles(root: string, dir: string, out: CollectedFile[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(root, fullPath, out);
    } else if (entry.isFile()) {
      const relPath = relative(root, fullPath).split(sep).join('/');
      out.push({ relPath, fullPath });
    }
  }
}

/** 대용량 파일을 메모리에 올리지 않고 스트림으로 SHA-256 해시를 계산한다 */
async function sha256File(filePath: string, signal?: AbortSignal): Promise<string> {
  throwIfAborted(signal);
  const hash = createHash('sha256');
  const stream = createReadStream(filePath);
  try {
    for await (const chunk of stream) {
      throwIfAborted(signal);
      hash.update(chunk as Uint8Array);
    }
    return hash.digest('hex');
  } finally {
    if (!stream.destroyed) stream.destroy();
  }
}

/** manifest-last publish 규칙: 다른 모든 파일이 올라가고 검증된 뒤에 manifest.json을 맨 마지막에 올린다 */
function compareManifestLast(a: CollectedFile, b: CollectedFile): number {
  const aIsManifest = a.relPath === 'manifest.json' ? 1 : 0;
  const bIsManifest = b.relPath === 'manifest.json' ? 1 : 0;
  if (aIsManifest !== bIsManifest) return aIsManifest - bIsManifest;
  return a.relPath.localeCompare(b.relPath);
}

export async function uploadAssembledResult(options: UploadResultOptions): Promise<UploadResultOutput> {
  const { storage, episodeId, takeId, jobId, outDir, signal, onProgress } = options;
  throwIfAborted(signal);
  const root = resolve(outDir);
  const collected: CollectedFile[] = [];
  await collectFiles(root, root, collected);

  const ordered = collected.sort(compareManifestLast);
  const files: AssembleResultFile[] = [];

  for (let i = 0; i < ordered.length; i += 1) {
    throwIfAborted(signal);
    const { relPath, fullPath } = ordered[i];
    const sha256 = await sha256File(fullPath, signal);
    const contentType = contentTypeOf(relPath);
    const key = resultFileKey(episodeId, takeId, jobId, relPath);
    const size = await storage.uploadFile(fullPath, key, contentType, { signal });
    throwIfAborted(signal);
    const head = await storage.head(key);
    if (!head || head.size !== size) {
      throw new Error(
        `업로드 검증 실패 (${relPath}): 원격 크기(${head ? head.size : '없음'})가 로컬 크기(${size})와 다릅니다`,
      );
    }
    files.push({ path: relPath, key, size, sha256 });
    onProgress?.(i + 1, ordered.length, relPath);
  }

  return {
    resultPrefix: resultsPrefix(episodeId, takeId, jobId),
    files,
  };
}
