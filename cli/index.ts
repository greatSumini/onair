// CLI 진입점: pull(받기·합치기) · clean(저장소 정리) · selftest(자동 시험). `pnpm cli <명령>`
import { getStorage } from '@/server/storage';
import { assembleTake, ensureFfmpeg } from './assemble';
import { planClean, runClean } from './clean';
import { buildManifest, episodeFolderName, participantFolders } from './manifest';
import { pullTake } from './pull';

export interface RunPullOptions {
  episodeId: string;
  takeId?: string;
  /** 결과 폴더를 만들 곳. 기본 ./out-episodes */
  outRoot: string;
}

/** 받기 → 합치기 → manifest.json. 결과 폴더 경로를 돌려준다 */
export async function runPull(options: RunPullOptions): Promise<string> {
  void [options, getStorage, assembleTake, ensureFfmpeg, planClean, runClean, buildManifest, episodeFolderName, participantFolders, pullTake];
  throw new Error('미구현');
}
