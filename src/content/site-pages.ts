// 검색에 내보내는 공개 페이지의 주소·제목·설명 원본. 각 페이지의 metadata, sitemap.xml, llms.txt가 모두 여기서 읽는다.
import type { Metadata } from 'next';

export const SITE_URL = 'https://onair.so';

export const PUBLIC_PAGES = {
  '/': {
    title: 'OnAir | AI Native 온라인 미팅 도구',
    description:
      '원본 화질·음질 그대로 녹화하고, 실시간 전사와 AI 회의 비서가 함께하는 온라인 미팅 도구. 모든 기록은 MCP·CLI·API로 꺼내 쓰고 웹훅으로 받아 보세요.',
  },
  '/features': {
    title: 'Features — OnAir',
    description:
      '각자 브라우저에서 자기 마이크·카메라만 원본으로 녹화해 울림이 없고, 게스트는 링크 하나로 입장하며, 결과는 싱크가 맞춰진 사람별 폴더로 받습니다.',
  },
  '/pricing': {
    title: 'Pricing — OnAir',
    description: 'OnAir는 오픈베타 동안 무료입니다. 한 달 회차 10개, 회차당 최대 4명, 결과 폴더 14일 보관.',
  },
  '/docs': {
    title: 'Developer Docs — OnAir',
    description:
      'OnAir를 AI 에이전트(MCP), 터미널(CLI), 스크립트(REST API), 완료 웹훅으로 쓰는 방법. 회차 만들기, 게스트 초대 링크, 결과물 합치기와 다운로드.',
  },
  '/guides': {
    title: '미팅 기록 가이드 — OnAir',
    description: '회의록 양식과 작성법, 줌 녹화 방법처럼 미팅을 기록하고 다시 쓰는 방법을 정리한 OnAir 가이드입니다.',
  },
  '/privacy': {
    title: '개인정보처리방침 — OnAir',
    description:
      'OnAir의 개인정보 수집 항목, 이용 목적, 제3자 위탁 처리(Google, Vercel, LiveKit, Cloudflare, Microsoft, PostHog, Sentry), 보관 기간 및 삭제 절차 안내.',
  },
  '/terms': {
    title: '이용약관 — OnAir',
    description:
      'OnAir 오픈베타 서비스 이용약관 — 이용 한도, 참가자 녹화 동의 의무, 금지 행위, 보관 만료 및 백업 책임 안내.',
  },
} as const satisfies Record<string, { title: string; description: string }>;

export type PublicPath = keyof typeof PUBLIC_PAGES;

/** 공개 페이지의 title·description·canonical. 페이지별로 더 붙일 것은 펼쳐서 덧붙인다 */
export function pageMetadata(path: PublicPath): Metadata {
  const { title, description } = PUBLIC_PAGES[path];
  return { title, description, alternates: { canonical: path } };
}
