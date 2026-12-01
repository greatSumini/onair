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

/**
 * api.time()을 samples번(기본 8) 부르고 왕복 시간이 가장 짧은 표본으로 offset을 정한다.
 * offset = serverNowMs + rtt/2 − 응답 받은 순간의 로컬 시각. 로컬 시각은 performance.timeOrigin + performance.now()로 잰다
 * (녹화 도중 시스템 시계가 바뀌어도 흔들리지 않게 now()도 performance 기준으로 계산한다).
 * 표본이 모두 실패하면 throw.
 */
export async function syncClock(samples = 8): Promise<ServerClock> {
  void api;
  void samples;
  throw new Error('미구현');
}
