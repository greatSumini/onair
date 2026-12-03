// 완료 웹훅 최근 전송 기록 리스트 (최대 5건).
import {
  formatFullDateTimeWithSeconds,
  formatRelativeTime,
  formatShortDateTime,
  toIsoString,
} from '@/shared/date';
import type { WebhookDelivery, WebhookEvent } from '@/shared/types';

const EVENT_LABELS: Record<WebhookEvent, string> = {
  'assemble.succeeded': '합치기 완료',
  'assemble.failed': '합치기 실패',
  'transcript.ready': '대본 준비',
  'webhook.test': '테스트',
};

export function WebhookDeliveryList({ deliveries }: { deliveries: WebhookDelivery[] }) {
  if (deliveries.length === 0) return null;

  return (
    <div className="mt-5 border-t border-white/[0.07] pt-4">
      <div className="mb-2 text-xs font-medium text-zinc-400">최근 전송 기록</div>
      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
        {deliveries.slice(0, 5).map((d) => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  d.state === 'succeeded'
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/25 bg-red-500/10 text-red-300'
                }`}
              >
                {d.state === 'succeeded' ? `HTTP ${d.httpStatus ?? 200}` : d.httpStatus ? `HTTP ${d.httpStatus}` : '실패'}
              </span>
              <span className="font-medium text-zinc-200">{EVENT_LABELS[d.event]}</span>
              {d.episodeId && (
                <span className="truncate font-mono text-[11px] text-zinc-500">
                  {d.episodeId}
                  {d.takeId ? `/${d.takeId}` : ''}
                </span>
              )}
              {d.state === 'failed' && d.error && (
                <span className="truncate text-[11px] text-red-300/80">{d.error}</span>
              )}
            </div>
            <time
              dateTime={toIsoString(d.createdAtMs)}
              title={formatFullDateTimeWithSeconds(d.createdAtMs)}
              className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500"
            >
              {formatShortDateTime(d.createdAtMs)}
              <span className="ml-1 font-sans">({formatRelativeTime(d.createdAtMs)})</span>
            </time>
          </div>
        ))}
      </div>
    </div>
  );
}
