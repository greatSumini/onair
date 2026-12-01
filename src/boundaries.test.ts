// 계층 경계 규칙 검증: 역방향 import가 재발하지 않도록 grep 기반 정적 검사로 막는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

const root = resolve(import.meta.dirname, '..');

function collectImports(relPath: string): string[] {
  const source = readFileSync(resolve(root, relPath), 'utf8');
  return [...source.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

describe('계층 경계 규칙', () => {
  it('src/client는 src/screens와 src/server를 import하지 않는다', () => {
    const files = globSync('src/client/**/*.{ts,tsx}', { cwd: root }).filter((f) => !f.endsWith('.test.ts'));
    assert.ok(files.length > 0);
    const violations: string[] = [];
    for (const file of files) {
      for (const spec of collectImports(file)) {
        if (spec.startsWith('@/screens') || spec.startsWith('@/server') || spec.includes('/screens/') || spec.includes('/server/')) {
          violations.push(`${file} -> ${spec}`);
        }
      }
    }
    assert.deepEqual(violations, []);
  });

  it('src/server/jobs.ts는 http 계층을 import하지 않는다', () => {
    const specs = collectImports('src/server/jobs.ts');
    const bad = specs.filter((s) => s === './http' || s === '@/server/http' || s.endsWith('/http'));
    assert.deepEqual(bad, []);
  });

  it('worker/는 cli/를 import하지 않는다', () => {
    const files = globSync('worker/**/*.{ts,tsx}', { cwd: root }).filter((f) => !f.endsWith('.test.ts'));
    assert.ok(files.length > 0);
    const violations: string[] = [];
    for (const file of files) {
      for (const spec of collectImports(file)) {
        if (spec.includes('../cli/') || spec.startsWith('@/cli')) {
          violations.push(`${file} -> ${spec}`);
        }
      }
    }
    assert.deepEqual(violations, []);
  });
});
