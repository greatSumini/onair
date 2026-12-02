// GET /install.sh — macOS · Linux용 CLI 설치 스크립트. `curl -fsSL https://podroom.now/install.sh | sh`
import { installScript } from '@/server/cli-release';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  return new Response(installScript('sh'), {
    headers: { 'content-type': 'text/x-shellscript; charset=utf-8', 'cache-control': 'no-store' },
  });
}
