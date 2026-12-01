'use client';
// 참가자 타일 우상단에 표시하는 업로드 상태 배지.
import { uploadStatusLabel, type UploadStatusView } from '@/client/upload-status';

export interface UploadBadgeProps {
  view: UploadStatusView | null;
  recording: boolean;
}

export function UploadBadge({ view, recording }: UploadBadgeProps): React.ReactNode {
  const state = view?.state ?? null;
  const label = view ? uploadStatusLabel(view) : '대기';
  const dotCls =
    state === 'ok'
      ? 'bg-emerald-400'
      : state === 'lagging'
        ? 'bg-amber-400'
        : state === 'offline'
          ? 'bg-red-500'
          : 'bg-zinc-500';
  const pillCls =
    state === 'lagging'
      ? 'border-amber-500/35 bg-amber-950/75 text-amber-200'
      : state === 'offline'
        ? 'border-red-500/35 bg-red-950/75 text-red-200'
        : 'border-white/[0.1] bg-black/55 text-zinc-200';

  return (
    <span
      data-testid="upload-status"
      title={recording ? `업로드 상태: ${label}` : `대기 상태: ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums backdrop-blur-md ${pillCls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />
      <span>{label}</span>
    </span>
  );
}
