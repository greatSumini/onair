// "/robots.txt" — 공개 페이지만 크롤링하게 하고 sitemap 위치를 알린다. 회차 링크(/{회차})는 페이지에서 noindex로 막는다.
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/content/site-pages';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/dashboard', '/admin', '/lab/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
