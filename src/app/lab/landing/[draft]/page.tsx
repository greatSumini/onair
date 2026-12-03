// "/lab/landing/a|b|c" — 랜딩 리뉴얼 시안 미리보기. 로컬 개발 서버에서만 열린다(프로덕션은 404).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/site/SiteShell';
import { LandingDraft, type DraftId } from '@/components/landing/drafts/LandingDraft';

export const metadata: Metadata = { title: 'OnAir 랜딩 시안', robots: { index: false, follow: false } };

const DRAFTS: readonly DraftId[] = ['a', 'b', 'c'];

export default async function Page({ params }: { params: Promise<{ draft: string }> }) {
  const { draft } = await params;
  if (process.env.NODE_ENV === 'production' || !DRAFTS.includes(draft as DraftId)) notFound();
  return (
    <SiteShell>
      <LandingDraft id={draft as DraftId} />
    </SiteShell>
  );
}
