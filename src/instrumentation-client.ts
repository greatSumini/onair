// 브라우저 오류 수집(Sentry). 녹화실 포함 모든 화면에 싣되, 녹화 중 CPU·업로드를 아끼려고 오류만 보낸다(성능 추적·세션 재생 없음).
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'development',
  tracesSampleRate: 0,
  // IP·쿠키·요청 본문은 보내지 않는다(게스트 미추적, API 키·업로드 본문 보호)
  dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
  // 광고 차단기에 막히지 않게 같은 도메인으로 보낸다(서버의 serveTunnelIntegration이 받는다)
  tunnel: true,
});
