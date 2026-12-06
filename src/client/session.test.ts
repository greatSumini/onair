import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Episode, JoinResponse, UploadSnapshot } from '@/shared/types';
import type { Signal } from '@/shared/signals';
import type { Call, CallOptions } from './call';
import type { ChunkStore, OpenChunkStoreOptions } from './chunk-store';
import type { ServerClock } from './clock';
import { startSession, type SessionDeps } from './session';
import type { Uploader } from './uploader';

function makeFakeTrack(kind: 'audio' | 'video', deviceId: string): MediaStreamTrack {
  const target = new EventTarget();
  let readyState: MediaStreamTrackState = 'live';
  const track = {
    kind,
    label: `${kind}-${deviceId}`,
    enabled: true,
    get readyState() {
      return readyState;
    },
    getSettings: () => ({ deviceId }),
    stop() {
      readyState = 'ended';
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };
  return track as unknown as MediaStreamTrack;
}

function makeFakeClock(): ServerClock {
  return {
    offsetMs: 0,
    rttMs: 10,
    now: () => Date.now(),
    fromPerf: (ms) => performance.timeOrigin + ms,
    msUntil: (atMs) => atMs - Date.now(),
  };
}

function makeFakeJoinResponse(): JoinResponse {
  const episode: Episode = {
    id: 'ep-test',
    name: '테스트 회차',
    createdAtMs: 1_700_000_000_000,
    takes: [],
  };
  return {
    role: 'host',
    episode,
    participantId: 'p-host',
    participantToken: 'ptok-123',
    livekitUrl: 'ws://127.0.0.1:7880',
    livekitToken: 'lk-token',
  };
}

function makeFakeStore(degraded = false): ChunkStore {
  return {
    degraded,
    async put() {},
    async get() {
      return null;
    },
    async remove() {},
    async listPending() {
      return [];
    },
  };
}

function makeFakeUploader(): { uploader: Uploader; disposed: () => number } {
  let disposeCount = 0;
  const emptySnapshot: UploadSnapshot = {
    tracks: [],
    pendingCount: 0,
    pendingBytes: 0,
    oldestPendingAgeMs: 0,
    online: true,
    failedCount: 0,
    authExpired: false,
  };
  const uploader: Uploader = {
    async enqueue() {},
    markTrackEnded() {},
    async resumePending() {
      return 0;
    },
    snapshot: () => emptySnapshot,
    dispose() {
      disposeCount += 1;
    },
  };
  return { uploader, disposed: () => disposeCount };
}

function makeFakeCall(overrides?: Partial<Call>): { call: Call; disconnected: () => number } {
  let disconnectCount = 0;
  const call: Call = {
    async publishMic() {},
    async publishCam() {},
    async publishScreen() {},
    async unpublishScreen() {},
    async setMicMuted() {},
    async setCamOff() {},
    async setCamBackground() {},
    async sendSignal() {},
    peers: () => [],
    async disconnect() {
      disconnectCount += 1;
    },
    ...overrides,
  };
  return { call, disconnected: () => disconnectCount };
}

function baseDeps(overrides: Partial<SessionDeps>): Partial<SessionDeps> {
  return {
    syncClock: async () => makeFakeClock(),
    join: async () => makeFakeJoinResponse(),
    openChunkStore: async () => makeFakeStore(false),
    ...overrides,
  };
}

describe('startSession', () => {
  it('connectCall이 실패하면 uploader.dispose()를 호출한다', async () => {
    const { uploader, disposed } = makeFakeUploader();
    const check = {
      displayName: '진행자',
      mic: makeFakeTrack('audio', 'mic-1'),
      cam: makeFakeTrack('video', 'cam-1'),
    };

    await assert.rejects(
      () =>
        startSession({
          episodeId: 'ep-test',
          token: '',
          check,
          deps: baseDeps({
            createUploader: () => uploader,
            connectCall: async () => {
              throw new Error('livekit connect failed');
            },
          }),
        }),
      /livekit connect failed/,
    );

    assert.equal(disposed(), 1);
  });

  it('publishMic이 실패하면 call.disconnect()와 uploader.dispose()를 모두 호출한다', async () => {
    const { uploader, disposed } = makeFakeUploader();
    const { call, disconnected } = makeFakeCall({
      async publishMic() {
        throw new Error('mic publish failed');
      },
    });
    const check = {
      displayName: '진행자',
      mic: makeFakeTrack('audio', 'mic-1'),
      cam: makeFakeTrack('video', 'cam-1'),
    };

    await assert.rejects(
      () =>
        startSession({
          episodeId: 'ep-test',
          token: '',
          check,
          deps: baseDeps({
            createUploader: () => uploader,
            connectCall: async () => call,
          }),
        }),
      /mic publish failed/,
    );

    assert.equal(disconnected(), 1);
    assert.equal(disposed(), 1);
  });

  it('publishCam이 실패하면 call.disconnect()와 uploader.dispose()를 모두 호출한다', async () => {
    const { uploader, disposed } = makeFakeUploader();
    const { call, disconnected } = makeFakeCall({
      async publishCam() {
        throw new Error('cam publish failed');
      },
    });
    const check = {
      displayName: '진행자',
      mic: makeFakeTrack('audio', 'mic-1'),
      cam: makeFakeTrack('video', 'cam-1'),
    };

    await assert.rejects(
      () =>
        startSession({
          episodeId: 'ep-test',
          token: '',
          check,
          deps: baseDeps({
            createUploader: () => uploader,
            connectCall: async () => call,
          }),
        }),
      /cam publish failed/,
    );

    assert.equal(disconnected(), 1);
    assert.equal(disposed(), 1);
  });

  it('store.degraded=true로 시작하면 session 상태에 storageDegraded=true가 반영된다', async () => {
    const { uploader } = makeFakeUploader();
    const { call } = makeFakeCall();
    const check = {
      displayName: '진행자',
      mic: makeFakeTrack('audio', 'mic-1'),
      cam: makeFakeTrack('video', 'cam-1'),
    };

    const session = await startSession({
      episodeId: 'ep-test',
      token: '',
      check,
      deps: baseDeps({
        openChunkStore: async () => makeFakeStore(true),
        createUploader: () => uploader,
        connectCall: async () => call,
      }),
    });

    try {
      assert.equal(session.getState().storageDegraded, true);
    } finally {
      await session.leave();
    }
  });

  it('세션 시작 뒤 뒤늦게 onDegraded가 호출되면 storageDegraded=true로 갱신되고 구독자에게 알린다', async () => {
    const { uploader } = makeFakeUploader();
    const { call } = makeFakeCall();
    let capturedOnDegraded: OpenChunkStoreOptions['onDegraded'];
    const check = {
      displayName: '진행자',
      mic: makeFakeTrack('audio', 'mic-1'),
      cam: makeFakeTrack('video', 'cam-1'),
    };

    const session = await startSession({
      episodeId: 'ep-test',
      token: '',
      check,
      deps: baseDeps({
        openChunkStore: async (opts) => {
          capturedOnDegraded = opts?.onDegraded;
          return makeFakeStore(false);
        },
        createUploader: () => uploader,
        connectCall: async () => call,
      }),
    });

    try {
      assert.equal(session.getState().storageDegraded, false);
      let notified = 0;
      const unsubscribe = session.subscribe(() => {
        notified += 1;
      });
      assert.ok(capturedOnDegraded);
      capturedOnDegraded(new Error('disk full'));
      unsubscribe();

      assert.equal(session.getState().storageDegraded, true);
      assert.equal(notified, 1);
    } finally {
      await session.leave();
    }
  });

  it('입장 후 마이크 트랙이 ended되면 lostTracks와 notice가 갱신되고 leave 후에는 무시된다', async () => {
    const { uploader } = makeFakeUploader();
    const { call } = makeFakeCall();
    const mic = makeFakeTrack('audio', 'mic-1');
    const cam = makeFakeTrack('video', 'cam-1');

    const session = await startSession({
      episodeId: 'ep-test',
      token: '',
      check: { displayName: '진행자', mic, cam },
      deps: baseDeps({
        createUploader: () => uploader,
        connectCall: async () => call,
      }),
    });

    try {
      assert.deepEqual(session.getState().lostTracks, []);
      mic.stop();
      mic.dispatchEvent(new Event('ended'));
      assert.deepEqual(session.getState().lostTracks, ['mic']);
      assert.equal(session.getState().notice, '마이크 연결이 끊겼습니다. 장치를 다시 연결해 주세요.');

      // 중복 ended 이벤트에도 lostTracks가 중복되지 않는다
      mic.dispatchEvent(new Event('ended'));
      assert.deepEqual(session.getState().lostTracks, ['mic']);

      session.dismissNotice();
      assert.equal(session.getState().notice, null);
    } finally {
      await session.leave();
    }
  });

  it('업로더의 failedCount·authExpired 변화가 session 상태에 반영된다', async () => {
    const { call } = makeFakeCall();
    let capturedOnChange: ((snapshot: UploadSnapshot) => void) | undefined;
    let currentSnapshot: UploadSnapshot = {
      tracks: [],
      pendingCount: 0,
      pendingBytes: 0,
      oldestPendingAgeMs: 0,
      online: true,
      failedCount: 0,
      authExpired: false,
    };
    const uploader: Uploader = {
      async enqueue() {},
      markTrackEnded() {},
      async resumePending() {
        return 0;
      },
      snapshot: () => currentSnapshot,
      dispose() {},
    };

    const session = await startSession({
      episodeId: 'ep-test',
      token: '',
      check: {
        displayName: '진행자',
        mic: makeFakeTrack('audio', 'mic-1'),
        cam: makeFakeTrack('video', 'cam-1'),
      },
      deps: baseDeps({
        createUploader: (opts) => {
          capturedOnChange = opts.onChange;
          return uploader;
        },
        connectCall: async () => call,
      }),
    });

    try {
      assert.equal(session.getState().failedUploads, 0);
      assert.equal(session.getState().authExpired, false);
      assert.ok(capturedOnChange);

      let notified = 0;
      const unsubscribe = session.subscribe(() => {
        notified += 1;
      });

      currentSnapshot = { ...currentSnapshot, failedCount: 2 };
      capturedOnChange(currentSnapshot);
      assert.equal(session.getState().failedUploads, 2);
      assert.equal(session.getState().authExpired, false);

      currentSnapshot = { ...currentSnapshot, authExpired: true };
      capturedOnChange(currentSnapshot);
      assert.equal(session.getState().failedUploads, 2);
      assert.equal(session.getState().authExpired, true);
      assert.equal(notified, 2);
      unsubscribe();
    } finally {
      await session.leave();
    }
  });

  it('채팅: 보낸 말은 내 목록에 붙고 신호로 나가며, 받은 말은 이름을 붙여 쌓고 같은 id는 한 번만 넣는다', async () => {
    const sent: Signal[] = [];
    let onSignal: CallOptions['onSignal'] | undefined;
    const { call } = makeFakeCall({
      async sendSignal(signal) {
        sent.push(signal);
      },
      peers: () => [
        { id: 'p-host', displayName: '진행자', isLocal: true, speaking: false, camTrack: null, screenTrack: null, micMuted: false },
        { id: 'p-guest', displayName: '게스트', isLocal: false, speaking: false, camTrack: null, screenTrack: null, micMuted: false },
      ],
    });
    const session = await startSession({
      episodeId: 'ep-test',
      token: '',
      check: { displayName: '진행자', mic: makeFakeTrack('audio', 'mic-1'), cam: makeFakeTrack('video', 'cam-1') },
      deps: baseDeps({
        connectCall: async (opts) => {
          onSignal = opts.onSignal;
          return call;
        },
      }),
    });

    try {
      await session.sendChat('   ');
      assert.equal(session.getState().chat.length, 0, '빈 말은 보내지 않는다');

      await session.sendChat('  안녕하세요  ');
      const chatSignals = sent.filter((s) => s.type === 'chat');
      assert.equal(chatSignals.length, 1);
      assert.equal(chatSignals[0].type === 'chat' && chatSignals[0].text, '안녕하세요');
      assert.deepEqual(
        session.getState().chat.map((m) => [m.text, m.mine]),
        [['안녕하세요', true]],
      );

      assert.ok(onSignal);
      const incoming: Signal = { type: 'chat', id: 'm-1', text: 'x'.repeat(1500), sentAtMs: Date.now() };
      onSignal(incoming, 'p-guest', 'guest');
      onSignal(incoming, 'p-guest', 'guest');
      const chat = session.getState().chat;
      assert.equal(chat.length, 2, '같은 id는 한 번만 넣는다');
      assert.equal(chat[1].speaker, '게스트');
      assert.equal(chat[1].mine, false);
      assert.equal(chat[1].text.length, 1000, '1000자로 자른다');
    } finally {
      await session.leave();
    }
  });

  it('채팅 전송이 실패하면 그 말에 failed를 표시한다', async () => {
    const { call } = makeFakeCall({
      async sendSignal(signal) {
        if (signal.type === 'chat') throw new Error('끊김');
      },
    });
    const session = await startSession({
      episodeId: 'ep-test',
      token: '',
      check: { displayName: '진행자', mic: makeFakeTrack('audio', 'mic-1'), cam: makeFakeTrack('video', 'cam-1') },
      deps: baseDeps({ connectCall: async () => call }),
    });
    try {
      await session.sendChat('안 갈 말');
      assert.equal(session.getState().chat[0].failed, true);
    } finally {
      await session.leave();
    }
  });
});
