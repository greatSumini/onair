// "/guides" — 가이드 목록. 글 목록은 src/content/guides/index.ts.
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageIntro } from '@/components/site/PageIntro';
import { SiteShell } from '@/components/site/SiteShell';
import { GUIDES } from '@/content/guides';
import { pageMetadata } from '@/content/site-pages';

export const metadata: Metadata = pageMetadata('/guides');

export default function GuidesPage() {
  return (
    <SiteShell>
      <PageIntro eyebrow="GUIDES" title="미팅 기록 가이드">
        회의록 쓰는 법부터 화상회의 녹화까지, 미팅을 남기고 다시 쓰는 방법을 정리했어요.
      </PageIntro>
      <div className="mx-auto grid w-full max-w-[1080px] gap-4 px-5 py-12 sm:grid-cols-2 sm:px-6">
        {GUIDES.map((g) => (
          <Link
            key={g.slug}
            href={`/guides/${g.slug}`}
            className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 transition-colors hover:border-white/[0.16]"
          >
            <h2 className="text-base font-semibold tracking-tight text-zinc-100 break-keep">{g.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400 break-keep">{g.description}</p>
          </Link>
        ))}
      </div>
    </SiteShell>
  );
}
