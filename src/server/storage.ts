// 조각·회차 정보를 두는 저장소. 배포는 Cloudflare R2, 개발은 로컬 폴더이고 둘이 같은 인터페이스다. API 라우트와 CLI가 함께 쓴다.
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { loadEnv, type Env } from './env';
import { signDevUpload } from './token';

export interface StoredObject {
  key: string;
  size: number;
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
  presignPut(key: string): Promise<string>;
  /** 브라우저가 완성 파일을 GET 할 주소. 로컬 저장소는 `/api/dev-download?…` 상대 경로를 준다 */
  presignGet(key: string, downloadFilename?: string): Promise<string>;
  /** 대용량 파일을 메모리 적재 없이 스트리밍(R2는 멀티파트)으로 올리고 업로드된 바이트 수를 돌려준다 */
  uploadFile(filePath: string, key: string, contentType?: string): Promise<number>;
  /** 객체 존재 여부와 크기만 확인한다(없으면 null) */
  head(key: string): Promise<{ size: number } | null>;
  /** 객체를 파일로 받는다. 폴더는 만들어 준다 */
  downloadTo(key: string, filePath: string): Promise<void>;
  deleteMany(keys: string[]): Promise<void>;
}

function localStorage(dir: string): Storage {
  const root = resolve(dir);
  const pathOf = (key: string) => {
    const full = resolve(root, key);
    if (full !== root && !full.startsWith(root + sep)) throw new Error('저장소 밖 경로');
    return full;
  };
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
    async presignGet(_key, _downloadFilename) {
      throw new Error('미구현');
    },
    async uploadFile(_filePath, _key, _contentType) {
      throw new Error('미구현');
    },
    async head(_key) {
      throw new Error('미구현');
    },
    async downloadTo(key, filePath) {
      const bytes = await storage.getBytes(key);
      if (!bytes) throw new Error(`없는 객체: ${key}`);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, bytes);
    },
    async deleteMany(keys) {
      for (const key of keys) await rm(pathOf(key), { force: true });
    },
  };
  return storage;
}

function r2Storage(config: Extract<Env['storage'], { kind: 'r2' }>): Storage {
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  const Bucket = config.bucket;
  const isMissing = (error: unknown) => {
    const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
    return e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404;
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
    presignPut: (key) => getSignedUrl(client, new PutObjectCommand({ Bucket, Key: key }), { expiresIn: 3600 }),
    presignGet: async (_key, _downloadFilename) => {
      throw new Error('미구현');
    },
    uploadFile: async (_filePath, _key, _contentType) => {
      throw new Error('미구현');
    },
    head: async (_key) => {
      throw new Error('미구현');
    },
    async downloadTo(key, filePath) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      if (!res.Body) throw new Error(`없는 객체: ${key}`);
      await mkdir(dirname(filePath), { recursive: true });
      await pipeline(res.Body as Readable, createWriteStream(filePath));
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
