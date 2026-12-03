// Resend로 알림 메일을 보낸다. 키가 없거나 실패해도 부른 쪽 작업은 깨지 않는다(결과만 돌려준다).
import { loadEnv } from './env';

export interface MailSendResult {
  sent: boolean;
  /** 실패·생략 사유 (성공이면 null) */
  reason: string | null;
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendMail(input: { to: string; subject: string; html: string; text: string }): Promise<MailSendResult> {
  const env = loadEnv().mail;
  if (!env.resendApiKey) {
    console.log(`[mail] RESEND_API_KEY가 없어 건너뜀: ${input.subject}`);
    return { sent: false, reason: 'RESEND_API_KEY 없음' };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.resendApiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(env.replyTo ? { reply_to: env.replyTo } : {}),
      }),
    });
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 300);
      console.error('[mail] 발송 실패', res.status, body);
      return { sent: false, reason: `Resend HTTP ${res.status}` };
    }
    return { sent: true, reason: null };
  } catch (error) {
    console.error('[mail] 발송 예외', error);
    return { sent: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
