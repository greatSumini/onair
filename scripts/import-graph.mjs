// 범위 안 파일(src·cli)의 import 그래프를 뽑아 전이적 의존 기준으로 허브·조립·잎을 나눈다. `node scripts/import-graph.mjs`
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(name)) files.push(relative(root, full));
  }
};
walk(join(root, 'src'));
walk(join(root, 'cli'));
if (existsSync(join(root, 'worker'))) walk(join(root, 'worker'));

const resolveImport = (from, spec) => {
  const base = spec.startsWith('@/') ? join(root, 'src', spec.slice(2)) : spec.startsWith('.') ? resolve(root, dirname(from), spec) : null;
  if (!base) return null;
  for (const ext of ['', '.ts', '.tsx', '/index.ts']) if (existsSync(base + ext) && statSync(base + ext).isFile()) return relative(root, base + ext);
  return null;
};
const deps = new Map(files.map((file) => {
  const source = readFileSync(join(root, file), 'utf8');
  const specs = [...source.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  return [file, new Set(specs.map((s) => resolveImport(file, s)).filter(Boolean))];
}));
const closure = (file, seen = new Set()) => {
  for (const d of deps.get(file) ?? []) if (!seen.has(d)) { seen.add(d); closure(d, seen); }
  return seen;
};
const down = new Map(files.map((f) => [f, closure(f)]));
const N = files.length;
const rows = files.map((f) => {
  const dependents = files.filter((g) => down.get(g).has(f)).length;
  const dependsOn = down.get(f).size;
  const kind = dependents / N >= 0.4 ? '허브' : dependsOn / N >= 0.4 ? '조립' : '잎';
  return { f, dependents, dependsOn, kind };
}).sort((a, b) => b.dependents - a.dependents || b.dependsOn - a.dependsOn);
console.log(`N=${N}`);
for (const r of rows) console.log(`${r.kind}\t의존받음 ${String(r.dependents).padStart(2)}\t의존함 ${String(r.dependsOn).padStart(2)}\t${r.f}`);
