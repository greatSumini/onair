import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';

const config: NextConfig = {
  reactStrictMode: false, // 장치·녹화기를 두 번 여는 일을 막는다
};

// 빌드 시 소스맵을 Sentry(onair-nt/onair-web)에 올린다. SENTRY_AUTH_TOKEN이 없으면(로컬) 업로드만 건너뛴다.
export default withSentryConfig(config, {
  org: 'onair-nt',
  project: 'onair-web',
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true },
  // 성능 추적을 끄므로 화면 이동 계측 훅(onRouterTransitionStart)은 두지 않는다
  suppressOnRouterTransitionStartWarning: true,
});
