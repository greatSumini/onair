// 조각·회차·완성본을 두는 저장소. 배포는 Cloudflare R2, 개발은 로컬 폴더이고 둘이 같은 인터페이스다. API·워커·CLI가 함께 쓴다.
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { loadEnv, type Env } from './env';
import { signDevDownload, signDevUpload } from './token';

export interface StoredObject {
  key: string;
  size: number;
}

export interface PresignPutOptions {
  contentLength?: number;
}

export interface StorageTransferOptions {
  signal?: AbortSignal;
}

export interface Storage {
  readonly kind: 'local' | 'r2';
  putBytes(key: string, body: Uint8Array, contentType?: string): Promise<void>;
  /** 없으면 null */
  getBytes(key: string): Promise<Uint8Array | null>;
  putJson(key: string, value: unknown): Promise<void>;
  getJson<T>(key: string): Promise<T | null>;
  /** prefix 아래 모든 객체(하위 폴더 포함) */
  list(prefix: string): Promise<StoredObject[]>;
  /** 브라우저가 본문을 PUT 할 주소. 로컬 저장소는 `/api/dev-upload?…` 상대 경로를 준다 */
  presignPut(key: string, options?: PresignPutOptions): Promise<string>;
  /** 브라우저가 완성 파일을 GET 할 주소. 로컬 저장소는 `/api/dev-download?…` 상대 경로를 준다 */
  presignGet(key: string, downloadFilename?: string, expiresInSec?: number): Promise<string>;
  /** 대용량 파일을 메모리 적재 없이 스트리밍(R2는 멀티파트)으로 올리고 업로드된 바이트 수를 돌려준다 */
  uploadFile(filePath: string, key: string, contentType?: string, options?: StorageTransferOptions): Promise<number>;
  /** 객체 존재 여부와 크기만 확인한다(없으면 null) */
  head(key: string): Promise<{ size: number } | null>;
  /** 객체를 파일로 받는다. 폴더는 만들어 준다 */
  downloadTo(key: string, filePath: string, options?: StorageTransferOptions): Promise<void>;
  deleteMany(keys: string[]): Promise<void>;
}

export function resolveLocalStoragePath(dir: string, key: string): string {
  const root = resolve(dir);
  const full = resolve(root, key);
  if (full !== root && !full.startsWith(root + sep)) throw new Error('저장소 밖 경로');
  return full;
}

function localStorage(dir: string): Storage {
  const root = resolve(dir);
  const pathOf = (key: string) => resolveLocalStoragePath(root, key);
  async function walk(folder: string, out: StoredObject[]): Promise<void> {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) await walk(full, out);
      else out.push({ key: relative(root, full).split(sep).join('/'), size: (await stat(full)).size });
    }
  }
  const storage: Storage = {
    kind: 'local',
    async putBytes(key, body) {
      const file = pathOf(key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, body);
    },
    async getBytes(key) {
      return readFile(pathOf(key)).catch(() => null);
    },
    putJson: (key, value) => storage.putBytes(key, Buffer.from(JSON.stringify(value, null, 2))),
    async getJson<T>(key: string) {
      const bytes = await storage.getBytes(key);
      return bytes ? (JSON.parse(Buffer.from(bytes).toString()) as T) : null;
    },
    async list(prefix) {
      const out: StoredObject[] = [];
      await walk(root, out);
      return out.filter((o) => o.key.startsWith(prefix)).sort((a, b) => a.key.localeCompare(b.key));
    },
    async presignPut(key) {
      return `/api/dev-upload?key=${encodeURIComponent(key)}&sig=${signDevUpload(key)}`;
    },
    async presignGet(key, downloadFilename) {
      const params = new URLSearchParams({ key, sig: signDevDownload(key) });
      if (downloadFilename) params.set('name', downloadFilename);
      return `/api/dev-download?${params.toString()}`;
    },
    async uploadFile(filePath, key, _contentType, options) {
      if (options?.signal?.aborted) throw options.signal.reason ?? new Error('업로드가 중단되었습니다');
      const dest = pathOf(key);
      await mkdir(dirname(dest), { recursive: true });
      await pipeline(
        createReadStream(filePath),
        createWriteStream(dest),
        options?.signal ? { signal: options.signal } : {},
      );
      return (await stat(dest)).size;
    },
    async head(key) {
      const info = await stat(pathOf(key)).catch(() => null);
      return info && info.isFile() ? { size: info.size } : null;
    },
    async downloadTo(key, filePath, options) {
      if (options?.signal?.aborted) throw options.signal.reason ?? new Error('다운로드가 중단되었습니다');
      const src = pathOf(key);
      const info = await stat(src).catch(() => null);
      if (!info || !info.isFile()) throw new Error(`없는 객체: ${key}`);
      await mkdir(dirname(filePath), { recursive: true });
      await pipeline(
        createReadStream(src),
        createWriteStream(filePath),
        options?.signal ? { signal: options.signal } : {},
      );
    },
    async deleteMany(keys) {
      for (const key of keys) await rm(pathOf(key), { force: true });
    },
  };
  return storage;
}

export function contentDisposition(filename: string): string {
  const clean = filename.replace(/[\r\n/\\]/g, '_');
  const ascii = clean.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

export function contentTypeOf(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

function r2Storage(config: Extract<Env['storage'], { kind: 'r2' }>): Storage {
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // AWS SDK 3.x의 기본 CRC32 자동 주입이 R2 멀티파트·Presigned URL과 충돌하는 것을 막는다
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  const Bucket = config.bucket;
  const isMissing = (error: unknown) => {
    const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
    return e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404;
  };
  const storage: Storage = {
    kind: 'r2',
    async putBytes(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }));
    },
    async getBytes(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        return res.Body ? await res.Body.transformToByteArray() : null;
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    putJson: (key, value) => storage.putBytes(key, Buffer.from(JSON.stringify(value)), 'application/json'),
    async getJson<T>(key: string) {
      const bytes = await storage.getBytes(key);
      return bytes ? (JSON.parse(Buffer.from(bytes).toString()) as T) : null;
    },
    async list(prefix) {
      const out: StoredObject[] = [];
      let token: string | undefined;
      do {
        const res = await client.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken: token }));
        for (const o of res.Contents ?? []) if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0 });
        token = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (token);
      return out;
    },
    presignPut: (key, options) => {
      const signLength =
        process.env.R2_SIGN_CONTENT_LENGTH === 'true' &&
        options?.contentLength !== undefined &&
        Number.isSafeInteger(options.contentLength) &&
        options.contentLength >= 0;
      return getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket,
          Key: key,
          ...(signLength ? { ContentLength: options.contentLength } : {}),
        }),
        { expiresIn: 3600 },
      );
    },
    presignGet: (key, downloadFilename, expiresInSec = 3600) =>
      getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ...(downloadFilename ? { ResponseContentDisposition: contentDisposition(downloadFilename) } : {}),
        }),
        { expiresIn: expiresInSec },
      ),
    async uploadFile(filePath, key, contentType, options) {
      if (options?.signal?.aborted) throw options.signal.reason ?? new Error('업로드가 중단되었습니다');
      const { size } = await stat(filePath);
      const stream = createReadStream(filePath);
      const abortController = new AbortController();
      const onAbort = () => abortController.abort(options?.signal?.reason);
      options?.signal?.addEventListener('abort', onAbort, { once: true });
      try {
        if (options?.signal?.aborted) abortController.abort(options.signal.reason);
        const upload = new Upload({
          client,
          params: {
            Bucket,
            Key: key,
            Body: stream,
            ...(contentType ? { ContentType: contentType } : {}),
          },
          partSize: 16 * 1024 * 1024,
          queueSize: 4,
          leavePartsOnError: false,
          abortController,
        });
        await upload.done();
        return size;
      } finally {
        options?.signal?.removeEventListener('abort', onAbort);
        stream.destroy();
      }
    },
    async head(key) {
      try {
        const res = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return { size: res.ContentLength ?? 0 };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async downloadTo(key, filePath, options) {
      if (options?.signal?.aborted) throw options.signal.reason ?? new Error('다운로드가 중단되었습니다');
      const res = await client.send(
        new GetObjectCommand({ Bucket, Key: key }),
        options?.signal ? { abortSignal: options.signal } : undefined,
      );
      if (!res.Body) throw new Error(`없는 객체: ${key}`);
      await mkdir(dirname(filePath), { recursive: true });
      await pipeline(
        res.Body as Readable,
        createWriteStream(filePath),
        options?.signal ? { signal: options.signal } : {},
      );
    },
    async deleteMany(keys) {
      for (let i = 0; i < keys.length; i += 1000) {
        await client.send(
          new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })) } }),
        );
      }
    },
  };
  return storage;
}

let cached: Storage | null = null;

export function getStorage(): Storage {
  if (cached) return cached;
  const env = loadEnv();
  cached = env.storage.kind === 'r2' ? r2Storage(env.storage) : localStorage(env.storage.dir);
  return cached;
}

export function resetStorageForTest(): void {
  cached = null;
}
