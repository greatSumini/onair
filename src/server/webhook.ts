// 합치기 완료·실패 웹훅 검증(SSRF 차단) · 페이로드 생성(24h Presigned URL + manifest) · HMAC 서명 발송 · 재시도 및 기록.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import type { LookupFunction } from 'node:net';
import { millisecondsInSecond, secondsInDay } from 'date-fns/constants';
import {
  WEBHOOK_AUTH_HEADER_CONTROL_RE,
  WEBHOOK_AUTH_HEADER_MAX,
  WEBHOOK_SUBSCRIBABLE_EVENTS,
  WEBHOOK_URL_MAX,
} from '@/shared/schemas/webhook';
import type {
  AssembleFailedWebhookPayload,
  AssembleJob,
  AssembleSucceededWebhookPayload,
  Episode,
  Manifest,
  Take,
  TranscriptReadyWebhookPayload,
  WebhookDelivery,
  WebhookPayload,
  WebhookResultFile,
  WebhookSubscribableEvent,
} from '@/shared/types';
import type { TranscriptView } from '@/shared/transcript';
import { getUserWebhook, recordWebhookDelivery, type UserWebhookRecord } from './db';
import { loadEnv } from './env';
import { getEpisode } from './episodes';
import { HttpError } from './http';
import type { Storage } from './storage';

/** 웹훅 페이로드에 실리는 R2 Presigned GET URL 유효 기간 (24시간) */
export const WEBHOOK_DOWNLOAD_TTL_SEC = secondsInDay;
export const WEBHOOK_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_SNIPPET_BYTES = 512;
const WORKER_RETRY_DELAYS_MS = [0, 2_000, 5_000];

const ALLOWED_EVENTS: ReadonlySet<string> = new Set<WebhookSubscribableEvent>(WEBHOOK_SUBSCRIBABLE_EVENTS);

// ── URL · SSRF 검증 ─────────────────────────────────────────

export interface ValidatedWebhookTarget {
  url: URL;
  normalizedUrl: string;
  pinnedAddress: string;
  pinnedFamily: 4 | 6;
}

function isProductionMode(): boolean {
  return process.env.NODE_ENV === 'production';
}

function stripIpv6Brackets(hostname: string): string {
  return hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isLoopbackIpv4(octets: [number, number, number, number]): boolean {
  return octets[0] === 127;
}

function isBlockedIpv4(octets: [number, number, number, number], allowLoopback: boolean): boolean {
  const [a, b, c] = octets;
  if (allowLoopback && isLoopbackIpv4(octets)) return false;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // multicast (224/4) & reserved/broadcast (240/4)
  return false;
}

function parseIpv6Groups(raw: string): number[] | null {
  const ip = raw.split('%')[0].toLowerCase();
  const hasDoubleColon = ip.includes('::');
  if (hasDoubleColon && ip.indexOf('::') !== ip.lastIndexOf('::')) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4 = parseIpv4Octets(tok);
        if (!v4) return null;
        out.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(Number.parseInt(tok, 16));
      }
    }
    return out;
  };

  if (hasDoubleColon) {
    const [leftStr, rightStr] = ip.split('::');
    const left = parseSide(leftStr);
    const right = parseSide(rightStr);
    if (!left || !right || left.length + right.length > 8) return null;
    const missing = 8 - left.length - right.length;
    return [...left, ...new Array<number>(missing).fill(0), ...right];
  }

  const full = parseSide(ip);
  return full && full.length === 8 ? full : null;
}

function isBlockedIpv6(ip: string, allowLoopback: boolean): boolean {
  const g = parseIpv6Groups(ip);
  if (!g) return true;
  const allZeroPrefix6 = g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0;
  const isLoopback = allZeroPrefix6 && g[6] === 0 && g[7] === 1;
  if (allowLoopback && isLoopback) return false;
  if (allZeroPrefix6) return true; // ::/96 (unspecified, loopback, deprecated IPv4-compatible)

  // IPv4-mapped ::ffff:0:0/96
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    const v4: [number, number, number, number] = [g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff];
    return isBlockedIpv4(v4, allowLoopback);
  }
  // NAT64 well-known prefix 64:ff9b::/96
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    const v4: [number, number, number, number] = [g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff];
    return isBlockedIpv4(v4, allowLoopback);
  }
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true; // 100::/64 discard
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32 documentation
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

export function isBlockedIpAddress(ip: string, allowLoopback = false): boolean {
  const family = isIP(ip);
  if (family === 4) {
    const octets = parseIpv4Octets(ip);
    return !octets || isBlockedIpv4(octets, allowLoopback);
  }
  if (family === 6) {
    return isBlockedIpv6(ip, allowLoopback);
  }
  return true;
}

function isLocalhostHostname(host: string): boolean {
  const h = host.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

/**
 * 웹훅 URL 문법·프로토콜·DNS·사설 IP(SSRF)를 검사하고, 실제 연결에 고정(pin)할 IP를 돌려준다.
 * 프로덕션에서는 https:// + 공인 IP만 허용하며, 개발 환경에서는 로컬 테스트용 localhost/127.0.0.1 HTTP도 허용한다.
 */
export async function validateWebhookUrl(
  rawUrl: string,
  options?: { allowDevLoopback?: boolean },
): Promise<ValidatedWebhookTarget> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > WEBHOOK_URL_MAX) {
    throw new HttpError(400, `웹훅 URL은 1~${WEBHOOK_URL_MAX}자로 입력해 주세요`);
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new HttpError(400, '올바른 URL 형식이 아닙니다');
  }

  if (url.username || url.password) {
    throw new HttpError(400, 'URL에 사용자명·비밀번호를 포함할 수 없습니다. Authorization 헤더를 사용해 주세요');
  }

  const allowLoopback = options?.allowDevLoopback ?? !isProductionMode();
  const host = stripIpv6Brackets(url.hostname).toLowerCase();
  if (!host) {
    throw new HttpError(400, '호스트명이 비어 있습니다');
  }

  if (url.protocol === 'http:') {
    if (!allowLoopback || !isLocalhostHostname(host)) {
      throw new HttpError(400, '웹훅 URL은 https:// 로 시작해야 합니다');
    }
  } else if (url.protocol !== 'https:') {
    throw new HttpError(400, '웹훅 URL은 https:// 프로토콜만 지원합니다');
  }

  if (
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    (!allowLoopback && (host === 'localhost' || host.endsWith('.localhost')))
  ) {
    throw new HttpError(400, '내부 네트워크 또는 예약된 호스트 주소는 웹훅으로 등록할 수 없습니다');
  }

  const ipFamily = isIP(host);
  if (ipFamily === 4 || ipFamily === 6) {
    if (isBlockedIpAddress(host, allowLoopback)) {
      throw new HttpError(400, '사설·로컬·예약된 IP 주소는 웹훅으로 사용할 수 없습니다');
    }
    return {
      url,
      normalizedUrl: url.toString(),
      pinnedAddress: host,
      pinnedFamily: ipFamily,
    };
  }

  let resolved: { address: string; family: number }[];
  try {
    resolved = await dnsLookup(host, { all: true, verbatim: true });
  } catch {
    throw new HttpError(400, `호스트 DNS 조회에 실패했습니다: ${host}`);
  }
  if (resolved.length === 0) {
    throw new HttpError(400, `호스트 IP를 찾을 수 없습니다: ${host}`);
  }

  for (const entry of resolved) {
    if (isBlockedIpAddress(entry.address, allowLoopback)) {
      throw new HttpError(400, '사설·내부 네트워크 IP로 해석되는 주소는 웹훅으로 사용할 수 없습니다');
    }
  }

  const preferred = resolved.find((r) => r.family === 4) ?? resolved[0];
  return {
    url,
    normalizedUrl: url.toString(),
    pinnedAddress: preferred.address,
    pinnedFamily: preferred.family === 6 ? 6 : 4,
  };
}

export function validateWebhookEvents(raw: unknown): WebhookSubscribableEvent[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new HttpError(400, '최소 1개 이상의 웹훅 이벤트를 선택해 주세요');
  }
  const out: WebhookSubscribableEvent[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !ALLOWED_EVENTS.has(item)) {
      throw new HttpError(400, `지원하지 않는 웹훅 이벤트입니다: ${String(item)}`);
    }
    if (!out.includes(item as WebhookSubscribableEvent)) {
      out.push(item as WebhookSubscribableEvent);
    }
  }
  return out;
}

export function validateAuthHeader(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== 'string') {
    throw new HttpError(400, 'Authorization 헤더 형식이 올바르지 않습니다');
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > WEBHOOK_AUTH_HEADER_MAX) {
    throw new HttpError(400, `Authorization 헤더는 ${WEBHOOK_AUTH_HEADER_MAX}자 이하로 입력해 주세요`);
  }
  if (WEBHOOK_AUTH_HEADER_CONTROL_RE.test(trimmed)) {
    throw new HttpError(400, 'Authorization 헤더에 줄바꿈이나 제어 문자를 포함할 수 없습니다');
  }
  return trimmed;
}

// ── HMAC-SHA256 서명 ────────────────────────────────────────

export function signWebhookPayload(secret: string, timestampSec: number, rawBody: string): string {
  const digest = createHmac('sha256', secret).update(`${timestampSec}.${rawBody}`).digest('hex');
  return `sha256=${digest}`;
}

export function verifyWebhookSignature(
  secret: string,
  timestampSec: number,
  rawBody: string,
  signatureHeader: string,
): boolean {
  const expected = Buffer.from(signWebhookPayload(secret, timestampSec, rawBody));
  const given = Buffer.from(signatureHeader);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// ── 페이로드 조립 ───────────────────────────────────────────

function toAbsoluteDownloadUrl(rawUrl: string): string {
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) return rawUrl;
  return `${loadEnv().appOrigin}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;
}

async function loadResultManifest(storage: Storage, job: AssembleJob): Promise<Manifest | null> {
  const manifestFile = job.files.find((f) => f.path === 'manifest.json');
  if (!manifestFile) return null;
  try {
    return await storage.getJson<Manifest>(manifestFile.key);
  } catch {
    return null;
  }
}

export async function buildAssembleSucceededPayload(input: {
  storage: Storage;
  job: AssembleJob;
  episode?: Episode | null;
  manifest?: Manifest | null;
  deliveryId?: string;
}): Promise<AssembleSucceededWebhookPayload> {
  const env = loadEnv();
  const deliveryId = input.deliveryId ?? `whd_${randomBytes(8).toString('hex')}`;
  const sentAtMs = Date.now();
  const episode = input.episode ?? (await getEpisode(input.storage, input.job.episodeId));
  const take: Take =
    episode?.takes.find((t) => t.id === input.job.takeId) ?? {
      id: input.job.takeId,
      startAtMs: input.job.createdAtMs,
      stoppedAtMs: input.job.createdAtMs,
    };

  const manifest = input.manifest !== undefined ? input.manifest : await loadResultManifest(input.storage, input.job);
  const files: WebhookResultFile[] = await Promise.all(
    input.job.files.map(async (file) => {
      const signed = await input.storage.presignGet(
        file.key,
        file.path.split('/').pop(),
        WEBHOOK_DOWNLOAD_TTL_SEC,
      );
      return {
        path: file.path,
        size: file.size,
        sha256: file.sha256,
        downloadUrl: toAbsoluteDownloadUrl(signed),
      };
    }),
  );

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  return {
    version: 1,
    event: 'assemble.succeeded',
    deliveryId,
    sentAtMs,
    episode: {
      id: input.job.episodeId,
      name: episode?.name ?? manifest?.episode.name ?? input.job.episodeId,
    },
    take,
    job: {
      id: input.job.id,
      generation: input.job.generation,
      state: 'succeeded',
      createdAtMs: input.job.createdAtMs,
      startedAtMs: input.job.startedAtMs,
      finishedAtMs: input.job.finishedAtMs,
      resultPrefix: input.job.resultPrefix,
    },
    result: {
      resultPageUrl: `${env.appOrigin}/${input.job.episodeId}/result`,
      retentionDays: env.beta.resultRetentionDays,
      downloadExpiresAtMs: sentAtMs + WEBHOOK_DOWNLOAD_TTL_SEC * millisecondsInSecond,
      totalBytes,
      manifest,
      files,
    },
  };
}

export async function buildAssembleFailedPayload(input: {
  storage: Storage;
  job: AssembleJob;
  episode?: Episode | null;
  deliveryId?: string;
}): Promise<AssembleFailedWebhookPayload> {
  const env = loadEnv();
  const deliveryId = input.deliveryId ?? `whd_${randomBytes(8).toString('hex')}`;
  const sentAtMs = Date.now();
  const episode = input.episode ?? (await getEpisode(input.storage, input.job.episodeId));
  const take = episode?.takes.find((t) => t.id === input.job.takeId) ?? null;

  return {
    version: 1,
    event: 'assemble.failed',
    deliveryId,
    sentAtMs,
    episode: {
      id: input.job.episodeId,
      name: episode?.name ?? input.job.episodeId,
    },
    take,
    job: {
      id: input.job.id,
      generation: input.job.generation,
      state: 'failed',
      attempt: input.job.attempt,
      error: input.job.error,
      createdAtMs: input.job.createdAtMs,
      startedAtMs: input.job.startedAtMs,
      finishedAtMs: input.job.finishedAtMs,
    },
    resultPageUrl: `${env.appOrigin}/${input.job.episodeId}/result`,
  };
}

export function buildTestWebhookPayload(deliveryId = `whd_${randomBytes(8).toString('hex')}`): AssembleSucceededWebhookPayload {
  const env = loadEnv();
  const now = Date.now();
  const take: Take = {
    id: 't01',
    startAtMs: now - 60_000,
    stoppedAtMs: now,
  };
  return {
    version: 1,
    event: 'webhook.test',
    deliveryId,
    sentAtMs: now,
    episode: {
      id: 'sample-episode',
      name: '테스트 회차 (샘플 페이로드)',
    },
    take,
    job: {
      id: 'j_sample',
      generation: 1,
      state: 'succeeded',
      createdAtMs: now - 5_000,
      startedAtMs: now - 4_000,
      finishedAtMs: now,
      resultPrefix: 'results/sample-episode/t01/j_sample/',
    },
    result: {
      resultPageUrl: `${env.appOrigin}/dashboard`,
      retentionDays: env.beta.resultRetentionDays,
      downloadExpiresAtMs: now + WEBHOOK_DOWNLOAD_TTL_SEC * millisecondsInSecond,
      totalBytes: 0,
      manifest: {
        version: 1,
        episode: { id: 'sample-episode', name: '테스트 회차 (샘플 페이로드)' },
        take,
        durationMs: 60_000,
        maxSkewMs: 8,
        participants: [
          {
            id: 'p_sample_host',
            displayName: '진행자',
            role: 'host',
            folder: '진행자',
            files: [
              {
                path: '진행자/mic.wav',
                kind: 'mic',
                startOffsetMs: 0,
                durationMs: 60_000,
                recordedSkewMs: 8,
                warnings: [],
                sourceTrackIds: ['mic-01'],
              },
            ],
          },
        ],
        generatedAtMs: now,
      },
      files: [],
    },
    test: true,
  };
}

// ── 고정 IP HTTP POST 전송 ──────────────────────────────────

interface HttpAttemptResult {
  ok: boolean;
  retryable: boolean;
  httpStatus: number | null;
  error: string | null;
  responseSnippet: string | null;
}

function makePinnedLookup(address: string, family: 4 | 6): LookupFunction {
  return ((_hostname, options, callback) => {
    const opts = typeof options === 'object' && options !== null ? options : {};
    if (opts.all) {
      (callback as (err: NodeJS.ErrnoException | null, addresses: { address: string; family: number }[]) => void)(
        null,
        [{ address, family }],
      );
      return;
    }
    (callback as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)(null, address, family);
  }) as LookupFunction;
}

async function postJsonPinned(
  target: ValidatedWebhookTarget,
  headers: Record<string, string>,
  rawBody: string,
  timeoutMs = WEBHOOK_TIMEOUT_MS,
): Promise<HttpAttemptResult> {
  const isHttps = target.url.protocol === 'https:';
  const transport = isHttps ? https : http;
  const bodyBuf = Buffer.from(rawBody, 'utf8');
  const hostname = stripIpv6Brackets(target.url.hostname);
  const port = target.url.port ? Number(target.url.port) : isHttps ? 443 : 80;
  const path = `${target.url.pathname}${target.url.search}`;

  return new Promise<HttpAttemptResult>((resolvePromise) => {
    let settled = false;
    const finish = (result: HttpAttemptResult) => {
      if (settled) return;
      settled = true;
      resolvePromise(result);
    };

    const req = transport.request(
      {
        protocol: target.url.protocol,
        hostname,
        port,
        path,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': String(bodyBuf.byteLength),
        },
        lookup: makePinnedLookup(target.pinnedAddress, target.pinnedFamily),
        ...(isHttps ? { servername: isIP(hostname) ? undefined : hostname } : {}),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const chunks: Buffer[] = [];
        let collected = 0;

        const complete = () => {
          const snippetRaw = Buffer.concat(chunks).toString('utf8').replace(/\s+/g, ' ').trim();
          const responseSnippet = snippetRaw ? snippetRaw.slice(0, 300) : null;
          if (status >= 200 && status < 300) {
            finish({ ok: true, retryable: false, httpStatus: status, error: null, responseSnippet });
            return;
          }
          if (status >= 300 && status < 400) {
            finish({
              ok: false,
              retryable: false,
              httpStatus: status,
              error: `리다이렉트(${status})는 보안상 허용되지 않습니다. 최종 URL을 등록해 주세요`,
              responseSnippet,
            });
            return;
          }
          const retryable = status === 408 || status === 429 || status >= 500;
          finish({
            ok: false,
            retryable,
            httpStatus: status,
            error: `수신 서버가 HTTP ${status}을 반환했습니다`,
            responseSnippet,
          });
        };

        res.on('data', (chunk: Buffer) => {
          if (collected < MAX_RESPONSE_SNIPPET_BYTES) {
            const remaining = MAX_RESPONSE_SNIPPET_BYTES - collected;
            chunks.push(chunk.subarray(0, remaining));
            collected += Math.min(chunk.byteLength, remaining);
          }
          if (collected >= MAX_RESPONSE_SNIPPET_BYTES) {
            complete();
            res.destroy();
          }
        });

        res.on('end', complete);
        res.on('close', complete);
        res.on('error', (err) => {
          finish({
            ok: false,
            retryable: true,
            httpStatus: status || null,
            error: `응답 읽기 오류: ${err.message}`,
            responseSnippet: null,
          });
        });
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`요청 시간 초과 (${Math.round(timeoutMs / 1000)}초)`));
    });

    req.on('error', (err) => {
      finish({
        ok: false,
        retryable: true,
        httpStatus: null,
        error: err.message || '네트워크 전송 실패',
        responseSnippet: null,
      });
    });

    req.write(bodyBuf);
    req.end();
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
}

export async function deliverWebhook(input: {
  config: UserWebhookRecord;
  payload: WebhookPayload;
  episodeId: string | null;
  takeId: string | null;
  jobId: string | null;
  maxAttempts?: number;
  retryDelaysMs?: number[];
  timeoutMs?: number;
}): Promise<WebhookDelivery> {
  const createdAtMs = Date.now();
  const maxAttempts = Math.max(1, input.maxAttempts ?? 1);
  const delays = input.retryDelaysMs ?? WORKER_RETRY_DELAYS_MS;
  const rawBody = JSON.stringify(input.payload);

  let attempts = 0;
  let last: HttpAttemptResult = {
    ok: false,
    retryable: false,
    httpStatus: null,
    error: '전송을 시작하지 못했습니다',
    responseSnippet: null,
  };

  for (let i = 0; i < maxAttempts; i += 1) {
    if (i > 0) {
      const waitMs = delays[i] ?? delays[delays.length - 1] ?? 2_000;
      if (waitMs > 0) await sleep(waitMs);
    }
    attempts = i + 1;

    let target: ValidatedWebhookTarget;
    try {
      // 매 시도마다 DNS 재검증 후 고정 IP로 연결(DNS rebinding 방어)
      target = await validateWebhookUrl(input.config.url);
    } catch (error) {
      last = {
        ok: false,
        retryable: false,
        httpStatus: null,
        error: error instanceof Error ? error.message : String(error),
        responseSnippet: null,
      };
      break;
    }

    const timestampSec = Math.floor(Date.now() / 1000);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'User-Agent': 'OnAir-Webhook/1.0',
      'X-OnAir-Event': input.payload.event,
      'X-OnAir-Delivery': input.payload.deliveryId,
      'X-OnAir-Timestamp': String(timestampSec),
      'X-OnAir-Signature': signWebhookPayload(input.config.signingSecret, timestampSec, rawBody),
    };
    if (input.config.authHeader) {
      headers.Authorization = input.config.authHeader;
    }

    last = await postJsonPinned(target, headers, rawBody, input.timeoutMs ?? WEBHOOK_TIMEOUT_MS);
    if (last.ok || !last.retryable) break;
  }

  return recordWebhookDelivery({
    id: input.payload.deliveryId,
    userId: input.config.userId,
    event: input.payload.event,
    episodeId: input.episodeId,
    takeId: input.takeId,
    jobId: input.jobId,
    url: input.config.url,
    state: last.ok ? 'succeeded' : 'failed',
    attempts,
    httpStatus: last.httpStatus,
    error: last.error,
    responseSnippet: last.responseSnippet,
    createdAtMs,
    finishedAtMs: Date.now(),
  });
}

// ── 고수준 발송 진입점 (워커 · API 공용) ─────────────────────

export async function dispatchAssembleSucceededWebhook(input: {
  storage: Storage;
  job: AssembleJob;
  episode?: Episode | null;
  manifest?: Manifest | null;
  /** true이면 enabled/이벤트 필터와 무관하게 수동 재전송(미설정 시 HttpError 400) */
  force?: boolean;
  maxAttempts?: number;
}): Promise<WebhookDelivery | null> {
  const config = await getUserWebhook(input.job.ownerId);
  if (!config) {
    if (input.force) throw new HttpError(400, '먼저 대시보드에서 웹훅 URL을 설정해 주세요');
    return null;
  }
  if (!input.force && (!config.enabled || !config.events.includes('assemble.succeeded'))) {
    return null;
  }

  const payload = await buildAssembleSucceededPayload({
    storage: input.storage,
    job: input.job,
    episode: input.episode,
    manifest: input.manifest,
  });

  return deliverWebhook({
    config,
    payload,
    episodeId: input.job.episodeId,
    takeId: input.job.takeId,
    jobId: input.job.id,
    maxAttempts: input.maxAttempts ?? (input.force ? 1 : 3),
  });
}

export async function dispatchAssembleFailedWebhook(input: {
  storage: Storage;
  job: AssembleJob;
  episode?: Episode | null;
  force?: boolean;
  maxAttempts?: number;
}): Promise<WebhookDelivery | null> {
  const config = await getUserWebhook(input.job.ownerId);
  if (!config) {
    if (input.force) throw new HttpError(400, '먼저 대시보드에서 웹훅 URL을 설정해 주세요');
    return null;
  }
  if (!input.force && (!config.enabled || !config.events.includes('assemble.failed'))) {
    return null;
  }

  const payload = await buildAssembleFailedPayload({
    storage: input.storage,
    job: input.job,
    episode: input.episode,
  });

  return deliverWebhook({
    config,
    payload,
    episodeId: input.job.episodeId,
    takeId: input.job.takeId,
    jobId: input.job.id,
    maxAttempts: input.maxAttempts ?? (input.force ? 1 : 3),
  });
}

export async function sendTestWebhook(userId: string): Promise<WebhookDelivery> {
  const config = await getUserWebhook(userId);
  if (!config) {
    throw new HttpError(400, '저장된 웹훅 URL이 없습니다. 먼저 URL을 저장해 주세요');
  }
  const payload = buildTestWebhookPayload();
  return deliverWebhook({
    config,
    payload,
    episodeId: null,
    takeId: null,
    jobId: null,
    maxAttempts: 1,
  });
}

/** 녹화가 끝나 대본·요약이 준비되면 transcript.ready를 보낸다(이 이벤트를 구독했을 때만) */
export async function dispatchTranscriptReadyWebhook(input: {
  ownerId: string;
  episode: Episode;
  take: Take;
  transcript: TranscriptView;
}): Promise<WebhookDelivery | null> {
  const config = await getUserWebhook(input.ownerId);
  if (!config || !config.enabled || !config.events.includes('transcript.ready')) return null;
  const payload: TranscriptReadyWebhookPayload = {
    version: 1,
    event: 'transcript.ready',
    deliveryId: `whd_${randomBytes(8).toString('hex')}`,
    sentAtMs: Date.now(),
    episode: { id: input.episode.id, name: input.episode.name },
    take: input.take,
    transcript: input.transcript,
  };
  return deliverWebhook({
    config,
    payload,
    episodeId: input.episode.id,
    takeId: input.take.id,
    jobId: null,
    maxAttempts: 3,
  });
}
