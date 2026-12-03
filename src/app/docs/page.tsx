// "/docs" — Developer Docs (API · MCP · CLI · 완료 웹훅). 내용은 src/content/developer-docs.ts 한 곳에 있고, 같은 내용을 /docs.md로도 낸다.
import type { Metadata } from 'next';
import { pageMetadata } from '@/content/site-pages';
import Link from 'next/link';
import { BookOpen, FileText, KeyRound } from 'lucide-react';
import { SiteShell } from '@/components/site/SiteShell';
import { DocBlockView } from '@/components/content/DocBlocks';
import { DOC_SECTIONS, DOCS_LEAD } from '@/content/developer-docs';

export const metadata: Metadata = {
  ...pageMetadata('/docs'),
  alternates: { canonical: '/docs', types: { 'text/markdown': '/docs.md' } },
};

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
              <Link href="/dashboard/settings#api-keys" className={chip}>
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
                  <DocBlockView key={i} block={block} />
                ))}
              </section>
            ))}
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
