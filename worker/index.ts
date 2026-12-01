// Mac mini 상시 Media Worker 진입점: D1/SQLite 작업 큐 폴링 → pullTake → assembleTake → 멀티파트 업로드(manifest-last) → 캐시 정리.
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { assembleTake, ensureFfmpeg } from '@/media/assemble';
import { buildManifest, episodeFolderName, participantFolders } from '@/media/manifest';
import { pullTake } from '@/media/pull';
import {
  DEFAULT_LEASE_MS,
  claimNextAssembleJob,
  completeAssembleJob,
  failAssembleJob,
  getAssembleJobById,
  heartbeatAssembleJob,
} from '@/server/jobs';
import { getStorage } from '@/server/storage';
import { dispatchAssembleFailedWebhook, dispatchAssembleSucceededWebhook } from '@/server/webhook';
import { uploadAssembledResult } from './upload-result';

export interface WorkerOptions {
  workerId?: string;
  pollMs?: number;
  leaseMs?: number;
  workRoot?: string;
  once?: boolean;
}

const DEFAULT_POLL_MS = 5_000;

function defaultWorkerId(): string {
  return `${hostname()}-${process.pid}`;
}

/** 대기 중인(또는 lease 만료된) 합치기 작업 1건을 선점해 처리한다. 처리한 작업이 있으면 true */
export async function runWorkerOnce(options: WorkerOptions = {}): Promise<boolean> {
  const workerId = options.workerId ?? defaultWorkerId();
  const leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS;
  const workRoot = resolve(options.workRoot ?? '.worker-tmp');

  const job = await claimNextAssembleJob(workerId, leaseMs);
  if (!job) return false;

  const log = (msg: string) => console.log(`[worker ${workerId}] [${job.id}] ${msg}`);
  log(`선점: episode=${job.episodeId} take=${job.takeId} attempt=${job.attempt}`);

  let progressText = '조각 확인 중';
  let heartbeatBusy = false;
  const beat = async (nextText?: string) => {
    if (nextText !== undefined) progressText = nextText;
    if (heartbeatBusy) return;
    heartbeatBusy = true;
    try {
      await heartbeatAssembleJob(job.id, workerId, leaseMs, progressText);
    } catch (error) {
      console.warn(`[worker ${workerId}] heartbeat 실패:`, error instanceof Error ? error.message : error);
    } finally {
      heartbeatBusy = false;
    }
  };

  const hbInterval = setInterval(() => {
    void beat();
  }, Math.max(5_000, Math.floor(leaseMs / 3)));

  const jobWorkDir = join(workRoot, job.id);
  const cacheDir = join(jobWorkDir, 'cache');
  const outRoot = join(jobWorkDir, 'out');
  const ffmpegWorkDir = join(jobWorkDir, 'work');

  try {
    await ensureFfmpeg();
    const storage = getStorage();

    await beat('원본 조각 받는 중');
    let lastProgressAt = 0;
    const pulled = await pullTake(storage, job.episodeId, {
      takeId: job.takeId,
      cacheDir,
      onProgress: (done, total) => {
        const now = Date.now();
        if (done === total || now - lastProgressAt > 1500) {
          lastProgressAt = now;
          void beat(`조각 받는 중 (${done}/${total})`);
        }
      },
    });

    const folders = participantFolders(pulled.participants);
    const outDir = join(outRoot, episodeFolderName(pulled.episode, pulled.take.id));
    await mkdir(outDir, { recursive: true });

    await beat('ffmpeg 합치기·싱크 맞추는 중');
    const assembled = await assembleTake(pulled, {
      outDir,
      folders,
      workDir: ffmpegWorkDir,
      onLog: (line) => {
        log(line);
        void beat(line);
      },
    });

    const manifest = buildManifest(pulled, assembled, folders);
    await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

    await beat('완성 파일 업로드 중');
    const uploaded = await uploadAssembledResult({
      storage,
      episodeId: job.episodeId,
      takeId: job.takeId,
      jobId: job.id,
      outDir,
      onProgress: (done, total, currentPath) => {
        log(`업로드 ${done}/${total}: ${currentPath}`);
        void beat(`완성 파일 업로드 중 (${done}/${total})`);
      },
    });

    const ok = await completeAssembleJob(job.id, workerId, uploaded.resultPrefix, uploaded.files);
    if (!ok) {
      log('경고: lease가 이미 다른 워커로 넘어가 완료 상태 전환을 건너뜁니다');
    } else {
      log(`완료: 파일 ${uploaded.files.length}개 → ${uploaded.resultPrefix}`);
      try {
        const completedJob = (await getAssembleJobById(job.id)) ?? {
          ...job,
          state: 'succeeded' as const,
          resultPrefix: uploaded.resultPrefix,
          files: uploaded.files,
          finishedAtMs: Date.now(),
        };
        const delivery = await dispatchAssembleSucceededWebhook({
          storage,
          job: completedJob,
          episode: pulled.episode,
          manifest,
        });
        if (delivery) {
          log(
            `완료 웹훅 전송 ${delivery.state}: status=${delivery.httpStatus ?? 'ERR'} attempts=${delivery.attempts}${
              delivery.error ? ` (${delivery.error})` : ''
            }`,
          );
        }
      } catch (webhookError) {
        log(`완료 웹훅 전송 예외(작업 완료는 유지): ${webhookError instanceof Error ? webhookError.message : webhookError}`);
      }
    }
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`실패: ${message}`);
    const updated = await failAssembleJob(job.id, workerId, message).catch(() => false);
    if (updated) {
      const failedJob = await getAssembleJobById(job.id).catch(() => null);
      if (failedJob && failedJob.state === 'failed') {
        try {
          const delivery = await dispatchAssembleFailedWebhook({
            storage: getStorage(),
            job: failedJob,
          });
          if (delivery) {
            log(
              `실패 웹훅 전송 ${delivery.state}: status=${delivery.httpStatus ?? 'ERR'} attempts=${delivery.attempts}${
                delivery.error ? ` (${delivery.error})` : ''
              }`,
            );
          }
        } catch (webhookError) {
          log(`실패 웹훅 전송 예외(무시): ${webhookError instanceof Error ? webhookError.message : webhookError}`);
        }
      }
    }
    throw error;
  } finally {
    clearInterval(hbInterval);
    // 작업이 끝나면 성공·실패와 무관하게 로컬 임시 파일/캐시를 즉시 삭제해 SSD 고갈을 막는다
    await rm(jobWorkDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function runWorkerLoop(options: WorkerOptions = {}): Promise<void> {
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const workerId = options.workerId ?? defaultWorkerId();
  let stopping = false;

  const stop = (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`[worker ${workerId}] ${signal} 수신 — 현재 작업 마무리 후 종료합니다`);
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));

  await ensureFfmpeg();
  console.log(`[worker ${workerId}] 시작 (poll=${pollMs}ms)`);

  while (!stopping) {
    try {
      const processed = await runWorkerOnce({ ...options, workerId });
      if (options.once) break;
      if (processed) continue;
    } catch (error) {
      console.error(`[worker ${workerId}] 루프 오류:`, error instanceof Error ? error.message : error);
      if (options.once) throw error;
    }
    if (stopping) break;
    await new Promise((resolveTimer) => setTimeout(resolveTimer, pollMs));
  }
}

async function main(): Promise<void> {
  for (const file of ['.env.worker', '.env.cli', '.env.local']) {
    if (existsSync(file)) {
      process.loadEnvFile(file);
      break;
    }
  }
  const { values } = parseArgs({
    options: {
      once: { type: 'boolean', default: false },
      poll: { type: 'string', default: String(DEFAULT_POLL_MS) },
      lease: { type: 'string', default: String(DEFAULT_LEASE_MS) },
      work: { type: 'string', default: '.worker-tmp' },
      'worker-id': { type: 'string' },
    },
  });
  const opts: WorkerOptions = {
    once: values.once,
    pollMs: Number(values.poll),
    leaseMs: Number(values.lease),
    workRoot: values.work,
    workerId: values['worker-id'],
  };
  if (opts.once) {
    const processed = await runWorkerOnce(opts);
    console.log(processed ? '[worker] 작업 1건 완료' : '[worker] 대기 중인 작업 없음');
  } else {
    await runWorkerLoop(opts);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
