// "/" — podroom.now 오픈베타 랜딩페이지.
import type { Metadata } from 'next';
import { LandingScreen } from '@/screens/LandingScreen';

export const metadata: Metadata = {
  title: 'podroom.now — 원격 팟캐스트 분리 녹화실',
  description:
    '게스트는 설치나 로그인 없이 링크 하나로 들어옵니다. 각자 브라우저에서 48kHz 마이크·1080p 카메라·화면 공유를 분리 녹화하고, 시각을 0초에 맞춰 편집용 폴더로 내려받으세요.',
};

export default function Page() {
  return <LandingScreen />;
}
