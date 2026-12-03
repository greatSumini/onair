// "/guides/{slug}" — 가이드 글 한 편. 내용은 src/content/guides/{slug}.ts, 목록은 src/content/guides/index.ts.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DocBlockView } from '@/components/content/DocBlocks';
import { SiteShell } from '@/components/site/SiteShell';
import { GUIDES, getGuide } from '@/content/guides';
import { SITE_URL } from '@/content/site-pages';

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const guide = getGuide((await props.params).slug);
  if (!guide) return {};
  const path = `/guides/${guide.slug}`;
  return {
    title: guide.metaTitle,
    description: guide.description,
    alternates: { canonical: path },
    openGraph: { type: 'article', title: guide.metaTitle, description: guide.description, url: path, modifiedTime: guide.updatedAt },
  };
}

export default async function GuidePage(props: { params: Promise<{ slug: string }> }) {
  const guide = getGuide((await props.params).slug);
  if (!guide) notFound();
  const url = `${SITE_URL}/guides/${guide.slug}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    inLanguage: 'ko',
    dateModified: guide.updatedAt,
    mainEntityOfPage: url,
    author: { '@type': 'Organization', name: 'OnAir', url: SITE_URL },
    publisher: { '@type': 'Organization', name: 'OnAir', url: SITE_URL },
  };

  return (
    <SiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="mx-auto w-full max-w-[760px] px-5 py-12 sm:px-6 sm:py-16">
        <nav className="text-xs text-zinc-500" aria-label="위치">
          <Link href="/guides" className="hover:text-zinc-300">
            가이드
          </Link>
        </nav>
        <header className="mt-3 border-b border-white/[0.08] pb-8">
          <h1 className="text-2xl leading-snug font-semibold tracking-tight text-zinc-50 break-keep sm:text-3xl">{guide.title}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-zinc-300 break-keep">{guide.lead}</p>
          <p className="mt-4 font-mono text-[11px] text-zinc-500">
            <time dateTime={guide.updatedAt}>{guide.updatedAt.replaceAll('-', '.')}</time> 업데이트
          </p>
        </header>

        {guide.sections.length > 1 && (
          <nav className="mt-8 rounded-2xl border border-white/[0.08] bg-[#141418] p-5" aria-label="목차">
            <p className="text-xs font-medium text-zinc-300">목차</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-zinc-400 marker:text-zinc-600">
              {guide.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="hover:text-zinc-100">
                    {s.nav}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {guide.sections.map((section) => (
          <section key={section.id} id={section.id} className="mt-10 scroll-mt-20">
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100 break-keep">{section.title}</h2>
            {section.blocks.map((block, i) => (
              <DocBlockView key={i} block={block} variant="prose" />
            ))}
          </section>
        ))}

        {guide.sources.length > 0 && (
          <footer className="mt-12 border-t border-white/[0.08] pt-6">
            <p className="text-xs font-medium text-zinc-400">참고한 자료</p>
            <ul className="mt-2 space-y-1.5 text-xs text-zinc-500">
              {guide.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-zinc-300">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </footer>
        )}
      </article>
    </SiteShell>
  );
}
