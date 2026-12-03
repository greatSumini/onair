// 서버 오류 수집(Sentry). DSN이 없으면(로컬 개발) 아무것도 보내지 않는다. 엣지 런타임 라우트는 없어 Node 런타임만 켠다.
import * as Sentry from '@sentry/nextjs';

export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? 'development',
    // 오류만 모은다(성능 추적은 끔)
    tracesSampleRate: 0,
    // IP·쿠키·요청 본문은 보내지 않는다(게스트 미추적, API 키·업로드 본문 보호)
    dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
    // 브라우저가 광고 차단기를 피해 보낸 이벤트(`tunnel: true`)를 받아 Sentry로 넘긴다
    integrations: [Sentry.serveTunnelIntegration()],
  });
}

export const onRequestError = Sentry.captureRequestError;
