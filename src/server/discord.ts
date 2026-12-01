// 베타 신청 접수 시 Discord Webhook 알림 전송. allowed_mentions를 비워 멘션 주입을 차단하고, 장애 시 신청 저장을 깨지 않는다.
import type { BetaApplication, User } from '@/shared/types';
import { loadEnv } from './env';

export interface DiscordWebhookPayload {
  content: string;
  allowed_mentions: { parse: [] };
}

export function buildBetaApplicationPayload(_user: User, _application: BetaApplication): DiscordWebhookPayload {
  throw new Error('미구현');
}

/** 웹훅 URL이 없으면 콘솔 로그로 우회하고, 전송 실패해도 예외를 던지지 않는다 */
export async function notifyBetaApplication(_user: User, _application: BetaApplication): Promise<{
  sent: boolean;
  payload: DiscordWebhookPayload;
}> {
  void loadEnv;
  throw new Error('미구현');
}
