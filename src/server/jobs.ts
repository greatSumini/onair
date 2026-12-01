// 합치기 작업 큐 상태 머신: 멱등 등록 · 조건부 원자적 claim · lease/heartbeat · 재시도 · 완료/실패.
import type { AssembleJob, AssembleResultFile } from '@/shared/types';
import { getDb } from './db';

export const DEFAULT_LEASE_MS = 60_000;
export const MAX_JOB_ATTEMPTS = 3;

export async function enqueueAssembleJob(_input: {
  episodeId: string;
  takeId: string;
  ownerId: string;
  idempotencyKey?: string;
}): Promise<{ job: AssembleJob; created: boolean }> {
  void getDb;
  throw new Error('미구현');
}

export async function getLatestAssembleJob(_episodeId: string, _takeId: string): Promise<AssembleJob | null> {
  throw new Error('미구현');
}

export async function getAssembleJobById(_jobId: string): Promise<AssembleJob | null> {
  throw new Error('미구현');
}

export async function listRecentAssembleJobs(_limit?: number): Promise<AssembleJob[]> {
  throw new Error('미구현');
}

export async function getQueuePosition(_jobId: string): Promise<number> {
  throw new Error('미구현');
}

export async function claimNextAssembleJob(
  _workerId: string,
  _leaseMs?: number,
  _nowMs?: number,
): Promise<AssembleJob | null> {
  throw new Error('미구현');
}

export async function heartbeatAssembleJob(
  _jobId: string,
  _workerId: string,
  _leaseMs?: number,
  _progressText?: string,
  _nowMs?: number,
): Promise<boolean> {
  throw new Error('미구현');
}

export async function completeAssembleJob(
  _jobId: string,
  _workerId: string,
  _resultPrefix: string,
  _files: AssembleResultFile[],
): Promise<boolean> {
  throw new Error('미구현');
}

export async function failAssembleJob(_jobId: string, _workerId: string, _errorMessage: string): Promise<boolean> {
  throw new Error('미구현');
}
