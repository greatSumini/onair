// "/sitemap.xml" — 공개 페이지 목록(src/content/site-pages.ts)을 그대로 낸다.
import type { MetadataRoute } from 'next';
import { PUBLIC_PAGES, SITE_URL, type PublicPath } from '@/content/site-pages';

export default function sitemap(): MetadataRoute.Sitemap {
  return (Object.keys(PUBLIC_PAGES) as PublicPath[]).map((path) => ({
    url: path === '/' ? SITE_URL : `${SITE_URL}${path}`,
    priority: path === '/' ? 1 : 0.7,
  }));
}
