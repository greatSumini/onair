// GET /install.ps1 — Windows용 CLI 설치 스크립트. `irm https://podroom.now/install.ps1 | iex`
import { installScript } from '@/server/cli-release';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  // BOM을 붙이지 않는다 — `irm | iex`가 BOM 뒤 첫 줄을 주석이 아니라 명령으로 읽는다
  return new Response(installScript('ps1'), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
