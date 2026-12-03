// "/" — OnAir 오픈베타 랜딩페이지.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/site/SiteShell';
import { LandingScreen } from '@/screens/LandingScreen';

export const metadata: Metadata = {
  title: 'OnAir — HD·고음질 온라인 팟캐스트 회의실',
  description:
    '게스트는 설치나 가입 없이 링크 하나로 입장합니다. 와이파이가 불안정해도 각자 브라우저에서 1080p·48kHz 원본 소스를 따로 녹화해, 편집 타임라인에 바로 올릴 폴더로 내려받으세요.',
};

export default function Page() {
  return (
    <SiteShell>
      <LandingScreen />
    </SiteShell>
  );
}
