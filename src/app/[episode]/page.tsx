// "/{회차}?t=토큰" — 점검 → 녹화실 → 녹화 끝.
import { EpisodeFlow } from '@/screens/EpisodeFlow';

export default async function Page(props: {
  params: Promise<{ episode: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ episode }, { t }] = await Promise.all([props.params, props.searchParams]);
  return <EpisodeFlow episodeId={episode} token={t ?? ''} />;
}
