// 녹화가 끝나 대본·요약이 준비되면 진행자에게 보내는 메일. 이번 달 전사 시간이 20% 이하로 남았으면 같은 메일에 알린다.
// 메일 클라이언트 호환을 위해 표 레이아웃 + 인라인 스타일만 쓰고, 대본·요약·이름은 모두 HTML 이스케이프한다.
import type { TranscriptQuota, TranscriptView } from '@/shared/transcript';
import type { User } from '@/shared/types';
import { escapeHtml, sendMail, type MailSendResult } from './mail';

const C = { page: '#09090B', card: '#131318', line: '#26262D', text: '#F4F4F6', sub: '#A1A1AA', dim: '#71717A', warn: '#FBBF24' } as const;
const FONT = "'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";
const PREVIEW_LINES = 8;

/** 요약 마크다운(머리글 ##, 글머리표 -, 문단)을 메일용 HTML로 바꾼다. 굵게(**)만 살린다 */
export function summaryToHtml(markdown: string): string {
  const inline = (t: string) => escapeHtml(t).replace(/\*\*(.+?)\*\*/g, `<strong style="color:${C.text};">$1</strong>`);
  const out: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(`<ul style="margin:0 0 14px 0;padding-left:20px;">${list.join('')}</ul>`);
    list = [];
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      out.push(`<div style="margin:18px 0 8px 0;font-size:14px;font-weight:700;color:${C.text};">${inline(heading[1])}</div>`);
    } else if (bullet) {
      list.push(`<li style="margin:0 0 6px 0;">${inline(bullet[1])}</li>`);
    } else {
      flush();
      out.push(`<p style="margin:0 0 14px 0;">${inline(line)}</p>`);
    }
  }
  flush();
  return out.join('');
}

function quotaNote(quota: TranscriptQuota | null): string | null {
  if (!quota || !quota.low) return null;
  const leftMin = Math.max(0, Math.floor((quota.limitSec - quota.usedSec) / 60));
  return leftMin > 0
    ? `이번 달 무료 실시간 전사 시간이 ${leftMin}분 남았어요. 다 쓰면 녹화는 그대로 되고 자막·대본만 다음 달 1일까지 멈춥니다.`
    : '이번 달 무료 실시간 전사 시간을 다 썼어요. 녹화는 그대로 되고 자막·대본은 다음 달 1일에 다시 열립니다.';
}

export function buildTranscriptReadyMail(
  episodeName: string,
  view: TranscriptView,
  quota: TranscriptQuota | null,
): { subject: string; html: string; text: string } {
  const name = episodeName.replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  const subject = `[OnAir] ${name} 회의 요약과 대본이 준비됐어요`;
  const note = quotaNote(quota);
  const preview = view.segments.slice(0, PREVIEW_LINES);
  const more = view.segments.length - preview.length;

  const summaryHtml = view.summary
    ? summaryToHtml(view.summary)
    : `<p style="margin:0;">요약은 만들지 못했어요. 아래 링크에서 전체 대본을 볼 수 있어요.</p>`;
  const previewHtml = preview
    .map((s) => `<div style="margin:0 0 6px 0;"><strong style="color:${C.text};">${escapeHtml(s.speaker)}</strong> ${escapeHtml(s.text)}</div>`)
    .join('');

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:${C.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};font-family:${FONT};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 4px 16px 4px;font-size:13px;font-weight:700;letter-spacing:0.04em;color:${C.sub};">OnAir</td></tr>
      <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:28px 24px;">
        <div style="font-size:19px;font-weight:700;color:${C.text};line-height:1.4;">${escapeHtml(name)}</div>
        <div style="margin:6px 0 22px 0;font-size:13px;color:${C.dim};">${escapeHtml(view.takeId)} · ${view.speakers.map(escapeHtml).join(', ')} · ${view.segments.length}문장</div>
        <div style="font-size:14px;line-height:1.7;color:${C.sub};">${summaryHtml}</div>
        ${previewHtml ? `<div style="margin:22px 0 0 0;padding:16px 0 0 0;border-top:1px solid ${C.line};font-size:13px;line-height:1.6;color:${C.sub};">${previewHtml}${more > 0 ? `<div style="color:${C.dim};">… ${more}문장 더</div>` : ''}</div>` : ''}
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 0 0;"><tr><td style="border-radius:10px;background:${C.text};">
          <a href="${escapeHtml(view.resultPageUrl)}" style="display:inline-block;padding:11px 18px;font-size:14px;font-weight:700;color:${C.page};text-decoration:none;">전체 대본 보기</a>
        </td></tr></table>
        ${note ? `<div style="margin:22px 0 0 0;padding:12px 14px;border:1px solid ${C.line};border-radius:10px;font-size:13px;line-height:1.6;color:${C.warn};">${escapeHtml(note)}</div>` : ''}
      </td></tr>
      <tr><td style="padding:16px 4px 0 4px;font-size:12px;line-height:1.6;color:${C.dim};">이 회차의 진행자라서 받는 알림입니다. 대본은 14일 동안 보관됩니다. 에이전트로 받으려면 MCP <code>get_transcript</code> · <code>onair transcript</code> · <code>transcript.ready</code> 웹훅을 쓰세요.</td></tr>
    </table>
  </td></tr>
</table></body></html>`;

  const text = [
    name,
    `${view.takeId} · ${view.speakers.join(', ')} · ${view.segments.length}문장`,
    '',
    view.summary ?? '요약은 만들지 못했어요. 아래 링크에서 전체 대본을 볼 수 있어요.',
    '',
    `전체 대본: ${view.resultPageUrl}`,
    ...(note ? ['', note] : []),
  ].join('\n');

  return { subject, html, text };
}

export async function sendTranscriptReadyMail(
  owner: Pick<User, 'email'>,
  episodeName: string,
  view: TranscriptView,
  quota: TranscriptQuota | null,
): Promise<MailSendResult> {
  if (!owner.email) return { sent: false, reason: '진행자 이메일 없음' };
  return sendMail({ to: owner.email, ...buildTranscriptReadyMail(episodeName, view, quota) });
}
