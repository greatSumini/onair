// 내 마이크를 AssemblyAI 실시간 전사로 직접 보낸다. 서버에서 5분짜리 임시 토큰을 받아 붙고, 끝나기 전에 다음 세션으로 갈아탄다.
// 녹화기와 같은 마이크 트랙을 읽기만 한다(녹화 파일에는 영향이 없다). 음소거 중에는 세션을 닫아 사용 시간을 쓰지 않는다.
import type { TranscriptSegmentInput } from '@/shared/transcript';
import { transcriptApi } from './transcript-api';

export type TranscriberStatus = 'connecting' | 'live' | 'paused' | 'quota_exceeded' | 'disabled' | 'error';

export interface TranscriberState {
  status: TranscriberStatus;
  /** 한도를 넘긴 회의에서 추가 허용분으로 전사 중 */
  overflow: boolean;
}

export interface LiveTranscriber {
  setMuted(muted: boolean): void;
  stop(): Promise<void>;
}

export interface TranscriberOptions {
  track: MediaStreamTrack;
  participantToken: string;
  takeId: string;
  /** 지금이 녹화 0초에서 몇 ms 지났는지(서버 시계 기준) */
  takeNowMs: () => number;
  muted: boolean;
  onFinal: (segment: TranscriptSegmentInput) => void;
  onPartial: (text: string | null) => void;
  onState: (state: TranscriberState) => void;
}

const TARGET_RATE = 16000;
const RENEW_BEFORE_MS = 20_000;
const RETRY_MS = [2000, 5000, 10_000, 30_000];

// 입력을 16kHz 16bit로 바꿔 100ms씩 내보내는 오디오 워클릿(컨텍스트가 이미 16kHz면 형식만 바꾼다)
const WORKLET_SOURCE = `
class Pcm16Downsampler extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / ${TARGET_RATE}; this.pos = 0; this.out = new Int16Array(${TARGET_RATE / 10}); this.n = 0; this.prev = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    while (this.pos < ch.length) {
      const i = Math.floor(this.pos), f = this.pos - i;
      const a = i === 0 ? this.prev : ch[i - 1], b = ch[i];
      const v = Math.max(-1, Math.min(1, a + (b - a) * f));
      this.out[this.n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
      if (this.n === this.out.length) { this.port.postMessage(this.out.buffer, [this.out.buffer]); this.out = new Int16Array(${TARGET_RATE / 10}); this.n = 0; }
      this.pos += this.ratio;
    }
    this.pos -= ch.length;
    this.prev = ch[ch.length - 1];
    return true;
  }
}
registerProcessor('pcm16-downsampler', Pcm16Downsampler);
`;

interface StreamSession {
  ws: WebSocket;
  /** 이 세션에 첫 오디오를 보낸 시각(녹화 0초 기준 ms) */
  offsetMs: number;
  open: boolean;
  renewTimer: ReturnType<typeof setTimeout> | null;
}

interface AssemblyTurn {
  type: 'Turn';
  transcript: string;
  end_of_turn: boolean;
  turn_is_formatted?: boolean;
  words?: { start: number; end: number }[];
}

export async function startLiveTranscriber(options: TranscriberOptions): Promise<LiveTranscriber> {
  // 16kHz 컨텍스트를 열면 Chrome이 마이크 소리를 제대로 걸러 내려 바꿔 준다(직접 솎아 내면 고음이 접혀 인식이 흐려진다)
  const ctx = new AudioContext({ sampleRate: TARGET_RATE });
  if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
  const moduleUrl = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }));
  await ctx.audioWorklet.addModule(moduleUrl);
  URL.revokeObjectURL(moduleUrl);
  const source = ctx.createMediaStreamSource(new MediaStream([options.track]));
  const node = new AudioWorkletNode(ctx, 'pcm16-downsampler');
  // 워클릿이 돌려면 출력이 그래프에 이어져야 한다. 소리는 내지 않는다
  const sink = ctx.createGain();
  sink.gain.value = 0;
  source.connect(node).connect(sink).connect(ctx.destination);

  let stopped = false;
  let muted = options.muted;
  let current: StreamSession | null = null;
  let opening = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let overflow = false;
  let status: TranscriberStatus = 'connecting';

  const setStatus = (next: TranscriberStatus) => {
    status = next;
    options.onState({ status, overflow });
  };

  node.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
    if (current?.open && !muted) current.ws.send(ev.data);
  };

  function closeSession(session: StreamSession | null): void {
    if (!session) return;
    if (session.renewTimer) clearTimeout(session.renewTimer);
    session.renewTimer = null;
    if (session.ws.readyState === WebSocket.OPEN) {
      // 남은 말을 확정해 돌려준 뒤 서버가 닫는다
      session.ws.send(JSON.stringify({ type: 'Terminate' }));
      setTimeout(() => session.ws.close(), 5000);
    } else {
      session.ws.close();
    }
  }

  function scheduleRetry(): void {
    if (stopped || muted || retryTimer) return;
    const wait = RETRY_MS[Math.min(failures, RETRY_MS.length - 1)];
    failures += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void openSession();
    }, wait);
  }

  async function openSession(): Promise<void> {
    if (stopped || muted || opening) return;
    opening = true;
    try {
      const grant = await transcriptApi.sttToken({ participantToken: options.participantToken, takeId: options.takeId });
      if (stopped || muted) return;
      if (!grant.ok) {
        setStatus(grant.reason === 'quota_exceeded' ? 'quota_exceeded' : 'disabled');
        return;
      }
      overflow = grant.overflow;
      const ws = new WebSocket(`${grant.url}&token=${encodeURIComponent(grant.token)}`);
      ws.binaryType = 'arraybuffer';
      const session: StreamSession = { ws, offsetMs: 0, open: false, renewTimer: null };

      ws.onopen = () => {
        session.offsetMs = Math.max(0, Math.round(options.takeNowMs()));
        session.open = true;
        const previous = current;
        current = session;
        closeSession(previous && previous !== session ? previous : null);
        failures = 0;
        setStatus('live');
        session.renewTimer = setTimeout(() => void openSession(), grant.sessionSec * 1000 - RENEW_BEFORE_MS);
      };
      ws.onmessage = (ev) => {
        let msg: AssemblyTurn | { type: string };
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type !== 'Turn') return;
        const turn = msg as AssemblyTurn;
        if (!turn.end_of_turn) {
          options.onPartial(turn.transcript || null);
          return;
        }
        if (turn.turn_is_formatted === false) return;
        options.onPartial(null);
        const text = turn.transcript.trim();
        if (!text) return;
        const words = turn.words ?? [];
        const startMs = session.offsetMs + Math.round(words[0]?.start ?? 0);
        const endMs = Math.max(startMs, session.offsetMs + Math.round(words.at(-1)?.end ?? 0));
        options.onFinal({ startMs, endMs, text });
      };
      ws.onclose = () => {
        if (session.renewTimer) clearTimeout(session.renewTimer);
        const wasCurrent = current === session;
        session.open = false;
        if (!wasCurrent) return;
        current = null;
        if (stopped || muted || status === 'quota_exceeded' || status === 'disabled') return;
        setStatus('connecting');
        scheduleRetry();
      };
    } catch {
      if (!stopped) {
        setStatus('error');
        scheduleRetry();
      }
    } finally {
      opening = false;
    }
  }

  if (muted) setStatus('paused');
  else void openSession();

  return {
    setMuted(next) {
      if (stopped || next === muted) return;
      muted = next;
      if (muted) {
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = null;
        const session = current;
        current = null;
        closeSession(session);
        options.onPartial(null);
        if (status !== 'quota_exceeded' && status !== 'disabled') setStatus('paused');
      } else if (status !== 'quota_exceeded' && status !== 'disabled') {
        setStatus('connecting');
        void openSession();
      }
    },
    async stop() {
      if (stopped) return;
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      const session = current;
      current = null;
      closeSession(session);
      source.disconnect();
      node.disconnect();
      await ctx.close().catch(() => undefined);
    },
  };
}
