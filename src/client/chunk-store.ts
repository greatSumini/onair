// 아직 올리지 못한 조각을 탭 안 저장소(OPFS)에 두는 곳. 탭이 죽어도 같은 링크로 다시 들어오면 이어 올릴 수 있게 한다.
import { chunkName, META_NAME } from '@/shared/keys';
import type { TrackId, UploadItem } from '@/shared/types';

export interface ChunkRef {
  episodeId: string;
  takeId: string;
  participantId: string;
  trackId: TrackId;
  item: UploadItem;
}

export interface PendingChunk {
  ref: ChunkRef;
  size: number;
  /** 파일의 lastModified (epoch ms, 로컬 시계) */
  savedAtMs: number;
}

export interface OpenChunkStoreOptions {
  /** OPFS를 열지 못하거나 쓰기 실패로 메모리 저장소로 폴백될 때 호출 */
  onDegraded?: (reason: unknown) => void;
}

export interface ChunkStore {
  /** OPFS를 못 열었거나 쓰기 실패로 메모리 폴백 중이면 true */
  readonly degraded: boolean;
  /** 같은 ref가 있으면 덮어쓴다 (meta는 시작·종료 때 두 번 쓴다) */
  put(ref: ChunkRef, blob: Blob): Promise<void>;
  /** 없으면 null */
  get(ref: ChunkRef): Promise<Blob | null>;
  /** 없어도 오류 없이 지나간다 */
  remove(ref: ChunkRef): Promise<void>;
  /** 이 회차에서 아직 남아 있는(=안 올라간) 항목 전부. take·트랙·번호 순, meta는 그 트랙의 마지막 */
  listPending(episodeId: string): Promise<PendingChunk[]>;
}

const ROOT_DIR = 'podcast-room';
const CHUNK_FILE = /^(\d{6})\.bin$/;

const fileNameOf = (item: UploadItem) => (item === 'meta' ? META_NAME : chunkName(item));
/** 폴더 경로 (episode → take → participant → track) */
const dirPathOf = (ref: ChunkRef) => [ref.episodeId, ref.takeId, ref.participantId, ref.trackId];
const memoryKeyOf = (ref: ChunkRef) => [...dirPathOf(ref), fileNameOf(ref.item)].join('/');

function itemFromFileName(name: string): UploadItem | null {
  if (name === META_NAME) return 'meta';
  const m = CHUNK_FILE.exec(name);
  return m ? Number(m[1]) : null;
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** take → 참가자 → 트랙 → 번호 순. meta는 그 트랙의 마지막 */
function comparePending(a: PendingChunk, b: PendingChunk): number {
  const x = a.ref;
  const y = b.ref;
  const byPath =
    compareText(x.takeId, y.takeId) || compareText(x.participantId, y.participantId) || compareText(x.trackId, y.trackId);
  if (byPath) return byPath;
  if (x.item === y.item) return 0;
  if (x.item === 'meta') return 1;
  if (y.item === 'meta') return -1;
  return x.item - y.item;
}

const isNotFound = (error: unknown) =>
  error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'TypeMismatchError');

let warned = false;
function warnFallback(reason: unknown) {
  if (warned) return;
  warned = true;
  console.warn('[chunk-store] 탭 저장소(OPFS)를 쓸 수 없어 메모리에 둡니다. 탭이 닫히면 올리지 못한 조각을 잃습니다.', reason);
}

interface MemoryEntry {
  ref: ChunkRef;
  blob: Blob;
  savedAtMs: number;
}

/** OPFS를 못 쓸 때 대신 쓰는 메모리 저장소. OPFS 저장소도 쓰기 실패한 항목을 여기에 둔다 */
class MemoryChunkStore implements ChunkStore {
  readonly degraded = true;
  readonly entries = new Map<string, MemoryEntry>();

  async put(ref: ChunkRef, blob: Blob): Promise<void> {
    this.entries.set(memoryKeyOf(ref), { ref: { ...ref }, blob, savedAtMs: Date.now() });
  }

  async get(ref: ChunkRef): Promise<Blob | null> {
    return this.entries.get(memoryKeyOf(ref))?.blob ?? null;
  }

  async remove(ref: ChunkRef): Promise<void> {
    this.entries.delete(memoryKeyOf(ref));
  }

  async listPending(episodeId: string): Promise<PendingChunk[]> {
    const result: PendingChunk[] = [];
    for (const entry of this.entries.values()) {
      if (entry.ref.episodeId !== episodeId) continue;
      result.push({ ref: { ...entry.ref }, size: entry.blob.size, savedAtMs: entry.savedAtMs });
    }
    return result.sort(comparePending);
  }
}

class OpfsChunkStore implements ChunkStore {
  private readonly memory = new MemoryChunkStore();
  private _degraded = false;
  /** 폴더를 만들고 지우는 작업이 서로 끼어들지 않게(빈 폴더 정리 중 같은 폴더에 쓰기) put·remove·list를 한 줄로 세운다 */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly root: FileSystemDirectoryHandle,
    private readonly onDegraded?: (reason: unknown) => void,
  ) {}

  get degraded(): boolean {
    return this._degraded;
  }

  private serial<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** 트랙 폴더까지 내려간다. create=false면 없을 때 null */
  private async trackDir(ref: ChunkRef, create: boolean): Promise<FileSystemDirectoryHandle | null> {
    let dir = this.root;
    try {
      for (const name of dirPathOf(ref)) dir = await dir.getDirectoryHandle(name, { create });
      return dir;
    } catch (error) {
      if (!create && isNotFound(error)) return null;
      throw error;
    }
  }

  put(ref: ChunkRef, blob: Blob): Promise<void> {
    return this.serial(async () => {
      try {
        const dir = await this.trackDir(ref, true);
        const file = await dir!.getFileHandle(fileNameOf(ref.item), { create: true });
        const writable = await file.createWritable();
        try {
          await writable.write(blob);
          await writable.close();
        } catch (error) {
          await writable.abort().catch(() => undefined);
          throw error;
        }
        await this.memory.remove(ref);
      } catch (error) {
        // 용량·권한 오류여도 녹화는 계속돼야 한다
        warnFallback(error);
        this._degraded = true;
        this.onDegraded?.(error);
        await this.memory.put(ref, blob);
      }
    });
  }

  async get(ref: ChunkRef): Promise<Blob | null> {
    const inMemory = await this.memory.get(ref);
    if (inMemory) return inMemory;
    try {
      const dir = await this.trackDir(ref, false);
      if (!dir) return null;
      const file = await dir.getFileHandle(fileNameOf(ref.item));
      return await file.getFile();
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  remove(ref: ChunkRef): Promise<void> {
    return this.serial(async () => {
      await this.memory.remove(ref);
      // 루트부터 트랙 폴더까지의 핸들을 모아 둔다 (빈 폴더를 아래부터 지우려고)
      const chain: FileSystemDirectoryHandle[] = [this.root];
      try {
        for (const name of dirPathOf(ref)) chain.push(await chain[chain.length - 1].getDirectoryHandle(name));
      } catch {
        return; // 폴더가 없으면 지울 것도 없다
      }
      try {
        await chain[chain.length - 1].removeEntry(fileNameOf(ref.item));
      } catch (error) {
        if (!isNotFound(error)) console.warn('[chunk-store] 조각 삭제 실패', error);
        return;
      }
      // 빈 폴더 정리. 실패해도 무시한다
      const names = dirPathOf(ref);
      try {
        for (let i = chain.length - 1; i >= 1; i--) {
          if (!(await isEmptyDir(chain[i]))) break;
          await chain[i - 1].removeEntry(names[i - 1]);
        }
      } catch {
        // 무시
      }
    });
  }

  listPending(episodeId: string): Promise<PendingChunk[]> {
    return this.serial(async () => {
      const byKey = new Map<string, PendingChunk>();
      let episodeDir: FileSystemDirectoryHandle | null = null;
      try {
        episodeDir = await this.root.getDirectoryHandle(episodeId);
      } catch (error) {
        if (!isNotFound(error)) console.warn('[chunk-store] 저장된 조각 목록을 읽지 못했습니다', error);
      }
      if (episodeDir) {
        for await (const [takeId, takeDir] of subDirs(episodeDir)) {
          for await (const [participantId, participantDir] of subDirs(takeDir)) {
            for await (const [trackId, trackDir] of subDirs(participantDir)) {
              for await (const [name, handle] of trackDir.entries()) {
                if (handle.kind !== 'file') continue;
                const item = itemFromFileName(name);
                if (item === null) continue;
                try {
                  const file = await (handle as FileSystemFileHandle).getFile();
                  const ref: ChunkRef = { episodeId, takeId, participantId, trackId, item };
                  byKey.set(memoryKeyOf(ref), { ref, size: file.size, savedAtMs: file.lastModified });
                } catch {
                  // 읽는 사이 지워졌으면 건너뛴다
                }
              }
            }
          }
        }
      }
      for (const pending of await this.memory.listPending(episodeId)) byKey.set(memoryKeyOf(pending.ref), pending);
      return [...byKey.values()].sort(comparePending);
    });
  }
}

async function* subDirs(dir: FileSystemDirectoryHandle): AsyncGenerator<[string, FileSystemDirectoryHandle]> {
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'directory') yield [name, handle as FileSystemDirectoryHandle];
  }
}

async function isEmptyDir(dir: FileSystemDirectoryHandle): Promise<boolean> {
  for await (const _ of dir.keys()) {
    void _;
    return false;
  }
  return true;
}

/**
 * OPFS(navigator.storage.getDirectory()) 구현. 폴더 구조: podcast-room/{episodeId}/{takeId}/{participantId}/{trackId}/{000001.bin|meta.json}
 * (파일 이름은 @/shared/keys의 chunkName·META_NAME을 쓴다). 쓰기는 createWritable()로 한다.
 * OPFS를 못 쓰는 환경(권한·용량 오류)에서는 메모리 Map으로 대신하되 console.warn을 한 번 남긴다 — 녹화 자체는 계속돼야 한다.
 * 빈 폴더는 remove 때 정리한다(실패해도 무시).
 */
export async function openChunkStore(options?: OpenChunkStoreOptions): Promise<ChunkStore> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
      throw new Error('navigator.storage.getDirectory 없음');
    }
    const opfsRoot = await navigator.storage.getDirectory();
    const root = await opfsRoot.getDirectoryHandle(ROOT_DIR, { create: true });
    return new OpfsChunkStore(root, options?.onDegraded);
  } catch (error) {
    warnFallback(error);
    options?.onDegraded?.(error);
    return new MemoryChunkStore();
  }
}
