// "/" — OnAir 오픈베타 랜딩페이지.
import type { Metadata } from 'next';
import { SiteShell } from '@/components/site/SiteShell';
import { LandingScreen } from '@/screens/LandingScreen';

export const metadata: Metadata = {
  title: 'OnAir | AI Native 온라인 미팅 도구',
  description:
    '원본 화질·음질 그대로 녹화하고, 실시간 전사와 AI 회의 비서가 함께하는 온라인 미팅 도구. 모든 기록은 MCP·CLI·API로 꺼내 쓰고 웹훅으로 받아 보세요.',
};

export default function Page() {
  return (
    <SiteShell>
      <LandingScreen />
    </SiteShell>
  );
}
