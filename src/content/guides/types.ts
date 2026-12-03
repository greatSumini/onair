// 가이드 글 한 편의 형태. 본문 블록은 Developer Docs와 같은 DocBlock을 쓴다.
import type { DocSection } from '@/content/developer-docs';

export interface Guide {
  /** 주소 /guides/{slug} */
  slug: string;
  /** 검색 결과·탭 제목 (60자 안쪽, 주력 키워드를 앞에) */
  metaTitle: string;
  /** 검색 결과 설명 (80~120자) */
  description: string;
  /** 이 글이 맡은 주력 키워드 — docs/seo/keyword-research.md의 페이지 맵과 같아야 한다 */
  keyword: string;
  /** 본문 맨 위 제목(h1) */
  title: string;
  /** 제목 아래 요약 — 질문에 대한 답을 먼저 쓴다 */
  lead: string;
  /** 마지막으로 내용을 확인·수정한 날 (YYYY-MM-DD) */
  updatedAt: string;
  sections: readonly DocSection[];
  /** 본문의 사실을 뒷받침하는 1차 출처 */
  sources: readonly { label: string; url: string }[];
}
