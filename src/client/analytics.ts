// 브라우저 쪽 분석 도구(GA4 · Microsoft Clarity · PostHog) 설정과 공용 호출.
// 녹화실·결과·운영자 화면에서는 싣지 않는다 — 녹화 중 CPU·업로드를 아끼고, 가입 없이 들어온 게스트를 추적하지 않는다.
import posthog from 'posthog-js';

export const analyticsConfig = {
  gaId: process.env.NEXT_PUBLIC_GA_ID ?? '',
  clarityId: process.env.NEXT_PUBLIC_CLARITY_ID ?? '',
  posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
};

/** 분석 도구를 싣는 화면. 여기 없는 경로(/{회차}, /{회차}/result, /admin 등)에는 싣지 않는다 */
const TRACKED_PATHS = ['/', '/features', '/pricing', '/dashboard', '/docs', '/privacy', '/terms'];

export function isTrackedPath(pathname: string): boolean {
  return TRACKED_PATHS.some((p) => pathname === p || (p !== '/' && pathname.startsWith(`${p}/`)));
}

let posthogStarted = false;

export function startPosthog(): void {
  if (posthogStarted || !analyticsConfig.posthogKey || typeof window === 'undefined') return;
  posthogStarted = true;
  posthog.init(analyticsConfig.posthogKey, {
    api_host: analyticsConfig.posthogHost,
    person_profiles: 'identified_only',
    capture_pageview: 'history_change',
    // 세션 녹화는 Clarity 하나만 쓴다(같은 화면을 두 번 기록하지 않는다)
    disable_session_recording: true,
  });
}

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

/** 로그인한 진행자를 내부 user id로만 식별한다(이메일·이름은 보내지 않는다) */
export function identifyUser(userId: string): void {
  if (posthogStarted) posthog.identify(userId);
  window.clarity?.('identify', userId);
  window.gtag?.('set', { user_id: userId });
}

/** 화면 안에서 일어난 제품 이벤트를 PostHog로 보낸다(분석 도구를 싣지 않은 화면에서는 아무것도 안 한다) */
export function captureEvent(event: string, properties: Record<string, unknown> = {}): void {
  if (posthogStarted) posthog.capture(event, properties);
}

export function resetAnalyticsUser(): void {
  if (posthogStarted) posthog.reset();
}
