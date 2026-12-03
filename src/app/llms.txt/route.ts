// "/llms.txt" — AI 검색·에이전트용 사이트 안내(llmstxt.org 형식). 페이지 설명은 src/content/site-pages.ts, 개발 문서 본문은 /docs.md.
import { GUIDES } from '@/content/guides';
import { PUBLIC_PAGES, SITE_URL, type PublicPath } from '@/content/site-pages';

export const dynamic = 'force-static';

export function GET() {
  const link = (path: PublicPath) => `- [${PUBLIC_PAGES[path].title}](${SITE_URL}${path === '/' ? '' : path}): ${PUBLIC_PAGES[path].description}`;
  const body = `# OnAir

> ${PUBLIC_PAGES['/'].description}

OnAir는 브라우저(Chrome)에서 통화하면서 참가자마다 마이크·카메라·화면 공유를 각자 원본 화질로 따로 녹화하고, 시각을 맞춘 사람별 결과 폴더로 내보냅니다. 진행자는 Google로 로그인하고, 게스트는 초대 링크만 열면 됩니다. 회차 만들기·초대 링크 발급·결과물 받기는 MCP 서버, CLI, REST API, 완료 웹훅으로도 할 수 있습니다.

## 페이지

${link('/')}
${link('/features')}
${link('/pricing')}

## 가이드

${link('/guides')}
${GUIDES.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.description}`).join('\n')}

## 개발자 문서

${link('/docs')}
- [Developer Docs (Markdown)](${SITE_URL}/docs.md): 위 문서의 마크다운판. MCP 엔드포인트(${SITE_URL}/api/mcp), REST API(${SITE_URL}/api/v1), CLI 설치와 웹훅 형식 전체.

## Optional

${link('/privacy')}
${link('/terms')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
