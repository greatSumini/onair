// 운영 알림: 신규 가입·회차 생성·녹화 시작·녹화 종료를 Discord #onair-dev에 보낸다.
// 웹훅 주소(DISCORD_EVENTS_WEBHOOK_URL)가 없으면 아무것도 하지 않는다. 실패해도 요청 처리에 영향을 주지 않는다.
import { after } from 'next/server';

export type OpsAlert =
  | { kind: 'signed_up'; user: AlertUser }
  | { kind: 'episode_created'; user: AlertUser; episodeId: string; episodeName: string; usedThisMonth: number }
  | { kind: 'recording_started'; user: AlertUser; episodeId: string; episodeName: string; takeId: string }
  | { kind: 'recording_stopped'; user: AlertUser; episodeId: string; episodeName: string; takeId: string; durationMs: number | null };

interface AlertUser {
  id: string;
  name: string;
  email: string;
}

const COLOR = { signed_up: 0x22c55e, episode_created: 0x3b82f6, recording_started: 0xdc2626, recording_stopped: 0x71717a };

/** 이메일 앞부분을 두 글자만 남기고 가린다(Discord는 외부 서비스라 원문을 넘기지 않는다) */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at < 0) return '***';
  const local = email.slice(0, at);
  return `${local.slice(0, Math.min(2, local.length))}***${email.slice(at)}`;
}

function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}시간 ${m}분 ${s}초` : m > 0 ? `${m}분 ${s}초` : `${s}초`;
}

export function toOpsMessage(alert: OpsAlert): Record<string, unknown> {
  const who = `${alert.user.name} (${maskEmail(alert.user.email)})`;
  const base = { color: COLOR[alert.kind], timestamp: new Date().toISOString() };
  let embed: Record<string, unknown>;
  switch (alert.kind) {
    case 'signed_up':
      embed = { title: '🆕 신규 가입', description: who };
      break;
    case 'episode_created':
      embed = {
        title: `📁 새 회차: ${alert.episodeName}`,
        description: who,
        fields: [
          { name: '회차', value: alert.episodeId, inline: true },
          { name: '이번 달', value: `${alert.usedThisMonth}번째`, inline: true },
        ],
      };
      break;
    case 'recording_started':
      embed = {
        title: `🔴 녹화 시작: ${alert.episodeName}`,
        description: who,
        fields: [
          { name: '회차', value: alert.episodeId, inline: true },
          { name: 'take', value: alert.takeId, inline: true },
        ],
      };
      break;
    case 'recording_stopped':
      embed = {
        title: `⏹️ 녹화 종료: ${alert.episodeName}`,
        description: who,
        fields: [
          { name: '회차', value: alert.episodeId, inline: true },
          { name: 'take', value: alert.takeId, inline: true },
          { name: '길이', value: alert.durationMs === null ? '-' : formatDuration(alert.durationMs), inline: true },
        ],
      };
      break;
  }
  const title = String(embed.title).slice(0, 256);
  return { username: 'OnAir', allowed_mentions: { parse: [] }, embeds: [{ ...base, ...embed, title }] };
}

async function send(url: string, alert: OpsAlert): Promise<void> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(toOpsMessage(alert)),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.warn('[ops-alert] Discord 응답', res.status);
  } catch (error) {
    console.warn('[ops-alert] Discord 전송 실패:', error instanceof Error ? error.message : error);
  }
}

/** 응답을 보낸 뒤에 Discord로 알린다. 요청 밖(스크립트·테스트)에서 부르면 바로 보낸다 */
export function notifyOps(alert: OpsAlert): void {
  const url = process.env.DISCORD_EVENTS_WEBHOOK_URL;
  if (!url) return;
  try {
    after(() => send(url, alert));
  } catch {
    void send(url, alert);
  }
}
