// GET /api/cli/download/[platform]?v=버전 — CLI 실행 파일(공개). 저장소의 서명 주소로 넘긴다(v를 빼면 최신).
import { getCliRelease } from '@/server/cli-release';
import { loadEnv } from '@/server/env';
import { HttpError, handle } from '@/server/http';
import { getStorage } from '@/server/storage';
import { cliFileName, isCliPlatform } from '@/shared/cli-release';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ platform: string }> }): Promise<Response> {
  return handle(async () => {
    const { platform } = await context.params;
    if (!isCliPlatform(platform)) throw new HttpError(404, `지원하지 않는 플랫폼입니다: ${platform}`);
    const manifest = await getCliRelease(new URL(request.url).searchParams.get('v'));
    const file = manifest.files[platform];
    if (!file) throw new HttpError(404, `${manifest.version}에 ${platform} 파일이 없습니다`);
    const url = await getStorage().presignGet(file.key, cliFileName(platform), 600);
    return new Response(null, {
      status: 302,
      // 로컬 저장소는 상대 경로를 준다 — 서버 주소를 붙인다(R2는 이미 전체 주소)
      headers: { location: new URL(url, loadEnv().appOrigin).toString(), 'cache-control': 'no-store' },
    });
  });
}
