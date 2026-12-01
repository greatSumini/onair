// Chrome File System Access API를 사용해 Presigned GET 응답 스트림을 사용자 폴더에 직접 기록한다(arrayBuffer 적재 금지).
import type { AssembleResultFile } from '@/shared/types';

export interface FolderDownloadProgress {
  completedFiles: number;
  totalFiles: number;
  currentPath: string;
  receivedBytes: number;
  totalBytes: number;
}

export function supportsDirectoryDownload(): boolean {
  throw new Error('미구현');
}

export async function saveResultFolder(
  _folderName: string,
  _files: AssembleResultFile[],
  _onProgress?: (progress: FolderDownloadProgress) => void,
): Promise<{ savedCount: number; cancelled: boolean }> {
  throw new Error('미구현');
}
