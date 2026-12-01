// Chrome File System Access API를 사용해 Presigned GET 응답 스트림을 사용자 폴더에 직접 기록한다.
import type { AssembleResultFile } from '@/shared/types';

export interface FolderDownloadProgress {
  completedFiles: number;
  totalFiles: number;
  currentPath: string;
  receivedBytes: number;
  totalBytes: number;
}

const PROGRESS_THROTTLE_MS = 100;

export function supportsDirectoryDownload(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function sanitizeFolderName(folderName: string): string {
  const safe = folderName.replace(/[/\\:*?"<>|]/g, '_').trim();
  if (!safe || safe === '.' || safe === '..') return 'podroom-result';
  return safe;
}

function parseRelativeSegments(relPath: string): string[] {
  const segments = relPath.split('/').filter(Boolean);
  if (segments.length === 0) {
    throw new Error(`올바르지 않은 파일 경로입니다: ${relPath}`);
  }
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.includes('\\')) {
      throw new Error(`허용되지 않는 경로 세그먼트가 포함되어 있습니다: ${relPath}`);
    }
  }
  return segments;
}

export async function saveResultFolder(
  folderName: string,
  files: AssembleResultFile[],
  onProgress?: (progress: FolderDownloadProgress) => void,
): Promise<{ savedCount: number; cancelled: boolean }> {
  if (typeof window === 'undefined' || typeof window.showDirectoryPicker !== 'function') {
    throw new Error('이 브라우저는 폴더 저장을 지원하지 않습니다. Chrome 또는 Edge에서 이용해 주세요.');
  }

  let pickedDir: FileSystemDirectoryHandle;
  try {
    pickedDir = await window.showDirectoryPicker({
      id: 'podroom-results',
      mode: 'readwrite',
      startIn: 'downloads',
    });
  } catch (error) {
    if (isAbortError(error)) {
      return { savedCount: 0, cancelled: true };
    }
    throw error;
  }

  const safeFolder = sanitizeFolderName(folderName);
  const targetRoot = await pickedDir.getDirectoryHandle(safeFolder, { create: true });

  const totalFiles = files.length;
  const totalBytes = files.reduce((sum, f) => sum + Math.max(0, f.size), 0);
  let completedFiles = 0;
  let receivedBytes = 0;
  let lastEmit = 0;

  for (const file of files) {
    if (!file.downloadUrl) {
      throw new Error(`다운로드 주소가 없는 파일입니다: ${file.path}`);
    }
    const segments = parseRelativeSegments(file.path);
    const dirSegments = segments.slice(0, -1);
    const fileName = segments[segments.length - 1];

    // createWritable()을 열기 전에 fetch 응답 상태와 본문 스트림을 먼저 검증한다
    const res = await fetch(file.downloadUrl);
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new Error(`다운로드 실패 (${res.status}): ${file.path}`);
    }
    if (!res.body) {
      throw new Error(`응답 스트림이 비어 있습니다: ${file.path}`);
    }

    let writable: FileSystemWritableFileStream | null = null;
    try {
      let currentDir = targetRoot;
      for (const seg of dirSegments) {
        currentDir = await currentDir.getDirectoryHandle(seg, { create: true });
      }
      const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
      writable = await fileHandle.createWritable();

      // pipeTo()가 완료 시 close(), 실패 시 abort()를 자동 수행하므로 중복 close()를 호출하지 않는다
      const readable = onProgress
        ? res.body.pipeThrough(
            new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
              transform(chunk, controller) {
                receivedBytes += chunk.byteLength;
                controller.enqueue(chunk);
                const now = Date.now();
                if (now - lastEmit >= PROGRESS_THROTTLE_MS) {
                  lastEmit = now;
                  onProgress({
                    completedFiles,
                    totalFiles,
                    currentPath: file.path,
                    receivedBytes,
                    totalBytes,
                  });
                }
              },
            }),
          )
        : res.body;

      await readable.pipeTo(writable);
      writable = null;
    } catch (error) {
      if (writable) {
        await writable.abort().catch(() => {});
      }
      if (!res.body.locked) {
        await res.body.cancel().catch(() => {});
      }
      throw error;
    }

    completedFiles += 1;
    lastEmit = Date.now();
    onProgress?.({
      completedFiles,
      totalFiles,
      currentPath: file.path,
      receivedBytes,
      totalBytes,
    });
  }

  return { savedCount: files.length, cancelled: false };
}
