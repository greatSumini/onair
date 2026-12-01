// 베타 신청 접수 시 Discord Webhook 알림 전송. allowed_mentions를 비워 멘션 주입을 차단하고, 장애 시 신청 저장을 깨지 않는다.
import type { BetaApplication, User } from '@/shared/types';
import { loadEnv } from './env';

export interface DiscordWebhookPayload {
  content: string;
  allowed_mentions: { parse: [] };
}

function cleanLine(text: string, maxLen: number): string {
  return text.replace(/[\r\n]+/g, ' ').replaceAll('@', '@\u200b').trim().slice(0, maxLen);
}

export function buildBetaApplicationPayload(user: User, application: BetaApplication): DiscordWebhookPayload {
  const lines = [
    '**새 오픈베타 신청서 (podroom.now)**',
    `- 신청자: ${cleanLine(user.name, 60)} (${cleanLine(user.email, 120)})`,
    `- 채널/프로그램: ${cleanLine(application.channelName, 80)}`,
    `- 인원 · 빈도: ${application.peopleCount}명 · ${cleanLine(application.frequency, 40)}`,
  ];
  if (application.note.trim()) {
    lines.push(`- 메모: ${cleanLine(application.note, 300)}`);
  }
  lines.push(`- 승인 페이지: ${loadEnv().appOrigin}/admin`);

  return {
    content: lines.join('\n').slice(0, 1900),
    allowed_mentions: { parse: [] },
  };
}

/** 웹훅 URL이 없으면 콘솔 로그로 우회하고, 전송 실패해도 예외를 던지지 않는다 */
export async function notifyBetaApplication(
  user: User,
  application: BetaApplication,
): Promise<{ sent: boolean; payload: DiscordWebhookPayload }> {
  const payload = buildBetaApplicationPayload(user, application);
  const webhookUrl = loadEnv().discordWebhookUrl;
  if (!webhookUrl) {
    console.log('[discord-dev]', JSON.stringify(payload));
    return { sent: false, payload };
  }
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn(`[discord] 웹훅 전송 실패 (${res.status})`);
      return { sent: false, payload };
    }
    return { sent: true, payload };
  } catch (error) {
    console.warn('[discord] 웹훅 전송 예외:', error instanceof Error ? error.message : error);
    return { sent: false, payload };
  }
}
