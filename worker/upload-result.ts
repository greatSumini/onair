// 완성된 결과 폴더(사람별 mic.wav·cam.mp4·screen-NN.mp4 + manifest.json)를 스트리밍 멀티파트로 업로드하고 manifest를 마지막에 게시한다.
import type { Storage } from '@/server/storage';
import { resultFileKey, resultsPrefix } from '@/shared/keys';
import type { AssembleResultFile } from '@/shared/types';

export interface UploadResultOptions {
  storage: Storage;
  episodeId: string;
  takeId: string;
  jobId: string;
  outDir: string;
  onProgress?: (uploadedCount: number, totalCount: number, currentPath: string) => void;
}

export interface UploadResultOutput {
  resultPrefix: string;
  files: AssembleResultFile[];
}

export async function uploadAssembledResult(_options: UploadResultOptions): Promise<UploadResultOutput> {
  void resultFileKey;
  void resultsPrefix;
  throw new Error('미구현');
}
