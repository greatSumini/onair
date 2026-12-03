// POST /api/sentry/webhook — Sentry 내부 연동(onair-nt "Discord 알림")이 보내는 이슈 웹훅을 Discord #onair-dev로 넘긴다.
import { toDiscordMessage, verifySentrySignature } from '@/server/sentry-alert';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const secret = process.env.SENTRY_WEBHOOK_SECRET;
  const discordUrl = process.env.DISCORD_SENTRY_WEBHOOK_URL;
  if (!secret || !discordUrl) return new Response('not configured', { status: 503 });

  const raw = await request.text();
  if (!verifySentrySignature(raw, request.headers.get('sentry-hook-signature'), secret)) {
    return new Response('invalid signature', { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('bad json', { status: 400 });
  }

  const message = toDiscordMessage(request.headers.get('sentry-hook-resource'), payload);
  if (!message) return new Response(null, { status: 204 });

  const res = await fetch(discordUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });
  // 실패하면 Sentry가 다시 보내도록 5xx로 돌려준다
  return new Response(null, { status: res.ok ? 204 : 502 });
}
