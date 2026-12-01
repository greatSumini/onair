// Mac mini 상시 Media Worker 진입점: D1/SQLite 작업 큐 폴링 → pullTake → assembleTake → 멀티파트 업로드(manifest-last) → 캐시 정리.
import { assembleTake, ensureFfmpeg } from '../cli/assemble';
import { buildManifest, episodeFolderName, participantFolders } from '../cli/manifest';
import { pullTake } from '../cli/pull';
import {
  claimNextAssembleJob,
  completeAssembleJob,
  failAssembleJob,
  heartbeatAssembleJob,
} from '@/server/jobs';
import { getStorage } from '@/server/storage';
import { uploadAssembledResult } from './upload-result';

export interface WorkerOptions {
  workerId?: string;
  pollMs?: number;
  leaseMs?: number;
  workRoot?: string;
  once?: boolean;
}

export async function runWorkerOnce(_options?: WorkerOptions): Promise<boolean> {
  void assembleTake;
  void ensureFfmpeg;
  void buildManifest;
  void episodeFolderName;
  void participantFolders;
  void pullTake;
  void claimNextAssembleJob;
  void completeAssembleJob;
  void failAssembleJob;
  void heartbeatAssembleJob;
  void getStorage;
  void uploadAssembledResult;
  throw new Error('미구현');
}

export async function runWorkerLoop(_options?: WorkerOptions): Promise<void> {
  throw new Error('미구현');
}
