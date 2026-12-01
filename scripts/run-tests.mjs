// 프로젝트 유닛 테스트 실행기: *.test.ts가 0개면 실패 처리해 빈 테스트 통과 오판을 막는다.
import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const patterns = ['src/**/*.test.ts', 'worker/**/*.test.ts', 'cli/**/*.test.ts'];
const files = patterns.flatMap((pattern) => globSync(pattern, { cwd: root })).sort();

if (files.length === 0) {
  console.error('[run-tests] 매치된 테스트 파일(*.test.ts)이 0개입니다.');
  process.exit(1);
}

console.log(`[run-tests] ${files.length}개 테스트 파일 실행: ${files.join(', ')}`);
// Node 25의 `node --test`는 경로 안의 `[id]`를 glob 문자 클래스로 해석하므로 리터럴 이스케이프한다.
const escapedFiles = files.map((file) => file.replace(/[[\]]/g, '[$&]'));
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...escapedFiles], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

process.exit(result.status ?? 1);
