// "/{회차}/result" — 화면 5 회차 결과(진행자 세션 또는 레거시 토큰). 검색에 싣지 않고, 회차 id 형식이 아니면 404.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isEpisodeId } from '@/shared/keys';
import { ResultScreen } from '@/screens/ResultScreen';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page(props: {
  params: Promise<{ episode: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ episode }, { t }] = await Promise.all([props.params, props.searchParams]);
  if (!isEpisodeId(episode)) notFound();
  return <ResultScreen episodeId={episode} token={t} />;
}
