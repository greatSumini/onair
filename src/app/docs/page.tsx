// "/docs" — Developer Docs (API · MCP · CLI · 완료 웹훅). 내용은 src/content/developer-docs.ts 한 곳에 있고, 같은 내용을 /docs.md로도 낸다.
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BookOpen, FileText, KeyRound } from 'lucide-react';
import { SiteShell } from '@/components/site/SiteShell';
import { DOC_SECTIONS, DOCS_LEAD, type DocBlock } from '@/content/developer-docs';

export const metadata: Metadata = {
  title: 'Developer Docs — OnAir',
  description:
    'OnAir를 AI 에이전트(MCP), 터미널(CLI), 스크립트(REST API), 완료 웹훅으로 쓰는 방법. 회차 만들기, 게스트 초대 링크, 결과물 합치기와 다운로드.',
  alternates: { types: { 'text/markdown': '/docs.md' } },
};

/** `코드`와 [글자](주소)만 해석하는 인라인 렌더러 */
function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      parts.push(
        <code key={m.index} className="font-mono text-[12.5px] text-zinc-200">
          {m[1]}
        </code>,
      );
    } else {
      parts.push(
        <Link key={m.index} href={m[3]} className="text-zinc-200 underline underline-offset-4">
          {m[2]}
        </Link>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function Block({ block }: { block: DocBlock }) {
  switch (block.kind) {
    case 'p':
      return (
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">
          <Inline text={block.text} />
        </p>
      );
    case 'label':
      return <div className="mt-4 text-xs font-medium text-zinc-300">{block.text}</div>;
    case 'code':
      return (
        <pre className="mt-3 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4 font-mono text-[12px] leading-relaxed text-zinc-300">
          {block.text}
        </pre>
      );
    case 'list':
      return (
        <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-zinc-400 marker:text-zinc-600">
          {block.items.map((item) => (
            <li key={item} className="break-keep">
              <Inline text={item} />
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] text-zinc-500">
                {block.head.map((h) => (
                  <th key={h} className="px-3.5 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {block.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, i) => (
                    <td
                      key={i}
                      className={
                        i < row.length - 1
                          ? 'px-3.5 py-2.5 font-mono text-[11.5px] whitespace-nowrap text-zinc-200'
                          : 'px-3.5 py-2.5 leading-relaxed text-zinc-400 break-keep'
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

const chip =
  'inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100';

export default function DocsPage() {
  return (
    <SiteShell>
      <div className="mx-auto w-full max-w-[1080px] px-5 py-12 sm:px-6 sm:py-16 lg:grid lg:grid-cols-[180px_1fr] lg:gap-12">
        {/* 넓은 화면 — 왼쪽 고정 목차 */}
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-0.5 text-[13px]" aria-label="문서 목차">
            {DOC_SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="block rounded-md px-2 py-1.5 text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-zinc-100">
                {s.nav}
              </a>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 max-w-[820px]">
          <header className="border-b border-white/[0.08] pb-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#141418] px-3 py-1 font-mono text-[11px] text-zinc-300">
              <BookOpen className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span>v1 · 오픈베타</span>
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">Developer Docs</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400 break-keep">{DOCS_LEAD}</p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs">
              <Link href="/dashboard#api-keys" className={chip}>
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                API 키 발급
              </Link>
              <a href="/docs.md" className={chip}>
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                마크다운으로 보기 (에이전트용)
              </a>
            </div>
            {/* 좁은 화면 — 목차를 칩으로 */}
            <nav className="mt-4 flex flex-wrap gap-2 text-xs lg:hidden" aria-label="문서 목차">
              {DOC_SECTIONS.map((s) => (
                <a key={s.id} href={`#${s.id}`} className={chip}>
                  {s.nav}
                </a>
              ))}
            </nav>
          </header>

          <div className="mt-8 space-y-6">
            {DOC_SECTIONS.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-20 rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
                <h2 className="text-base font-semibold tracking-tight text-zinc-100">{section.title}</h2>
                {section.blocks.map((block, i) => (
                  <Block key={i} block={block} />
                ))}
              </section>
            ))}
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
