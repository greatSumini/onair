'use client';
// 결과 화면의 참가자 × 트랙 종류(마이크·카메라·화면 공유) 업로드 현황 표.
import { Avatar } from '@/components/ui/Avatar';
import { buildTakeRows, formatBytes, type TrackCellState } from '@/shared/summary';
import type { EpisodeStatus, Take, TrackKind } from '@/shared/types';

export interface TrackMatrixProps {
  status: EpisodeStatus;
  take: Take;
}

/** 25fps 1프레임. 이 안이면 시각 맞춤이 정상 */
const SKEW_OK_MS = 40;
const KINDS: TrackKind[] = ['mic', 'cam', 'screen'];
const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };

const STATE_STYLE: Record<TrackCellState, { text: string; pill: string; dot: string }> = {
  done: {
    text: '완료',
    pill: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  uploading: {
    text: '올리는 중',
    pill: 'border-amber-500/30 bg-amber-500/12 text-amber-300',
    dot: 'bg-amber-400',
  },
  broken: {
    text: '끊김',
    pill: 'border-red-500/30 bg-red-500/12 text-red-300',
    dot: 'bg-red-400',
  },
};

const fmtSkew = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(Math.round(ms))}ms`;

export function TrackMatrix({ status, take }: TrackMatrixProps): React.ReactNode {
  const rows = buildTakeRows(status, take);

  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-3.5">
        <h2 className="text-sm font-semibold text-zinc-100">트랙 현황</h2>
        <span className="text-xs text-zinc-500">재입장 시 같은 종류 트랙은 한 칸에 합산됩니다</span>
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-zinc-500">아직 올라온 트랙이 없습니다.</p>
      ) : (
        <div className="overflow-x-auto">
          <table data-testid="result-table" className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.07] text-[12px] text-zinc-500">
                <th className="py-3 pr-4 pl-5 font-medium">참가자</th>
                <th className="px-4 py-3 font-medium">어긋남</th>
                {KINDS.map((kind) => (
                  <th key={kind} className="px-4 py-3 font-medium">
                    {KIND_LABEL[kind]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {rows.map((row) => {
                const rowSkewOk = row.skewMs !== null && Math.abs(row.skewMs) <= SKEW_OK_MS;
                return (
                  <tr key={row.participantId} className="transition-colors hover:bg-white/[0.02]">
                    <td className="py-4 pr-4 pl-5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={row.name} size="sm" />
                        <span className="font-medium text-zinc-100">{row.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 font-mono text-xs tabular-nums">
                      {row.skewMs === null ? (
                        <span className="text-zinc-600">—</span>
                      ) : (
                        <span className={rowSkewOk ? 'text-emerald-400' : 'text-zinc-300'}>{fmtSkew(row.skewMs)}</span>
                      )}
                    </td>
                    {KINDS.map((kind) => {
                      const cell = row.cells[kind];
                      if (!cell) {
                        return (
                          <td key={kind} className="px-4 py-4 text-zinc-600">
                            —
                          </td>
                        );
                      }
                      const st = STATE_STYLE[cell.state];
                      return (
                        <td key={kind} className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.pill}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                            {st.text}
                          </span>
                          <div className="mt-1.5 font-mono text-[11px] tabular-nums text-zinc-500">
                            {cell.pieces > 1 && `${cell.pieces}개 · `}
                            {cell.chunks}조각 · {formatBytes(cell.bytes)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
