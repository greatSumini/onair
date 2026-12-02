// GET /install.ps1 — Windows용 CLI 설치 스크립트. `irm https://podroom.now/install.ps1 | iex`
import { installScript } from '@/server/cli-release';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  // PowerShell 5.1이 한글을 깨뜨리지 않게 UTF-8 BOM을 붙인다
  return new Response(`﻿${installScript('ps1')}`, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
