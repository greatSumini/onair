// "/docs.md" — Developer Docs 마크다운판. 에이전트가 HTML 없이 그대로 읽는다. 내용은 /docs와 같은 src/content/developer-docs.ts.
// app/docs.md 폴더로 두면 Vercel 출력에서 /docs 페이지와 이름이 겹쳐 /docs가 404가 된다 — 그래서 여기 두고 next.config.ts의 rewrite로 /docs.md에 붙인다.
import { renderDocsMarkdown } from '@/content/developer-docs';

export const dynamic = 'force-static';

export function GET() {
  return new Response(renderDocsMarkdown(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
