// 받은 조각을 ffmpeg로 편집용 파일로 만든다: 사람별 mic.wav · cam.mp4 · screen-NN.mp4 (+ 녹화 중 배경 처리를 켠 사람은 cam-blur.mp4 · cam-nobg.mp4). 마이크·카메라는 take 0초에 맞춘다.
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { ManifestFile, TrackBackground, TrackKind } from '@/shared/types';
import { BACKGROUND_FILE, BACKGROUND_LABEL, cameraBackgroundMode, ensureMatteTool } from './background';
import type { PulledTake, PulledTrack } from './pull';

export interface AssembledFile extends ManifestFile {
  participantId: string;
}

export interface AssembleOptions {
  /** 결과 폴더(회차 폴더). 그 아래 {사람 폴더}/mic.wav … */
  outDir: string;
  /** 참가자 id → 폴더 이름 (manifest.ts의 participantFolders) */
  folders: Map<string, string>;
  /** 조각을 이어 붙인 중간 파일을 둘 폴더 */
  workDir: string;
  signal?: AbortSignal;
  onLog?: (line: string) => void;
}

export interface RunProcessOptions {
  signal?: AbortSignal;
  stallTimeoutMs?: number;
  hardTimeoutMs?: number;
  /** stdout으로 나온 글자를 그대로 넘긴다(진행률 읽기용) */
  onStdout?: (text: string) => void;
}

export const DEFAULT_STALL_TIMEOUT_MS = 3 * 60_000;
export const DEFAULT_HARD_TIMEOUT_MS = 45 * 60_000;
const KILL_GRACE_MS = 2_000;

const FPS = 30;
const RATE = 48000;
/** 결과 영상 비트레이트 = 원본 × 1.5, 이 범위 안으로 */
const MIN_BITRATE = 2_000_000;
const MAX_BITRATE = 40_000_000;

// ── 프로세스 실행 ───────────────────────────────────────────

function abortErrorOf(signal: AbortSignal, cmd: string): Error {
  if (signal.reason instanceof Error) return signal.reason;
  return new Error(`${cmd} 실행이 중단되었습니다 (${String(signal.reason ?? 'aborted')})`);
}

function throwIfAborted(signal: AbortSignal | undefined, label: string): void {
  if (signal?.aborted) throw abortErrorOf(signal, label);
}

/**
 * 인자를 배열로 넘겨 실행한다(셸을 거치지 않는다).
 * - stdout 데이터가 들어올 때마다 stall 타이머를 리셋한다(ffmpeg는 `-progress pipe:1 -nostats` 사용).
 * - stallTimeoutMs(기본 3분) / hardTimeoutMs(기본 45분) / signal abort 시 SIGTERM → 2초 후 SIGKILL 전송 후 reject.
 */
export function runProcess(cmd: string, args: string[], options?: RunProcessOptions): Promise<void> {
  const signal = options?.signal;
  const stallTimeoutMs = options?.stallTimeoutMs ?? DEFAULT_STALL_TIMEOUT_MS;
  const hardTimeoutMs = options?.hardTimeoutMs ?? DEFAULT_HARD_TIMEOUT_MS;

  if (signal?.aborted) {
    return Promise.reject(abortErrorOf(signal, cmd));
  }

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    let settled = false;
    let killedReason: Error | null = null;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;
    let killTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (hardTimer) clearTimeout(hardTimer);
      if (killTimer) clearTimeout(killTimer);
      stallTimer = null;
      hardTimer = null;
      killTimer = null;
      signal?.removeEventListener('abort', onAbort);
    };

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve();
    };

    const terminate = (reason: Error) => {
      if (killedReason || settled) return;
      killedReason = reason;
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (hardTimer) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
      try {
        child.kill('SIGTERM');
      } catch {
        // 프로세스가 이미 종료됐을 수 있다
      }
      killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // 이미 종료됨
        }
      }, KILL_GRACE_MS);
      killTimer.unref?.();
    };

    const armStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (killedReason || settled) return;
      if (stallTimeoutMs > 0 && Number.isFinite(stallTimeoutMs)) {
        stallTimer = setTimeout(() => {
          terminate(new Error(`${cmd} 진행 출력이 ${stallTimeoutMs}ms 동안 멈춰 중단했습니다`));
        }, stallTimeoutMs);
      }
    };

    const onAbort = () => {
      if (signal) terminate(abortErrorOf(signal, cmd));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    if (hardTimeoutMs > 0 && Number.isFinite(hardTimeoutMs)) {
      hardTimer = setTimeout(() => {
        terminate(new Error(`${cmd} 실행이 최대 제한 시간(${hardTimeoutMs}ms)을 초과해 중단했습니다`));
      }, hardTimeoutMs);
    }
    armStallTimer();

    child.stdout.on('data', (data: Buffer) => {
      armStallTimer();
      options?.onStdout?.(data.toString());
    });
    child.stderr.on('data', (data: Buffer) => {
      tail = (tail + data.toString()).slice(-4000);
    });
    child.on('error', (err) => finish(killedReason ?? err));
    child.on('close', (code, exitSignal) => {
      if (killedReason) {
        finish(killedReason);
        return;
      }
      if (code === 0) {
        finish();
      } else if (code !== null) {
        finish(new Error(`${cmd}가 실패했습니다 (종료 코드 ${code}).\n${tail.trim()}`));
      } else {
        finish(new Error(`${cmd}가 시그널 ${exitSignal ?? 'unknown'}로 종료되었습니다.\n${tail.trim()}`));
      }
    });
  });
}

/** stdout 전체를 문자열로 (작은 출력만) */
function capture(cmd: string, args: string[], options?: RunProcessOptions): Promise<string> {
  const signal = options?.signal;
  const stallTimeoutMs = options?.stallTimeoutMs ?? DEFAULT_STALL_TIMEOUT_MS;
  const hardTimeoutMs = options?.hardTimeoutMs ?? DEFAULT_HARD_TIMEOUT_MS;

  if (signal?.aborted) {
    return Promise.reject(abortErrorOf(signal, cmd));
  }

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    let settled = false;
    let killedReason: Error | null = null;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;
    let killTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (hardTimer) clearTimeout(hardTimer);
      if (killTimer) clearTimeout(killTimer);
      stallTimer = null;
      hardTimer = null;
      killTimer = null;
      signal?.removeEventListener('abort', onAbort);
    };

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve(out);
    };

    const terminate = (reason: Error) => {
      if (killedReason || settled) return;
      killedReason = reason;
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (hardTimer) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
      try {
        child.kill('SIGTERM');
      } catch {
        // already exited
      }
      killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // already exited
        }
      }, KILL_GRACE_MS);
      killTimer.unref?.();
    };

    const armStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (killedReason || settled) return;
      if (stallTimeoutMs > 0 && Number.isFinite(stallTimeoutMs)) {
        stallTimer = setTimeout(() => {
          terminate(new Error(`${cmd} 진행 출력이 ${stallTimeoutMs}ms 동안 멈춰 중단했습니다`));
        }, stallTimeoutMs);
      }
    };

    const onAbort = () => {
      if (signal) terminate(abortErrorOf(signal, cmd));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    if (hardTimeoutMs > 0 && Number.isFinite(hardTimeoutMs)) {
      hardTimer = setTimeout(() => {
        terminate(new Error(`${cmd} 실행이 최대 제한 시간(${hardTimeoutMs}ms)을 초과해 중단했습니다`));
      }, hardTimeoutMs);
    }
    armStallTimer();

    child.stdout.on('data', (d: Buffer) => {
      out += d.toString();
      armStallTimer();
    });
    child.stderr.on('data', (d: Buffer) => {
      err = (err + d.toString()).slice(-4000);
    });
    child.on('error', (spawnErr) => finish(killedReason ?? spawnErr));
    child.on('close', (code) => {
      if (killedReason) finish(killedReason);
      else if (code === 0) finish();
      else finish(new Error(`${cmd}가 실패했습니다 (종료 코드 ${code}).\n${err.trim()}`));
    });
  });
}

/** ffmpeg·ffprobe가 PATH에 있는지. 없으면 설치 안내 문장을 넣어 throw */
export async function ensureFfmpeg(): Promise<void> {
  for (const cmd of ['ffmpeg', 'ffprobe']) {
    try {
      await capture(cmd, ['-version']);
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
      throw new Error(
        missing
          ? `${cmd}를 찾을 수 없습니다. 터미널에서 \`brew install ffmpeg\`로 설치한 뒤 다시 실행해 주세요.`
          : `${cmd}를 실행하지 못했습니다: ${(error as Error).message}`,
      );
    }
  }
}

// ── 원본 파일 재기 ──────────────────────────────────────────

interface Probe {
  /** 파일 안 첫 패킷 시각(초). MediaRecorder 출력은 0이 아닐 수 있다 */
  startSec: number;
  /** 첫 패킷부터 끝까지(ms) */
  lengthMs: number;
  video: { width: number; height: number } | null;
  hasAudio: boolean;
}

/**
 * MediaRecorder WebM은 헤더에 길이가 없어서(duration N/A) 패킷을 끝까지 읽어 잰다.
 * 줄 단위로 흘려 읽으므로 한 시간짜리도 메모리를 거의 쓰지 않는다.
 */
async function probeSource(file: string, signal?: AbortSignal): Promise<Probe> {
  throwIfAborted(signal, 'ffprobe');
  const streams = JSON.parse(
    await capture(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'stream=index,codec_type,width,height', '-of', 'json', file],
      { signal },
    ),
  ) as { streams?: { index: number; codec_type: string; width?: number; height?: number }[] };
  const types = new Map<number, string>();
  let video: Probe['video'] = null;
  for (const s of streams.streams ?? []) {
    types.set(s.index, s.codec_type);
    if (s.codec_type === 'video' && !video && s.width && s.height) video = { width: s.width, height: s.height };
  }

  throwIfAborted(signal, 'ffprobe');
  const child = spawn(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'packet=stream_index,pts_time,duration_time', '-of', 'csv=p=0', file],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let err = '';
  let killedReason: Error | null = null;
  let stallTimer: ReturnType<typeof setTimeout> | null = null;
  let hardTimer: ReturnType<typeof setTimeout> | null = null;
  let killTimer: ReturnType<typeof setTimeout> | null = null;

  const terminate = (reason: Error) => {
    if (killedReason) return;
    killedReason = reason;
    if (stallTimer) clearTimeout(stallTimer);
    if (hardTimer) clearTimeout(hardTimer);
    try {
      child.kill('SIGTERM');
    } catch {
      // already exited
    }
    killTimer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // already exited
      }
    }, KILL_GRACE_MS);
    killTimer.unref?.();
  };

  const armStall = () => {
    if (stallTimer) clearTimeout(stallTimer);
    if (killedReason) return;
    stallTimer = setTimeout(() => {
      terminate(new Error(`ffprobe 진행 출력이 ${DEFAULT_STALL_TIMEOUT_MS}ms 동안 멈춰 중단했습니다`));
    }, DEFAULT_STALL_TIMEOUT_MS);
  };

  const onAbort = () => {
    if (signal) terminate(abortErrorOf(signal, 'ffprobe'));
  };

  signal?.addEventListener('abort', onAbort, { once: true });
  hardTimer = setTimeout(() => {
    terminate(new Error(`ffprobe 실행이 최대 제한 시간(${DEFAULT_HARD_TIMEOUT_MS}ms)을 초과해 중단했습니다`));
  }, DEFAULT_HARD_TIMEOUT_MS);
  armStall();

  child.stderr.on('data', (d: Buffer) => (err = (err + d.toString()).slice(-4000)));
  const closed = once(child, 'close');
  let start = Infinity;
  let end = -Infinity;
  let hasAudio = false;
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      armStall();
      const [idx, ptsText, durText] = line.split(',');
      const pts = Number(ptsText);
      if (!Number.isFinite(pts)) continue;
      const type = types.get(Number(idx));
      if (type === 'audio') hasAudio = true;
      let dur = Number(durText);
      // WebM 영상 패킷의 길이 값은 1ms 같은 엉터리가 많아 한 프레임으로 본다
      if (type === 'video' && !(dur > 0.002 && dur < 1)) dur = 1 / FPS;
      if (!Number.isFinite(dur) || dur < 0) dur = 0;
      start = Math.min(start, pts);
      end = Math.max(end, pts + dur);
    }
    const [code] = (await closed) as [number | null];
    if (killedReason) throw killedReason;
    if (code !== 0) throw new Error(`ffprobe가 ${file}을 읽지 못했습니다.\n${err.trim()}`);
  } finally {
    if (stallTimer) clearTimeout(stallTimer);
    if (hardTimer) clearTimeout(hardTimer);
    if (killTimer) clearTimeout(killTimer);
    signal?.removeEventListener('abort', onAbort);
  }
  if (!Number.isFinite(start)) return { startSec: 0, lengthMs: 0, video, hasAudio };
  return { startSec: start, lengthMs: (end - start) * 1000, video, hasAudio };
}

async function probeDurationMs(file: string, signal?: AbortSignal): Promise<number> {
  const out = await capture(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
    { signal },
  );
  const sec = Number(out.trim());
  return Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
}

// ── 조각 잇기 ───────────────────────────────────────────────

/** 조각을 바이트 그대로 순서대로 이어 붙인다. 스트림으로 흘려 메모리에 다 올리지 않는다 */
async function concatChunks(chunkFiles: string[], outFile: string, signal?: AbortSignal): Promise<number> {
  throwIfAborted(signal, 'concat');
  const out = createWriteStream(outFile);
  const closed = once(out, 'close');
  try {
    for (const file of chunkFiles) {
      throwIfAborted(signal, 'concat');
      for await (const buf of createReadStream(file)) {
        throwIfAborted(signal, 'concat');
        if (!out.write(buf as Buffer)) await once(out, 'drain');
      }
    }
  } finally {
    out.end();
  }
  await closed;
  return (await stat(outFile)).size;
}

function extensionOf(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

// ── 필터 조각 ───────────────────────────────────────────────

// 시작 타임스탬프 처리: ffmpeg CLI는 -copyts가 없으면 입력 파일의 start_time(모든 스트림 중 가장 이른 pts)을
// 스스로 빼고 읽는다(start_time=5초인 파일로 실측). 그래서 필터에서 start_time을 또 빼면 앞이 잘린다.
// 마이크·카메라는 스트림이 하나라 PTS-STARTPTS로 첫 프레임을 한 번 더 0에 붙이고(효과는 같고 더 단단하다),
// 화면 공유는 소리·영상 사이 간격을 지키려고 따로 빼지 않는다.
const ZERO_V = 'setpts=PTS-STARTPTS';
const ZERO_A = 'asetpts=PTS-STARTPTS';

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

function bitrateOf(bytes: number, lengthMs: number): number {
  const source = lengthMs > 0 ? (bytes * 8) / (lengthMs / 1000) : 0;
  return Math.round(Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, source * 1.5)));
}

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`;
};

// ── 본체 ────────────────────────────────────────────────────

interface Source {
  track: PulledTrack;
  file: string;
  bytes: number;
  probe: Probe;
  /** startedAtMs − take.startAtMs */
  offsetMs: number;
}

function trackWarnings(track: PulledTrack): string[] {
  const id = track.meta.trackId;
  const out: string[] = [];
  if (track.missing.length > 0) {
    const first = track.missing[0];
    const list = track.missing.slice(0, 10).join(', ') + (track.missing.length > 10 ? ' …' : '');
    out.push(
      `${id}: ${first}번 조각부터 끊겨 그 앞(약 ${fmtTime(first * track.meta.timesliceMs)})까지만 썼습니다. 빠진 조각 ${track.missing.length}개(${list}).`,
    );
  }
  if (track.meta.chunkCount === null) {
    out.push(`${id}: 녹화가 정상 종료되지 않아(탭이 닫혔거나 아직 진행 중) 올라온 데까지만 썼습니다.`);
  }
  return out;
}

/**
 * 트랙마다: 조각 파일을 번호 순으로 바이트 그대로 이어 붙여 workDir에 원본 파일 하나를 만든 뒤 ffmpeg로 바꾼다.
 *
 * mic → {folder}/mic.wav (48kHz, 16bit, mono)
 *   - 한 사람의 mic 트랙이 여러 개면(재입장) 각 트랙을 (startedAtMs − take.startAtMs) 만큼 늦춰 한 파일로 합친다(사이 구간은 무음).
 *   - 길이는 take 길이(stoppedAtMs − startAtMs)에 맞춘다: 모자라면 무음으로 채우고 넘치면 자른다. take가 안 멈췄으면 있는 만큼.
 *   - 트랙이 0초보다 먼저 시작했으면(음수) 그만큼 앞을 잘라낸다.
 * cam → {folder}/cam.mp4 (H.264, 고정 30fps, 소리 없음, h264_videotoolbox · 품질은 원본 비트레이트의 약 1.5배)
 *   - mic과 같은 규칙으로 0초 맞춤. 앞·사이·뒤 빈 구간은 검은 화면. 여러 트랙이면 순서대로 이어 한 파일로.
 *   - 녹화 중 통화 카메라에 배경 처리를 켠 트랙이 있으면(meta.background) cam.mp4를 그 처리로 바꾼 사본
 *     {folder}/cam-blur.mp4 · cam-nobg.mp4를 하나 더 만든다(macOS Vision, 가장 늦게 켠 처리를 파일 전체에). 못 만들면 원본만 낸다.
 * screen → {folder}/screen-NN.mp4 (H.264, 고정 30fps, 소리가 있으면 AAC로 포함) — 트랙마다 파일 하나, 0초 맞춤 없이 공유 구간만.
 *   - startOffsetMs = startedAtMs − take.startAtMs. NN은 그 사람의 화면 공유를 시작 시각 순으로 01부터.
 *
 * 각 결과 파일을 ffprobe로 재서 durationMs를 채운다. recordedSkewMs는 그 사람 첫 트랙의 startedAtMs − take.startAtMs.
 * 빠진 조각이 있거나 complete=false인 트랙은 warnings에 사람이 읽을 문장으로 적는다(있는 데까지만 쓴다).
 * 조각이 하나도 없는 트랙은 건너뛰고 onLog로 알린다. ffmpeg가 실패하면 stderr 끝부분을 넣어 throw.
 *
 * 시각 기준: 파일 안 첫 패킷(ffprobe로 잰 가장 이른 pts)을 meta.startedAtMs로 본다.
 * MediaRecorder 출력의 타임스탬프가 0이 아닌 값에서 시작해도 그만큼 빼고 계산하므로 0초 맞춤이 틀어지지 않는다.
 */
export async function assembleTake(pulled: PulledTake, options: AssembleOptions): Promise<AssembledFile[]> {
  const log = options.onLog ?? (() => {});
  const { signal } = options;
  const { take } = pulled;
  const takeLengthMs = take.stoppedAtMs !== null ? take.stoppedAtMs - take.startAtMs : null;
  throwIfAborted(signal, 'assemble');
  await mkdir(options.workDir, { recursive: true });

  const results: AssembledFile[] = [];
  for (const participant of pulled.participants) {
    throwIfAborted(signal, 'assemble');
    const own = pulled.tracks
      .filter((t) => t.participant.id === participant.id)
      .sort((a, b) => a.meta.startedAtMs - b.meta.startedAtMs);
    if (own.length === 0) continue;
    const folder = options.folders.get(participant.id) ?? participant.id;
    const name = participant.displayName;

    // 조각 잇기 + 재기
    const byKind = new Map<TrackKind, Source[]>();
    for (const track of own) {
      throwIfAborted(signal, 'assemble');
      if (track.chunkFiles.length === 0) {
        log(`${name}의 ${track.meta.trackId}: 받은 조각이 없어 건너뜁니다.`);
        continue;
      }
      const file = join(
        options.workDir,
        `${take.id}-${participant.id}-${track.meta.trackId}.${extensionOf(track.meta.mimeType)}`,
      );
      log(`${name}의 ${track.meta.trackId}: 조각 ${track.chunkFiles.length}개 잇는 중`);
      const bytes = await concatChunks(track.chunkFiles, file, signal);
      const probe = await probeSource(file, signal);
      if (Math.abs(probe.startSec) > 0.001) {
        log(`${name}의 ${track.meta.trackId}: 원본 시각이 ${probe.startSec.toFixed(3)}초에서 시작해 0초로 당겨 씁니다.`);
      }
      const source: Source = { track, file, bytes, probe, offsetMs: track.meta.startedAtMs - take.startAtMs };
      const list = byKind.get(track.meta.kind) ?? [];
      list.push(source);
      byKind.set(track.meta.kind, list);
    }

    await mkdir(join(options.outDir, folder), { recursive: true });

    const mic = byKind.get('mic');
    if (mic) {
      const file = await buildMic(mic, takeLengthMs, join(options.outDir, folder, 'mic.wav'), log, name, signal);
      if (file) results.push({ ...file, participantId: participant.id, path: `${folder}/mic.wav` });
    }
    const cam = byKind.get('cam');
    if (cam) {
      const camFile = join(options.outDir, folder, 'cam.mp4');
      const file = await buildCam(cam, takeLengthMs, camFile, log, name, signal);
      if (file) {
        results.push({ ...file, participantId: participant.id, path: `${folder}/cam.mp4` });
        // 녹화 중 배경 흐림·없애기를 켰던 사람은 원본 옆에 배경 처리 사본을 하나 더 둔다
        const mode = cameraBackgroundMode(cam.map((s) => s.track.meta));
        if (mode) {
          const copy = await buildBackgroundCopy(camFile, mode, join(options.outDir, folder, BACKGROUND_FILE[mode]), file, log, name, signal);
          if (copy) results.push({ ...copy, participantId: participant.id, path: `${folder}/${BACKGROUND_FILE[mode]}` });
        }
      }
    }
    const screens = byKind.get('screen') ?? [];
    let nn = 0;
    for (const source of screens) {
      throwIfAborted(signal, 'assemble');
      if (!source.probe.video) {
        log(`${name}의 ${source.track.meta.trackId}: 영상이 없어 건너뜁니다.`);
        continue;
      }
      nn += 1;
      const base = `screen-${String(nn).padStart(2, '0')}.mp4`;
      log(`${name}: ${base} 만드는 중`);
      const out = join(options.outDir, folder, base);
      await buildScreen(source, out, signal);
      results.push({
        participantId: participant.id,
        path: `${folder}/${base}`,
        kind: 'screen',
        startOffsetMs: source.offsetMs,
        durationMs: await probeDurationMs(out, signal),
        recordedSkewMs: source.offsetMs,
        warnings: trackWarnings(source.track),
        sourceTrackIds: [source.track.meta.trackId],
      });
    }
  }
  return results;
}

type Built = Omit<AssembledFile, 'participantId' | 'path'>;

/** take 밖으로 완전히 벗어난 트랙을 빼고 경고를 모은다 */
function usableSources(sources: Source[], takeLengthMs: number | null, warnings: string[]): Source[] {
  const usable: Source[] = [];
  for (const s of sources) {
    warnings.push(...trackWarnings(s.track));
    const endMs = s.offsetMs + s.probe.lengthMs;
    if (s.probe.lengthMs <= 0 || endMs <= 0 || (takeLengthMs !== null && s.offsetMs >= takeLengthMs)) {
      warnings.push(`${s.track.meta.trackId}: take 구간(0초~정지) 밖에서만 녹화돼 쓰지 않았습니다.`);
      continue;
    }
    usable.push(s);
  }
  return usable;
}

async function buildMic(
  sources: Source[],
  takeLengthMs: number | null,
  out: string,
  log: (line: string) => void,
  name: string,
  signal?: AbortSignal,
): Promise<Built | null> {
  const warnings: string[] = [];
  const usable = usableSources(
    sources.filter((s) => {
      if (s.probe.hasAudio) return true;
      log(`${name}의 ${s.track.meta.trackId}: 소리가 없어 건너뜁니다.`);
      return false;
    }),
    takeLengthMs,
    warnings,
  );
  if (usable.length === 0) {
    log(`${name}: 쓸 수 있는 마이크 트랙이 없어 mic.wav를 만들지 않습니다.`);
    return null;
  }
  log(`${name}: mic.wav 만드는 중 (트랙 ${usable.length}개)`);

  const args = ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-progress', 'pipe:1', '-nostats'];
  const parts: string[] = [];
  usable.forEach((s, i) => {
    args.push('-i', s.file);
    const chain = [
      ZERO_A,
      // 타임스탬프 사이 빈틈(일시 멈춤 등)을 무음으로 채워 시간축을 지킨다
      `aresample=${RATE}:async=1:first_pts=0`,
      `aformat=sample_fmts=s16:sample_rates=${RATE}:channel_layouts=mono`,
    ];
    const shift = Math.round((s.offsetMs * RATE) / 1000);
    if (shift > 0) chain.push(`adelay=delays=${shift}S:all=1`);
    else if (shift < 0) chain.push(`atrim=start_sample=${-shift}`, 'asetpts=PTS-STARTPTS');
    parts.push(`[${i}:a:0]${chain.join(',')}[a${i}]`);
  });
  let last = 'a0';
  if (usable.length > 1) {
    parts.push(
      `${usable.map((_, i) => `[a${i}]`).join('')}amix=inputs=${usable.length}:normalize=0:duration=longest:dropout_transition=0[mix]`,
    );
    last = 'mix';
  }
  if (takeLengthMs !== null) {
    const samples = Math.round((takeLengthMs * RATE) / 1000);
    parts.push(`[${last}]apad=whole_len=${samples},atrim=end_sample=${samples}[aout]`);
  } else {
    parts.push(`[${last}]anull[aout]`);
  }
  args.push('-filter_complex', parts.join(';'), '-map', '[aout]', '-c:a', 'pcm_s16le', '-ar', String(RATE), '-ac', '1', out);
  await runProcess('ffmpeg', args, { signal });

  return {
    kind: 'mic',
    startOffsetMs: 0,
    durationMs: await probeDurationMs(out, signal),
    recordedSkewMs: sources[0].offsetMs,
    warnings,
    sourceTrackIds: usable.map((s) => s.track.meta.trackId),
  };
}

async function buildCam(
  sources: Source[],
  takeLengthMs: number | null,
  out: string,
  log: (line: string) => void,
  name: string,
  signal?: AbortSignal,
): Promise<Built | null> {
  const warnings: string[] = [];
  const usable = usableSources(
    sources.filter((s) => {
      if (s.probe.video) return true;
      log(`${name}의 ${s.track.meta.trackId}: 영상이 없어 건너뜁니다.`);
      return false;
    }),
    takeLengthMs,
    warnings,
  );
  if (usable.length === 0) {
    log(`${name}: 쓸 수 있는 카메라 트랙이 없어 cam.mp4를 만들지 않습니다.`);
    return null;
  }

  // 프레임 단위로 자리를 잡는다: 트랙 i는 [place, place+avail) 프레임을 차지한다
  const placed = usable.map((s) => {
    const startFrame = Math.round((s.offsetMs * FPS) / 1000);
    const frames = Math.round((s.probe.lengthMs * FPS) / 1000);
    const skip = Math.max(0, -startFrame);
    return { s, place: Math.max(0, startFrame), skip, avail: frames - skip };
  });
  placed.sort((a, b) => a.place - b.place);
  const total =
    takeLengthMs !== null
      ? Math.round((takeLengthMs * FPS) / 1000)
      : Math.max(...placed.map((p) => p.place + p.avail));

  // 결과 크기: 가장 큰 트랙에 맞추고, 작은 트랙은 비율 유지 + 검은 여백
  const big = usable.reduce((a, b) =>
    b.probe.video!.width * b.probe.video!.height > a.probe.video!.width * a.probe.video!.height ? b : a,
  );
  const W = even(big.probe.video!.width);
  const H = even(big.probe.video!.height);
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,format=yuv420p`;

  const args = ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-progress', 'pipe:1', '-nostats'];
  const parts: string[] = [];
  const segs: string[] = [];
  let inputs = 0;
  const gap = (frames: number) => {
    const label = `g${segs.length}`;
    parts.push(
      `color=c=black:s=${W}x${H}:r=${FPS}:d=${(frames + 2) / FPS},setsar=1,format=yuv420p,trim=end_frame=${frames},setpts=PTS-STARTPTS[${label}]`,
    );
    segs.push(`[${label}]`);
  };

  let cursor = 0;
  placed.forEach((p, i) => {
    const nextPlace = placed[i + 1]?.place ?? Infinity;
    const end = Math.min(p.place + p.avail, nextPlace, total);
    if (end <= p.place) return;
    if (p.place > cursor) gap(p.place - cursor);
    const frames = end - p.place;
    const idx = inputs++;
    args.push('-i', p.s.file);
    const label = `v${segs.length}`;
    parts.push(
      `[${idx}:v:0]${ZERO_V},fps=${FPS}:start_time=0,` +
        `trim=start_frame=${p.skip},setpts=PTS-STARTPTS,${fit},` +
        // 길이를 프레임 단위로 정확히 맞춘다(모자란 1~2프레임은 마지막 프레임 복제)
        `tpad=stop_mode=clone:stop=${FPS},trim=end_frame=${frames},setpts=PTS-STARTPTS[${label}]`,
    );
    segs.push(`[${label}]`);
    cursor = end;
  });
  if (total > cursor) gap(total - cursor);
  if (inputs === 0) {
    log(`${name}: 쓸 수 있는 카메라 구간이 없어 cam.mp4를 만들지 않습니다.`);
    return null;
  }
  parts.push(`${segs.join('')}concat=n=${segs.length}:v=1:a=0[vout]`);

  const usedBytes = usable.reduce((n, s) => n + s.bytes, 0);
  const usedMs = usable.reduce((n, s) => n + s.probe.lengthMs, 0);
  log(`${name}: cam.mp4 만드는 중 (트랙 ${inputs}개, ${fmtTime((total * 1000) / FPS)})`);
  args.push(
    '-filter_complex', parts.join(';'),
    '-map', '[vout]', '-an',
    '-c:v', 'h264_videotoolbox', '-b:v', String(bitrateOf(usedBytes, usedMs)),
    '-r', String(FPS), '-fps_mode', 'cfr', '-tag:v', 'avc1',
    out,
  );
  await runProcess('ffmpeg', args, { signal });

  return {
    kind: 'cam',
    startOffsetMs: 0,
    durationMs: await probeDurationMs(out, signal),
    recordedSkewMs: sources[0].offsetMs,
    warnings,
    sourceTrackIds: usable.map((s) => s.track.meta.trackId),
  };
}

/**
 * cam.mp4에서 사람만 남기고 배경을 흐리거나 단색으로 바꾼 사본을 만든다(macOS Vision, M4 Pro 1080p 기준 약 0.55배속).
 * 도구를 못 쓰거나 실패하면 원본만 두고 null — 사본 때문에 합치기 전체를 실패시키지 않는다. 중단(signal)은 그대로 던진다.
 */
async function buildBackgroundCopy(
  camFile: string,
  mode: TrackBackground,
  out: string,
  cam: Built,
  log: (line: string) => void,
  name: string,
  signal?: AbortSignal,
): Promise<Built | null> {
  const tool = await ensureMatteTool(log);
  if (!tool) return null;
  const { size } = await stat(camFile);
  const bitrate = bitrateOf(size, cam.durationMs) / 1.5; // 원본 cam.mp4와 같은 비트레이트
  log(`${name}: ${BACKGROUND_FILE[mode]} 만드는 중 (녹화 중 쓴 ${BACKGROUND_LABEL[mode]}, ${fmtTime(cam.durationMs)})`);
  let lastPercent = 0;
  try {
    await runProcess(tool, [camFile, out, mode, String(Math.round(bitrate))], {
      signal,
      // 1시간 영상에 30분 넘게 걸린다. 영상 길이의 1.5배 + 여유
      hardTimeoutMs: Math.max(DEFAULT_HARD_TIMEOUT_MS, cam.durationMs * 1.5 + 10 * 60_000),
      onStdout: (text) => {
        const m = /progress (\d+) (\d+)\s*$/.exec(text.trim());
        if (!m || Number(m[2]) === 0) return;
        const percent = Math.floor((Number(m[1]) / Number(m[2])) * 10) * 10;
        if (percent > lastPercent && percent < 100) {
          lastPercent = percent;
          log(`${name}: ${BACKGROUND_LABEL[mode]} 사본 ${percent}%`);
        }
      },
    });
  } catch (error) {
    throwIfAborted(signal, 'background');
    await rm(out, { force: true });
    log(`${name}: 배경 처리 사본을 만들지 못했습니다(원본 cam.mp4는 그대로): ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
  return { ...cam, durationMs: await probeDurationMs(out, signal), background: mode };
}

async function buildScreen(source: Source, out: string, signal?: AbortSignal): Promise<void> {
  const { probe } = source;
  const parts = [
    `[0:v:0]fps=${FPS}:start_time=0,` +
      `scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,format=yuv420p[vout]`,
  ];
  const args = ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-progress', 'pipe:1', '-nostats', '-i', source.file];
  const maps = ['-map', '[vout]'];
  if (probe.hasAudio) {
    parts.push(`[0:a:0]aresample=${RATE}:async=1:first_pts=0[aout]`);
    maps.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '160k');
  }
  args.push(
    '-filter_complex', parts.join(';'),
    ...maps,
    '-c:v', 'h264_videotoolbox', '-b:v', String(bitrateOf(source.bytes, probe.lengthMs)),
    '-r', String(FPS), '-fps_mode', 'cfr', '-tag:v', 'avc1',
    out,
  );
  await runProcess('ffmpeg', args, { signal });
}
