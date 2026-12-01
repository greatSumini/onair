import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { openChunkStore, type ChunkRef } from './chunk-store';

function withMockNavigator<T>(value: unknown, fn: () => Promise<T>): Promise<T> {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value,
    configurable: true,
    writable: true,
  });
  return fn().finally(() => {
    if (original) {
      Object.defineProperty(globalThis, 'navigator', original);
    } else {
      delete (globalThis as { navigator?: unknown }).navigator;
    }
  });
}

function makeThrowingWritableOpfsRoot(writeError: Error): FileSystemDirectoryHandle {
  const makeDir = (): FileSystemDirectoryHandle => {
    const subDirs = new Map<string, FileSystemDirectoryHandle>();
    const dir = {
      kind: 'directory' as const,
      name: 'dir',
      async getDirectoryHandle(name: string, options?: FileSystemGetDirectoryOptions) {
        let child = subDirs.get(name);
        if (!child) {
          if (!options?.create) throw new DOMException('Not found', 'NotFoundError');
          child = makeDir();
          subDirs.set(name, child);
        }
        return child;
      },
      async getFileHandle(name: string, options?: FileSystemGetFileOptions) {
        if (!options?.create) throw new DOMException('Not found', 'NotFoundError');
        return {
          kind: 'file' as const,
          name,
          async createWritable() {
            throw writeError;
          },
          async getFile() {
            throw new DOMException('Not found', 'NotFoundError');
          },
        } as unknown as FileSystemFileHandle;
      },
      async removeEntry() {
        throw new DOMException('Not found', 'NotFoundError');
      },
      async *entries(): AsyncIterableIterator<[string, FileSystemHandle]> {
        for (const [name, handle] of subDirs.entries()) {
          yield [name, handle];
        }
      },
      async *keys(): AsyncIterableIterator<string> {
        for (const name of subDirs.keys()) yield name;
      },
    };
    return dir as unknown as FileSystemDirectoryHandle;
  };
  return makeDir();
}

describe('openChunkStore', () => {
  it('navigator.storage가 없으면 메모리 저장소로 폴백하고 onDegraded를 호출하며 put/get/listPending/remove가 동작한다', async () => {
    const reasons: unknown[] = [];

    await withMockNavigator({}, async () => {
      const store = await openChunkStore({
        onDegraded: (reason) => reasons.push(reason),
      });

      assert.equal(store.degraded, true);
      assert.equal(reasons.length, 1);

      const ref0: ChunkRef = { episodeId: 'ep-1', takeId: 't01', participantId: 'p1', trackId: 'mic-01', item: 0 };
      const ref1: ChunkRef = { episodeId: 'ep-1', takeId: 't01', participantId: 'p1', trackId: 'mic-01', item: 1 };
      const refMeta: ChunkRef = { episodeId: 'ep-1', takeId: 't01', participantId: 'p1', trackId: 'mic-01', item: 'meta' };
      const otherEp: ChunkRef = { episodeId: 'ep-2', takeId: 't01', participantId: 'p1', trackId: 'mic-01', item: 0 };

      await store.put(refMeta, new Blob(['{"meta":1}']));
      await store.put(ref1, new Blob(['chunk-1']));
      await store.put(ref0, new Blob(['chunk-0']));
      await store.put(otherEp, new Blob(['other']));

      const got0 = await store.get(ref0);
      assert.ok(got0);
      assert.equal(await got0.text(), 'chunk-0');

      const pending = await store.listPending('ep-1');
      assert.deepEqual(
        pending.map((p) => p.ref.item),
        [0, 1, 'meta'],
      );
      assert.equal(pending[0].size, 7);

      await store.remove(ref0);
      assert.equal(await store.get(ref0), null);
      // 없는 항목을 다시 지워도 오류 없이 통과
      await store.remove(ref0);

      const afterRemove = await store.listPending('ep-1');
      assert.deepEqual(
        afterRemove.map((p) => p.ref.item),
        [1, 'meta'],
      );
    });
  });

  it('OPFS createWritable()가 throw하면 degraded=true와 onDegraded가 호출되고 메모리에 blob이 보존된다', async () => {
    const writeError = new DOMException('Quota exceeded', 'QuotaExceededError');
    const opfsRoot = makeThrowingWritableOpfsRoot(writeError);
    const reasons: unknown[] = [];

    await withMockNavigator(
      {
        storage: {
          async getDirectory() {
            return opfsRoot;
          },
        },
      },
      async () => {
        const store = await openChunkStore({
          onDegraded: (reason) => reasons.push(reason),
        });

        assert.equal(store.degraded, false);
        assert.equal(reasons.length, 0);

        const ref: ChunkRef = { episodeId: 'ep-9', takeId: 't01', participantId: 'p1', trackId: 'cam-01', item: 0 };
        const payload = new Blob(['fallback-video-chunk']);

        await store.put(ref, payload);

        assert.equal(store.degraded, true);
        assert.equal(reasons.length, 1);
        assert.equal(reasons[0], writeError);

        const stored = await store.get(ref);
        assert.ok(stored);
        assert.equal(await stored.text(), 'fallback-video-chunk');

        const pending = await store.listPending('ep-9');
        assert.equal(pending.length, 1);
        assert.deepEqual(pending[0].ref, ref);
        assert.equal(pending[0].size, payload.size);
      },
    );
  });
});
