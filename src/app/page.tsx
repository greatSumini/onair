// "/" — OnAir 오픈베타 랜딩페이지.
import type { Metadata } from 'next';
import { PUBLIC_PAGES, SITE_URL, pageMetadata } from '@/content/site-pages';
import { SiteShell } from '@/components/site/SiteShell';
import { LandingScreen } from '@/screens/LandingScreen';

export const metadata: Metadata = pageMetadata('/');

// 검색 결과에 앱 정보(무료·웹·카테고리)로 뜨게 하는 구조화 데이터
const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'OnAir',
  url: SITE_URL,
  description: PUBLIC_PAGES['/'].description,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web (Chrome, Edge, Whale, Safari, Firefox)',
  inLanguage: 'ko',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW' },
};

export default function Page() {
  return (
    <SiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <LandingScreen />
    </SiteShell>
  );
}
