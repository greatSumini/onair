// "/{회차}?t=토큰" — 점검 → 녹화실 → 녹화 끝. 초대 링크 전용이라 검색에 싣지 않고, 회차 id 형식이 아니면 404를 낸다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isEpisodeId } from '@/shared/keys';
import { EpisodeFlow } from '@/screens/EpisodeFlow';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page(props: {
  params: Promise<{ episode: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ episode }, { t }] = await Promise.all([props.params, props.searchParams]);
  if (!isEpisodeId(episode)) notFound();
  return <EpisodeFlow episodeId={episode} token={t ?? ''} />;
}
