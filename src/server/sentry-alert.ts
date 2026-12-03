// Sentry 내부 연동 웹훅을 Discord 메시지로 바꾼다. Sentry 기본 Discord 연동은 유료 요금제 전용이라 직접 중계한다.
import { createHmac, timingSafeEqual } from 'node:crypto';

/** `sentry-hook-signature` = 원문 본문의 HMAC-SHA256(클라이언트 시크릿) hex */
export function verifySentrySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface SentryIssue {
  id?: string;
  shortId?: string;
  title?: string;
  culprit?: string;
  level?: string;
  web_url?: string;
  permalink?: string;
  count?: string | number;
  project?: { slug?: string };
}

/** 알릴 이슈 동작: 새로 생김, 해결했던 것이 다시 열림 */
const NOTIFY_ACTIONS: Record<string, string> = { created: '새 오류', unresolved: '다시 열린 오류' };

const LEVEL_COLOR: Record<string, number> = { fatal: 0x7f1d1d, error: 0xef4444, warning: 0xf59e0b, info: 0x3b82f6 };

/** 알릴 필요가 없는 웹훅이면 null */
export function toDiscordMessage(resource: string | null, payload: unknown): Record<string, unknown> | null {
  if (resource !== 'issue') return null;
  const p = payload as { action?: string; data?: { issue?: SentryIssue } };
  const label = p.action ? NOTIFY_ACTIONS[p.action] : undefined;
  const issue = p.data?.issue;
  if (!label || !issue) return null;
  const url = issue.web_url ?? issue.permalink ?? (issue.id ? `https://onair-nt.sentry.io/issues/${issue.id}/` : undefined);
  const level = issue.level ?? 'error';
  return {
    username: 'Sentry',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `[${label}] ${issue.title ?? '(제목 없음)'}`.slice(0, 256),
        url,
        description: (issue.culprit ?? '').slice(0, 1000) || undefined,
        color: LEVEL_COLOR[level] ?? LEVEL_COLOR.error,
        fields: [
          { name: '이슈', value: issue.shortId ?? issue.id ?? '-', inline: true },
          { name: '수준', value: level, inline: true },
          { name: '프로젝트', value: issue.project?.slug ?? '-', inline: true },
        ],
      },
    ],
  };
}
