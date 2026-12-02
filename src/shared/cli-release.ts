// CLI 단일 실행 파일 릴리스의 계약: 플랫폼 목록 · 저장소 키 · manifest 모양. 서버 라우트와 scripts/release-cli.ts가 같이 쓴다.

/** 설치 스크립트·`podroom update`가 고르는 플랫폼 id → Bun 컴파일 타깃 */
export const CLI_PLATFORMS = {
  'darwin-arm64': 'bun-darwin-arm64',
  'darwin-x64': 'bun-darwin-x64-baseline',
  'linux-x64': 'bun-linux-x64-baseline',
  'linux-arm64': 'bun-linux-arm64',
  'linux-x64-musl': 'bun-linux-x64-musl-baseline',
  'linux-arm64-musl': 'bun-linux-arm64-musl',
  'windows-x64': 'bun-windows-x64-baseline',
} as const;

export type CliPlatform = keyof typeof CLI_PLATFORMS;

export const isCliPlatform = (value: unknown): value is CliPlatform =>
  typeof value === 'string' && Object.hasOwn(CLI_PLATFORMS, value);

const VERSION_RE = /^\d+\.\d+\.\d+$/;
export const isCliVersion = (value: unknown): value is string => typeof value === 'string' && VERSION_RE.test(value);

export const cliFileName = (platform: CliPlatform) => `podroom-${platform}${platform.startsWith('windows') ? '.exe' : ''}`;
/** 녹화 조각(`episodes/`) · 완성본(`results/`)과 분리된 prefix — 보관 기간 자동 만료 규칙의 대상이 아니다 */
export const cliBinaryKey = (version: string, platform: CliPlatform) => `cli/${version}/${cliFileName(platform)}`;
export const cliManifestKey = (version: string) => `cli/${version}/manifest.json`;
/** 지금 배포 중인 버전의 manifest 사본. 릴리스 스크립트가 모든 파일을 올린 뒤 마지막에 덮어쓴다 */
export const CLI_LATEST_KEY = 'cli/latest.json';

export interface CliReleaseFile {
  key: string;
  sha256: string;
  size: number;
}

export interface CliReleaseManifest {
  version: string;
  publishedAtMs: number;
  files: Partial<Record<CliPlatform, CliReleaseFile>>;
}
