// "/features" — 기능 전체 설명. 메인 랜딩의 요약 카드가 이 페이지의 앵커(#compare · #how-it-works · #features · #webhook · #positioning)로 온다.
import type { Metadata } from 'next';
import { BeforeAfterSection } from '@/components/landing/BeforeAfterSection';
import { BetaGuideSection } from '@/components/landing/BetaGuideSection';
import { FeatureBentoSection } from '@/components/landing/FeatureBentoSection';
import { PositioningSection } from '@/components/landing/PositioningSection';
import { ProblemStorySection } from '@/components/landing/ProblemStorySection';
import { WebhookAutomationSection } from '@/components/landing/WebhookAutomationSection';
import { WorkflowSection } from '@/components/landing/WorkflowSection';
import { PageIntro } from '@/components/site/PageIntro';
import { SiteShell } from '@/components/site/SiteShell';

export const metadata: Metadata = {
  title: 'Features — OnAir',
  description:
    '각자 브라우저에서 자기 마이크·카메라만 원본으로 녹화해 울림이 없고, 게스트는 링크 하나로 입장하며, 결과는 싱크가 맞춰진 사람별 폴더로 받습니다.',
};

export default function FeaturesPage() {
  return (
    <SiteShell>
      <PageIntro eyebrow="FEATURES" title="Zoom 녹화로는 안 되던 것들을 따로 녹화로 풉니다.">
        울림, 화자 구분, 상대 화질. 각자 자기 것만 원본으로 녹화하면 세 문제가 함께 사라집니다.
      </PageIntro>
      <ProblemStorySection />
      <BeforeAfterSection />
      <WorkflowSection />
      <FeatureBentoSection />
      <WebhookAutomationSection />
      <PositioningSection />
      <BetaGuideSection />
    </SiteShell>
  );
}
