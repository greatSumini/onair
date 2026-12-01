// 서버 시계와 이 브라우저 시계의 차이를 재서, 모든 사람이 같은 시각 기준으로 녹화 시작 시각을 적게 한다.
import { api } from './api';

export interface ServerClock {
  /** 서버 시각 − Date.now(). 양수면 이 브라우저 시계가 느리다 */
  readonly offsetMs: number;
  /** offset을 얻은 표본의 왕복 시간. 오차 상한의 근거 */
  readonly rttMs: number;
  /** 지금의 서버 시각(epoch ms) */
  now(): number;
  /** performance.now() 값을 서버 시각으로 환산 */
  fromPerf(perfNowMs: number): number;
  /** 서버 시각 atMs까지 남은 ms (지났으면 음수) */
  msUntil(atMs: number): number;
}

/** performance 기준 로컬 epoch ms. 시스템 시계가 바뀌어도 단조롭게 흐른다 */
const localNow = () => performance.timeOrigin + performance.now();

/**
 * api.time()을 samples번(기본 8) 부르고 왕복 시간이 가장 짧은 표본으로 offset을 정한다.
 * offset = serverNowMs + rtt/2 − 응답 받은 순간의 로컬 시각. 로컬 시각은 performance.timeOrigin + performance.now()로 잰다
 * (녹화 도중 시스템 시계가 바뀌어도 흔들리지 않게 now()도 performance 기준으로 계산한다).
 * 표본이 모두 실패하면 throw.
 */
export async function syncClock(samples = 8): Promise<ServerClock> {
  const count = Math.max(1, Math.floor(samples));
  let best: { offsetMs: number; rttMs: number } | null = null;
  let lastError: unknown = null;

  // 표본끼리 서로 왕복 시간을 늘리지 않게 차례로 부른다
  for (let i = 0; i < count; i++) {
    try {
      const sentAt = performance.now();
      const { nowMs } = await api.time();
      const receivedAt = performance.now();
      const rttMs = receivedAt - sentAt;
      const offsetMs = nowMs + rttMs / 2 - (performance.timeOrigin + receivedAt);
      if (!best || rttMs < best.rttMs) best = { offsetMs, rttMs };
    } catch (error) {
      lastError = error;
    }
  }

  if (!best) {
    const reason = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(`서버 시각을 받아오지 못했습니다: ${reason}`);
  }

  const { offsetMs, rttMs } = best;
  return {
    offsetMs,
    rttMs,
    now: () => localNow() + offsetMs,
    fromPerf: (perfNowMs) => performance.timeOrigin + perfNowMs + offsetMs,
    msUntil: (atMs) => atMs - (localNow() + offsetMs),
  };
}
