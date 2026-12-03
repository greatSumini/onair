// "/sitemap.xml" — 공개 페이지 목록(src/content/site-pages.ts)과 가이드 글(src/content/guides)을 그대로 낸다.
import type { MetadataRoute } from 'next';
import { GUIDES } from '@/content/guides';
import { PUBLIC_PAGES, SITE_URL, type PublicPath } from '@/content/site-pages';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = (Object.keys(PUBLIC_PAGES) as PublicPath[]).map((path) => ({
    url: path === '/' ? SITE_URL : `${SITE_URL}${path}`,
    priority: path === '/' ? 1 : 0.7,
  }));
  const guides = GUIDES.map((g) => ({ url: `${SITE_URL}/guides/${g.slug}`, lastModified: g.updatedAt, priority: 0.6 }));
  return [...pages, ...guides];
}
