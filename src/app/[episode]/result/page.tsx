// "/{회차}/result?t=진행자 토큰" — 화면 5 회차 결과.
import { ResultScreen } from '@/screens/ResultScreen';

export default async function Page(props: {
  params: Promise<{ episode: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ episode }, { t }] = await Promise.all([props.params, props.searchParams]);
  return <ResultScreen episodeId={episode} token={t ?? ''} />;
}
