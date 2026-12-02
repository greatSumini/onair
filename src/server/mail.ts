// 오픈베타 승인 안내 메일. 운영자가 /admin에서 승인하는 순간 Resend로 보낸다.
// 메일 클라이언트 호환을 위해 표(table) 레이아웃 + 인라인 스타일만 쓰고, 사용자 입력은 모두 HTML 이스케이프한다.
// 키가 없으면 콘솔 로그로 우회하고, 발송이 실패해도 승인 자체는 깨지 않는다(결과만 돌려준다).
import type { BetaApplication, User } from '@/shared/types';
import { loadEnv } from './env';

export interface ApprovalEmailContext {
  appOrigin: string;
  monthlyEpisodeLimit: number;
  maxParticipants: number;
  resultRetentionDays: number;
}

export interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}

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

function oneLine(text: string, maxLen: number): string {
  return text.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

const C = {
  page: '#09090B',
  card: '#131318',
  line: '#26262D',
  text: '#F4F4F6',
  sub: '#A1A1AA',
  dim: '#71717A',
  rec: '#EF4444',
  ok: '#4ADE80',
} as const;

const FONT =
  "'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";

export function buildApprovalEmail(
  user: Pick<User, 'name'>,
  application: Pick<BetaApplication, 'channelName'> | null,
  ctx: ApprovalEmailContext,
): BuiltEmail {
  const name = oneLine(user.name, 40) || '진행자';
  const channel = application ? oneLine(application.channelName, 60) : '';
  const dashboardUrl = `${ctx.appOrigin}/dashboard`;
  const docsUrl = `${ctx.appOrigin}/docs`;
  const subject = `[PodRoom] 오픈베타 승인 — ${name}님, 지금 바로 녹화를 시작할 수 있어요`;
  const lead = channel
    ? `신청해 주신 <strong style="color:${C.text};">${escapeHtml(channel)}</strong> 녹화를 지금 바로 시작할 수 있어요.`
    : '지금 바로 첫 녹화를 시작할 수 있어요.';

  const steps: Array<[string, string]> = [
    ['회차 만들기', '대시보드에서 새 회차를 만들면 녹화실이 열려요.'],
    ['게스트에게 링크 보내기', '게스트는 설치·가입 없이 링크 하나로 입장해요.'],
    ['원본 폴더 내려받기', '각자 브라우저에서 녹화한 1080p·48kHz 원본을 편집용 폴더로 받아요.'],
  ];
  const stepRows = steps
    .map(
      ([title, desc], i) => `
              <tr>
                <td valign="top" width="36" style="padding:0 0 18px 0;">
                  <div style="width:26px;height:26px;line-height:26px;border-radius:13px;background:${C.page};border:1px solid ${C.line};color:${C.text};font-size:12px;font-weight:700;text-align:center;">${i + 1}</div>
                </td>
                <td valign="top" style="padding:2px 0 18px 0;">
                  <div style="font-size:15px;font-weight:600;color:${C.text};">${title}</div>
                  <div style="font-size:13px;line-height:20px;color:${C.sub};margin-top:3px;">${desc}</div>
                </td>
              </tr>`,
    )
    .join('');

  const limits: Array<[string, string]> = [
    [`월 ${ctx.monthlyEpisodeLimit}회`, '회차 생성'],
    [`최대 ${ctx.maxParticipants}명`, '회차당 참여자'],
    [`${ctx.resultRetentionDays}일`, '결과 보관'],
  ];
  const limitCells = limits
    .map(
      ([value, label]) => `
                <td width="33%" align="center" style="padding:14px 6px;">
                  <div style="font-size:17px;font-weight:700;color:${C.text};">${value}</div>
                  <div style="font-size:12px;color:${C.dim};margin-top:4px;">${label}</div>
                </td>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">오픈베타 승인이 끝났어요. 대시보드에서 첫 회차를 만들어 보세요.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;font-family:${FONT};letter-spacing:-0.2px;word-break:keep-all;">
        <tr>
          <td style="padding:0 4px 24px 4px;">
            <span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${C.rec};vertical-align:middle;"></span>
            <span style="font-size:17px;font-weight:700;color:${C.text};vertical-align:middle;margin-left:8px;">PodRoom</span>
          </td>
        </tr>
        <tr>
          <td style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:36px 32px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="border:1px solid ${C.line};border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600;color:${C.ok};background:${C.page};">● 오픈베타 승인됨</td>
              </tr>
            </table>
            <h1 style="margin:20px 0 0 0;font-size:24px;line-height:34px;font-weight:700;color:${C.text};">${escapeHtml(name)}님,<br>PodRoom 오픈베타에 승인됐어요</h1>
            <p style="margin:14px 0 0 0;font-size:15px;line-height:24px;color:${C.sub};">${lead}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;">
              <tr>
                <td style="border-radius:12px;background:${C.text};">
                  <a href="${escapeHtml(dashboardUrl)}" target="_blank" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:700;color:${C.page};text-decoration:none;border-radius:12px;">대시보드에서 녹화 시작하기 →</a>
                </td>
              </tr>
            </table>
            <div style="height:1px;background:${C.line};margin:32px 0 26px 0;line-height:1px;font-size:0;">&nbsp;</div>
            <div style="font-size:12px;font-weight:600;color:${C.dim};letter-spacing:0.4px;margin-bottom:16px;">3단계면 첫 녹화가 끝나요</div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stepRows}
            </table>
            <div style="font-size:12px;font-weight:600;color:${C.dim};letter-spacing:0.4px;margin:6px 0 10px 0;">오픈베타 사용 한도</div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};border:1px solid ${C.line};border-radius:12px;">
              <tr>${limitCells}
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:22px 4px 0 4px;font-size:12px;line-height:19px;color:${C.dim};">
            API · MCP · CLI로 녹화 완료를 자동화하려면 <a href="${escapeHtml(docsUrl)}" target="_blank" style="color:${C.sub};text-decoration:underline;">사용법 문서</a>를 참고하세요.<br>
            이 메일은 PodRoom 오픈베타 신청을 승인하면서 한 번 보내 드리는 안내예요.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [
    `${name}님, PodRoom 오픈베타에 승인됐어요.`,
    channel ? `신청해 주신 ${channel} 녹화를 지금 바로 시작할 수 있어요.` : '지금 바로 첫 녹화를 시작할 수 있어요.',
    '',
    `대시보드: ${dashboardUrl}`,
    '',
    ...steps.map(([title, desc], i) => `${i + 1}. ${title} — ${desc}`),
    '',
    `오픈베타 한도: 월 ${ctx.monthlyEpisodeLimit}회 회차 생성 · 회차당 최대 ${ctx.maxParticipants}명 · 결과 ${ctx.resultRetentionDays}일 보관`,
    `사용법 문서: ${docsUrl}`,
  ].join('\n');

  return { subject, html, text };
}

/** 승인 안내 메일을 보낸다. 예외를 던지지 않고 결과만 돌려준다 */
export async function sendApprovalEmail(
  user: Pick<User, 'name' | 'email'>,
  application: Pick<BetaApplication, 'channelName'> | null,
): Promise<MailSendResult> {
  const env = loadEnv();
  const email = buildApprovalEmail(user, application, {
    appOrigin: env.appOrigin,
    monthlyEpisodeLimit: env.beta.monthlyEpisodeLimit,
    maxParticipants: env.beta.maxParticipants,
    resultRetentionDays: env.beta.resultRetentionDays,
  });
  if (!env.mail.resendApiKey) {
    console.log('[mail-dev]', JSON.stringify({ to: user.email, subject: email.subject }));
    return { sent: false, reason: 'RESEND_API_KEY가 없어 발송을 건너뛰었습니다' };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.mail.resendApiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.mail.from,
        to: [user.email],
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(env.mail.replyTo ? { reply_to: env.mail.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 200);
      console.warn(`[mail] 승인 메일 발송 실패 (${res.status}) ${body}`);
      return { sent: false, reason: `Resend ${res.status}: ${body}` };
    }
    return { sent: true, reason: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('[mail] 승인 메일 발송 예외:', message);
    return { sent: false, reason: message };
  }
}
