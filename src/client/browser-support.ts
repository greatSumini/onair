// 녹화실에 들어올 수 있는 환경인지 입장 전에 판별한다. 들어온 뒤 녹화 시작에서 터지지 않게, 못 쓰는 환경은 점검 화면 대신 안내 화면을 띄운다.
// 지원: 컴퓨터의 Chrome·Edge·웨일·Safari·Firefox(scripts/verify-browsers.ts로 입장 → 녹화 → 합치기까지 확인).
// 휴대폰·태블릿은 녹화 중 화면이 꺼지거나 앱을 바꾸면 녹화가 멈춰 PC로 넘긴다(Riverside도 휴대폰 브라우저는 막고 전용 앱으로 보낸다).
// 카카오톡 등 앱 안 브라우저는 컴퓨터여도 장치 권한·저장이 불안정해 기본 브라우저로 넘긴다.
import { pickMimeType } from './recorder';

export type BrowserName = 'Chrome' | 'Edge' | 'Whale' | 'Safari' | 'Firefox';

export type InAppName = '카카오톡' | '네이버' | '인스타그램' | '페이스북' | '라인' | '밴드' | '텔레그램' | '앱';

export type BrowserSupport =
  | { kind: 'supported'; browser: BrowserName }
  /** 휴대폰·태블릿(앱 안 브라우저 포함) — PC로 넘긴다 */
  | { kind: 'mobile'; os: 'ios' | 'android' | 'other'; inApp: InAppName | null }
  /** 컴퓨터의 앱 안 브라우저 — 기본 브라우저로 넘긴다 */
  | { kind: 'in-app'; inApp: InAppName }
  /** 컴퓨터지만 지원하지 않는 브라우저이거나 녹화 기능이 없다 */
  | { kind: 'unsupported'; reason: string };

const IN_APP: [RegExp, InAppName][] = [
  [/KAKAOTALK/i, '카카오톡'],
  [/NAVER\(inapp|NAVER\//, '네이버'],
  [/Instagram/i, '인스타그램'],
  [/FBAN|FBAV|FB_IAB/, '페이스북'],
  [/\bLine\//, '라인'],
  [/BAND\//, '밴드'],
  [/Telegram/i, '텔레그램'],
];

/** UA만으로 판별한다(기능 검사는 detectBrowserSupport가 덧붙인다). maxTouchPoints는 Mac UA를 쓰는 iPad를 가르는 데만 쓴다 */
export function classifyUserAgent(ua: string, maxTouchPoints = 0): BrowserSupport {
  const inApp = IN_APP.find(([re]) => re.test(ua))?.[1] ?? (/; wv\)/.test(ua) ? '앱' : null);
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const android = /Android/.test(ua);
  if (ios || android || /Mobi|Tablet/i.test(ua)) {
    return { kind: 'mobile', os: ios ? 'ios' : android ? 'android' : 'other', inApp };
  }
  if (inApp) return { kind: 'in-app', inApp };
  if (/SamsungBrowser\/|OPR\/|Opera|YaBrowser\/|Vivaldi|Brave/i.test(ua)) {
    return { kind: 'unsupported', reason: '이 브라우저는 아직 지원하지 않습니다.' };
  }
  if (/Edg\//.test(ua)) return { kind: 'supported', browser: 'Edge' };
  if (/Whale\//.test(ua)) return { kind: 'supported', browser: 'Whale' };
  if (/Firefox\//.test(ua)) return { kind: 'supported', browser: 'Firefox' };
  if (/Chrome\//.test(ua)) return { kind: 'supported', browser: 'Chrome' };
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return { kind: 'supported', browser: 'Safari' };
  return { kind: 'unsupported', reason: '이 브라우저는 아직 지원하지 않습니다.' };
}

/** UA 판별 + 녹화에 꼭 필요한 기능(카메라·마이크 접근, 녹화 형식)이 있는지 본다 */
export function detectBrowserSupport(): BrowserSupport {
  const support = classifyUserAgent(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  if (support.kind !== 'supported') return support;
  if (!navigator.mediaDevices?.getUserMedia) {
    return { kind: 'unsupported', reason: '이 브라우저에서는 카메라·마이크를 쓸 수 없습니다.' };
  }
  try {
    pickMimeType('mic', false);
    pickMimeType('cam', false);
  } catch {
    return { kind: 'unsupported', reason: '이 브라우저 버전은 녹화 형식을 지원하지 않습니다. 브라우저를 최신으로 업데이트해 주세요.' };
  }
  return support;
}
