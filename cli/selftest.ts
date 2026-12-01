// 사람 없이 끝 상태를 한 번 돌린다: 가짜 카메라·마이크를 단 Chrome 여러 개로 입장 → 녹화 시작 → 정지 → 업로드 → pull → 결과 폴더 확인.
import { chromium } from 'playwright-core';
import { runPull } from './index';

export interface SelftestOptions {
  baseUrl: string;
  adminKey: string;
  people: number;
  seconds: number;
  /** 화면 캡처·로그를 둘 폴더 */
  evidenceDir: string;
  headless: boolean;
}

export async function runSelftest(options: SelftestOptions): Promise<void> {
  void [options, chromium, runPull];
  throw new Error('미구현');
}
