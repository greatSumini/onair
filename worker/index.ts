// Mac mini 상시 Media Worker 진입점: 자동 합치기 점검 · D1/SQLite 작업 큐 폴링 → pullTake → assembleTake → 멀티파트 업로드(manifest-last) → 캐시 정리.
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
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
  listActiveAssembleJobIds,
  requeueAssembleJobOnShutdown,
} from '@/server/jobs';
import { processAutoAssemblePending } from '@/server/auto-assemble';
import { getStorage } from '@/server/storage';
import { dispatchAssembleFailedWebhook, dispatchAssembleSucceededWebhook } from '@/server/webhook';
import { captureFatal, captureJobFailure, createLoopErrorReporter, initWorkerSentry, sendTestEvent } from './sentry';
import { writeTranscriptFiles } from './transcript-files';
import { uploadAssembledResult } from './upload-result';

export interface WorkerOptions {
  workerId?: string;
  pollMs?: number;
  leaseMs?: number;
  workRoot?: string;
  once?: boolean;
  signal?: AbortSignal;
}

const DEFAULT_POLL_MS = 5_000;
/** 녹화 정지 후 업로드 완료를 확인해 자동 합치기를 넣는 주기 */
const AUTO_ASSEMBLE_CHECK_MS = 15_000;

function defaultWorkerId(): string {
  return `${hostname()}-${process.pid}`;
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolveTimer) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolveTimer();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolveTimer();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** 워커 시작 시 활성 lease가 없는 .worker-tmp/* 임시 작업 폴더만 안전하게 정리한다 */
export async function cleanupStaleWorkDirs(workRoot: string): Promise<number> {
  const root = resolve(workRoot);
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return 0;
  }
  if (entries.length === 0) return 0;
  const activeIds = new Set(await listActiveAssembleJobIds());
  let removed = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (activeIds.has(entry.name)) continue;
    await rm(join(root, entry.name), { recursive: true, force: true }).catch(() => undefined);
    removed += 1;
  }
  return removed;
}

/** 대기 중인(또는 lease 만료된) 합치기 작업 1건을 선점해 처리한다. 처리한 작업이 있으면 true */
export async function runWorkerOnce(options: WorkerOptions = {}): Promise<boolean> {
  if (options.signal?.aborted) return false;
  const workerId = options.workerId ?? defaultWorkerId();
  const leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS;
  const workRoot = resolve(options.workRoot ?? '.worker-tmp');

  const job = await claimNextAssembleJob(workerId, leaseMs);
  if (!job) return false;

  const log = (msg: string) => console.log(`[worker ${workerId}] [${job.id}] ${msg}`);
  log(`선점: episode=${job.episodeId} take=${job.takeId} attempt=${job.attempt}`);

  const jobAbort = new AbortController();
  let shutdownAborted = false;
  let leaseLost = false;

  const onExternalAbort = () => {
    shutdownAborted = true;
    jobAbort.abort(new Error('SIGTERM'));
  };
  if (options.signal) {
    if (options.signal.aborted) {
      onExternalAbort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let progressText = '조각 확인 중';
  let heartbeatBusy = false;
  const beat = async (nextText?: string) => {
    if (nextText !== undefined) progressText = nextText;
    if (heartbeatBusy || jobAbort.signal.aborted) return;
    heartbeatBusy = true;
    try {
      const ok = await heartbeatAssembleJob(job.id, workerId, leaseMs, progressText);
      if (!ok) {
        leaseLost = true;
        log('경고: lease가 만료되었거나 다른 워커로 넘어가 작업을 중단합니다');
        jobAbort.abort(new Error('lease lost'));
      }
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
    if (jobAbort.signal.aborted) throw jobAbort.signal.reason ?? new Error('작업이 중단되었습니다');
    await ensureFfmpeg();
    const storage = getStorage();

    await beat('원본 조각 받는 중');
    let lastProgressAt = 0;
    const pulled = await pullTake(storage, job.episodeId, {
      takeId: job.takeId,
      cacheDir,
      signal: jobAbort.signal,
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
      signal: jobAbort.signal,
      onLog: (line) => {
        log(line);
        void beat(line);
      },
    });

    if (jobAbort.signal.aborted) throw jobAbort.signal.reason ?? new Error('작업이 중단되었습니다');
    const manifest = buildManifest(pulled, assembled, folders);
    await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    await writeTranscriptFiles(outDir, job.episodeId, job.takeId, pulled.episode.name, log);

    await beat('완성 파일 업로드 중');
    const uploaded = await uploadAssembledResult({
      storage,
      episodeId: job.episodeId,
      takeId: job.takeId,
      jobId: job.id,
      outDir,
      signal: jobAbort.signal,
      onProgress: (done, total, currentPath) => {
        log(`업로드 ${done}/${total}: ${currentPath}`);
        void beat(`완성 파일 업로드 중 (${done}/${total})`);
      },
    });

    if (jobAbort.signal.aborted) throw jobAbort.signal.reason ?? new Error('작업이 중단되었습니다');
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
    if (shutdownAborted) {
      log('종료 신호로 작업을 중단하고 재대기 상태로 되돌립니다');
      const requeued = await requeueAssembleJobOnShutdown(job.id, workerId).catch(() => false);
      if (!requeued) {
        log('경고: 재대기 상태 전환을 건너뜁니다(이미 다른 워커가 선점했거나 종료됨)');
      }
      return true;
    }
    if (leaseLost) {
      log(`lease 상실로 작업을 중단했습니다: ${message}`);
      return true;
    }
    log(`실패: ${message}`);
    const updated = await failAssembleJob(job.id, workerId, message).catch(() => false);
    if (updated) {
      const failedJob = await getAssembleJobById(job.id).catch(() => null);
      if (failedJob && failedJob.state === 'failed') {
        captureJobFailure(error, job);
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
    options.signal?.removeEventListener('abort', onExternalAbort);
    // 작업이 끝나면 성공·실패와 무관하게 로컬 임시 파일/캐시를 즉시 삭제해 SSD 고갈을 막는다
    await rm(jobWorkDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function runWorkerLoop(options: WorkerOptions = {}): Promise<void> {
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const workerId = options.workerId ?? defaultWorkerId();
  const workRoot = resolve(options.workRoot ?? '.worker-tmp');
  const loopAbort = new AbortController();
  let stopping = false;

  const onExternalAbort = () => {
    if (stopping) return;
    stopping = true;
    loopAbort.abort(options.signal?.reason ?? new Error('aborted'));
  };
  if (options.signal) {
    if (options.signal.aborted) onExternalAbort();
    else options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const stop = (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`[worker ${workerId}] ${signal} 수신 — 진행 중인 작업을 중단하고 재대기 처리 후 종료합니다`);
    loopAbort.abort(new Error(signal));
  };
  const onSigint = () => stop('SIGINT');
  const onSigterm = () => stop('SIGTERM');
  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);

  try {
    await ensureFfmpeg();
    try {
      const cleaned = await cleanupStaleWorkDirs(workRoot);
      if (cleaned > 0) {
        console.log(`[worker ${workerId}] 만료된 임시 폴더 ${cleaned}개 정리`);
      }
    } catch (error) {
      console.warn(`[worker ${workerId}] 임시 폴더 정리 건너뜀:`, error instanceof Error ? error.message : error);
    }
    console.log(`[worker ${workerId}] 시작 (poll=${pollMs}ms)`);
    const loopErrors = createLoopErrorReporter();

    let lastAutoCheckAt = 0;
    while (!stopping) {
      if (Date.now() - lastAutoCheckAt >= AUTO_ASSEMBLE_CHECK_MS) {
        lastAutoCheckAt = Date.now();
        try {
          for (const r of await processAutoAssemblePending(getStorage())) {
            if (r.outcome === 'enqueued') console.log(`[worker ${workerId}] 자동 합치기 등록: ${r.episodeId}/${r.takeId}`);
            if (r.outcome === 'error') console.warn(`[worker ${workerId}] 자동 합치기 점검 실패 ${r.episodeId}/${r.takeId}: ${r.error}`);
          }
        } catch (error) {
          console.warn(`[worker ${workerId}] 자동 합치기 점검 건너뜀:`, error instanceof Error ? error.message : error);
        }
      }
      try {
        const processed = await runWorkerOnce({ ...options, workerId, workRoot, signal: loopAbort.signal });
        loopErrors.success();
        if (options.once) break;
        if (processed) continue;
      } catch (error) {
        console.error(`[worker ${workerId}] 루프 오류:`, error instanceof Error ? error.message : error);
        loopErrors.failure(error);
        if (options.once) throw error;
      }
      if (stopping) break;
      await sleepAbortable(pollMs, loopAbort.signal);
    }
  } finally {
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
    options.signal?.removeEventListener('abort', onExternalAbort);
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
      'sentry-test': { type: 'boolean', default: false },
    },
  });
  const sentryOn = initWorkerSentry();
  if (values['sentry-test']) {
    const id = await sendTestEvent();
    console.log(id ? `[worker] Sentry 시험 이벤트 전송: ${id}` : '[worker] Sentry DSN이 없어 보내지 않았습니다');
    return;
  }
  if (!sentryOn) console.log('[worker] Sentry DSN 없음 — 오류를 Sentry로 보내지 않습니다');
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
  main().catch(async (error) => {
    console.error(error instanceof Error ? error.message : error);
    await captureFatal(error);
    process.exitCode = 1;
  });
}
