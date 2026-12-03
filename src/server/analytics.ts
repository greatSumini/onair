// 서버에서 PostHog로 제품 이벤트를 보낸다(회차 생성·녹화·합치기·API 호출 등 화면 밖에서 일어나는 일).
// 키(NEXT_PUBLIC_POSTHOG_KEY)가 없으면 아무것도 하지 않는다. 실패해도 요청 처리에 영향을 주지 않는다.
import { after } from 'next/server';

const DEFAULT_HOST = 'https://us.i.posthog.com';

export type ServerEvent =
  | 'signed_in'
  | 'episode_created'
  | 'calendar_event_created'
  | 'calendar_connected'
  | 'calendar_disconnected'
  | 'recording_started'
  | 'recording_stopped'
  | 'assemble_requested'
  | 'api_key_created'
  | 'webhook_saved'
  | 'api_request'
  | 'survey_answered'
  | 'survey_skipped'
  | 'transcript_quota_exceeded'
  | 'transcript_ready';

async function send(distinctId: string, event: ServerEvent, properties: Record<string, unknown>): Promise<void> {
  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!apiKey) return;
  const host = process.env.POSTHOG_HOST || DEFAULT_HOST;
  try {
    await fetch(`${host}/i/v0/e/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        event,
        distinct_id: distinctId,
        properties: { ...properties, $source: 'server', $process_person_profile: true },
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (error) {
    console.warn('[analytics] PostHog 전송 실패:', error instanceof Error ? error.message : error);
  }
}

/** 이벤트를 응답을 보낸 뒤에 전송한다. 요청 밖(스크립트·테스트)에서 부르면 바로 보낸다. distinctId는 내부 user id만 쓴다(이메일 금지) */
export function trackServerEvent(distinctId: string, event: ServerEvent, properties: Record<string, unknown> = {}): void {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
  try {
    after(() => send(distinctId, event, properties));
  } catch {
    void send(distinctId, event, properties);
  }
}

/** API 키로 들어온 요청의 입구(mcp · cli · api)를 가른다 */
export function apiChannel(request: Request): 'mcp' | 'cli' | 'api' {
  if (new URL(request.url).pathname.startsWith('/api/mcp')) return 'mcp';
  if ((request.headers.get('user-agent') ?? '').startsWith('onair-cli/')) return 'cli';
  return 'api';
}
