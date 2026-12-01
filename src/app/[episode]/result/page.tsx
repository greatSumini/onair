// "/{회차}/result" — 화면 5 회차 결과(진행자 세션 또는 레거시 토큰).
import { ResultScreen } from '@/screens/ResultScreen';

export default async function Page(props: {
  params: Promise<{ episode: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ episode }, { t }] = await Promise.all([props.params, props.searchParams]);
  return <ResultScreen episodeId={episode} token={t} />;
}
