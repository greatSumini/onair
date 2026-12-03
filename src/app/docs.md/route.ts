// "/docs.md" — Developer Docs 마크다운판. 에이전트가 HTML 없이 그대로 읽는다. 내용은 /docs와 같은 src/content/developer-docs.ts.
import { renderDocsMarkdown } from '@/content/developer-docs';

export const dynamic = 'force-static';

export function GET() {
  return new Response(renderDocsMarkdown(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
