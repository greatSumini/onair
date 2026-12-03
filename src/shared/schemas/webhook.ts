// 완료 웹훅 설정 폼·API 공통 검증 스키마 (DNS·SSRF 차단은 서버 src/server/webhook.ts가 추가로 수행).
import { z } from 'zod';
import type {
  UpdateWebhookSettingsRequest,
  WebhookConfigPublic,
  WebhookSubscribableEvent,
} from '@/shared/types';

export const WEBHOOK_URL_MAX = 2048;
export const WEBHOOK_AUTH_HEADER_MAX = 1024;
export const WEBHOOK_AUTH_HEADER_CONTROL_RE = /[\r\n\u0000-\u001f\u007f]/;

export const WEBHOOK_SUBSCRIBABLE_EVENTS = [
  'assemble.succeeded',
  'assemble.failed',
  'transcript.ready',
] as const satisfies readonly WebhookSubscribableEvent[];

function isLocalhostHost(hostname: string): boolean {
  const host = (
    hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname
  ).toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

/** 클라이언트/서버 공통 URL 순수 문법 검증 (실제 DNS/IP SSRF 검증은 서버 전용) */
export const webhookUrlSyntaxSchema = z
  .string({ error: '웹훅 URL을 입력해 주세요' })
  .trim()
  .min(1, '웹훅 URL을 입력해 주세요')
  .max(WEBHOOK_URL_MAX, `웹훅 URL은 1~${WEBHOOK_URL_MAX}자로 입력해 주세요`)
  .superRefine((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({ code: 'custom', message: '올바른 URL 형식이 아닙니다' });
      return;
    }

    if (parsed.username || parsed.password) {
      ctx.addIssue({
        code: 'custom',
        message: 'URL에 사용자명·비밀번호를 포함할 수 없습니다. Authorization 헤더를 사용해 주세요',
      });
      return;
    }

    if (parsed.protocol === 'http:') {
      if (!isLocalhostHost(parsed.hostname)) {
        ctx.addIssue({ code: 'custom', message: '웹훅 URL은 https:// 로 시작해야 합니다' });
      }
      return;
    }

    if (parsed.protocol !== 'https:') {
      ctx.addIssue({ code: 'custom', message: '웹훅 URL은 https:// 프로토콜만 지원합니다' });
    }
  });

/** 클라이언트 Authorization 헤더 입력 검증 (빈 문자열은 기존 유지 또는 미설정) */
export const webhookAuthHeaderInputSchema = z
  .string({ error: 'Authorization 헤더 형식이 올바르지 않습니다' })
  .trim()
  .max(WEBHOOK_AUTH_HEADER_MAX, `Authorization 헤더는 ${WEBHOOK_AUTH_HEADER_MAX}자 이하로 입력해 주세요`)
  .refine((value) => !WEBHOOK_AUTH_HEADER_CONTROL_RE.test(value), {
    message: 'Authorization 헤더에 줄바꿈이나 제어 문자를 포함할 수 없습니다',
  });

/** 클라이언트 웹훅 설정 폼 스키마 */
export const webhookSettingsFormSchema = z
  .object({
    url: webhookUrlSyntaxSchema,
    enabled: z.boolean(),
    onSucceeded: z.boolean(),
    onFailed: z.boolean(),
    onTranscript: z.boolean(),
    authHeaderInput: webhookAuthHeaderInputSchema,
    clearAuthHeader: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (!data.onSucceeded && !data.onFailed && !data.onTranscript) {
      ctx.addIssue({
        code: 'custom',
        path: ['onSucceeded'],
        message: '최소 1개 이상의 이벤트를 선택해 주세요.',
      });
    }
  });

export type WebhookSettingsFormValues = z.input<typeof webhookSettingsFormSchema>;

/** 서버 응답 → RHF 폼 초기값 변환 */
export function toWebhookFormValues(cfg: WebhookConfigPublic | null): WebhookSettingsFormValues {
  if (!cfg) {
    return {
      url: '',
      enabled: true,
      onSucceeded: true,
      onFailed: false,
      onTranscript: false,
      authHeaderInput: '',
      clearAuthHeader: false,
    };
  }
  return {
    url: cfg.url,
    enabled: cfg.enabled,
    onSucceeded: cfg.events.includes('assemble.succeeded'),
    onFailed: cfg.events.includes('assemble.failed'),
    onTranscript: cfg.events.includes('transcript.ready'),
    authHeaderInput: '',
    clearAuthHeader: false,
  };
}

/** RHF 검증 완료 폼 값 → PUT /api/webhooks/settings 요청 본문 변환 */
export function toUpdateWebhookPayload(
  values: z.output<typeof webhookSettingsFormSchema>,
): UpdateWebhookSettingsRequest {
  const events: WebhookSubscribableEvent[] = [];
  if (values.onSucceeded) events.push('assemble.succeeded');
  if (values.onFailed) events.push('assemble.failed');
  if (values.onTranscript) events.push('transcript.ready');

  const authHeader = values.clearAuthHeader
    ? ''
    : values.authHeaderInput
      ? values.authHeaderInput
      : undefined;

  return {
    url: values.url,
    enabled: values.enabled,
    events,
    ...(authHeader !== undefined ? { authHeader } : {}),
  };
}

/** 서버 PUT /api/webhooks/settings 요청 본문 스키마 (URL SSRF·이벤트 화이트리스트 상세 검증과 함께 사용) */
export const updateWebhookSettingsRequestSchema = z.object({
  url: z.string({ error: '웹훅 URL을 입력해 주세요' }),
  enabled: z.boolean().optional().default(true),
  events: z
    .array(z.string(), { error: '최소 1개 이상의 웹훅 이벤트를 선택해 주세요' })
    .min(1, '최소 1개 이상의 웹훅 이벤트를 선택해 주세요'),
  authHeader: z.string({ error: 'Authorization 헤더 형식이 올바르지 않습니다' }).nullish(),
  rotateSecret: z.boolean().optional().default(false),
});
