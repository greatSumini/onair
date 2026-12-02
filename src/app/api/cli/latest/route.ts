// GET /api/cli/latest — 지금 배포 중인 CLI 실행 파일 버전(공개).
// `?platform=…&format=text`면 설치 스크립트가 읽기 쉬운 한 줄(`버전 sha256 크기`)로 준다.
import { getCliRelease } from '@/server/cli-release';
import { HttpError, handle, json } from '@/server/http';
import { isCliPlatform } from '@/shared/cli-release';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const query = new URL(request.url).searchParams;
    const manifest = await getCliRelease();
    if (query.get('format') !== 'text') {
      return json({
        version: manifest.version,
        publishedAtMs: manifest.publishedAtMs,
        files: Object.fromEntries(
          Object.entries(manifest.files).map(([platform, file]) => [platform, { sha256: file.sha256, size: file.size }]),
        ),
      });
    }
    const platform = query.get('platform');
    const file = isCliPlatform(platform) ? manifest.files[platform] : undefined;
    if (!file) throw new HttpError(404, `지원하지 않는 플랫폼입니다: ${platform}`);
    return new Response(`${manifest.version} ${file.sha256} ${file.size}\n`, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  });
}
