'use client';
// 화면 5 — 회차 결과(진행자). KPI 요약 카드 · 참가자×트랙 표 · CLI 받기 명령.
import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  HardDrive,
  Terminal,
} from 'lucide-react';
import { api } from '@/client/api';
import { Avatar } from '@/components/ui/Avatar';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import { deriveTakeSummary, formatBytes, formatDuration } from '@/shared/summary';
import type { EpisodeStatus, Take, TrackKind, TrackStatus } from '@/shared/types';

export interface ResultScreenProps {
  episodeId: string;
  token: string;
}

const POLL_MS = 5_000;
/** 정지 직후에는 마지막 조각·meta가 아직 올라오는 중이다. 이 시간이 지나도 meta가 없으면 끊김으로 본다 */
const STOP_GRACE_MS = 30_000;
/** 25fps 1프레임. 이 안이면 시각 맞춤이 정상 */
const SKEW_OK_MS = 40;

const KINDS: TrackKind[] = ['mic', 'cam', 'screen'];
const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };

type CellState = 'done' | 'uploading' | 'broken';
const STATE_STYLE: Record<CellState, { text: string; pill: string; dot: string }> = {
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
/** 클수록 나쁘다 */
const STATE_RANK: Record<CellState, number> = { done: 0, uploading: 1, broken: 2 };

function trackKind(track: TrackStatus): TrackKind {
  return track.meta?.kind ?? (track.trackId.split('-')[0] as TrackKind);
}

function trackState(track: TrackStatus, take: Take, serverNowMs: number): CellState {
  const chunkCount = track.meta?.chunkCount ?? null;
  if (chunkCount !== null && track.uploadedChunks >= chunkCount) return 'done';
  if (chunkCount === null && take.stoppedAtMs !== null && serverNowMs - take.stoppedAtMs > STOP_GRACE_MS) return 'broken';
  return 'uploading';
}

interface Cell {
  state: CellState;
  pieces: number;
  chunks: number;
  bytes: number;
}

interface Row {
  participantId: string;
  name: string;
  /** 이 사람 첫 마이크(없으면 카메라) 트랙이 take 0초보다 늦게(+) 시작한 정도 */
  skewMs: number | null;
  cells: Partial<Record<TrackKind, Cell>>;
}

function buildRows(status: EpisodeStatus, take: Take): Row[] {
  const names = new Map(status.participants.map((p) => [p.id, p.displayName]));
  const order = new Map(status.participants.map((p, i) => [p.id, i]));
  const rows = new Map<string, Row>();
  for (const track of status.tracks) {
    if (track.takeId !== take.id) continue;
    let row = rows.get(track.participantId);
    if (!row) {
      row = { participantId: track.participantId, name: names.get(track.participantId) ?? track.participantId, skewMs: null, cells: {} };
      rows.set(track.participantId, row);
    }
    const kind = trackKind(track);
    const state = trackState(track, take, status.serverNowMs);
    const prev = row.cells[kind];
    row.cells[kind] = prev
      ? {
          state: STATE_RANK[state] > STATE_RANK[prev.state] ? state : prev.state,
          pieces: prev.pieces + 1,
          chunks: prev.chunks + track.uploadedChunks,
          bytes: prev.bytes + track.bytes,
        }
      : { state, pieces: 1, chunks: track.uploadedChunks, bytes: track.bytes };
  }
  for (const row of rows.values()) {
    const first = (kind: TrackKind) =>
      status.tracks.find((t) => t.takeId === take.id && t.participantId === row.participantId && t.trackId === `${kind}-01` && t.meta);
    const base = first('mic') ?? first('cam');
    row.skewMs = base?.meta ? base.meta.startedAtMs - take.startAtMs : null;
  }
  return [...rows.values()].sort(
    (a, b) => (order.get(a.participantId) ?? Infinity) - (order.get(b.participantId) ?? Infinity),
  );
}

const fmtBytes = (n: number) => (n > 0 ? formatBytes(n) : '0KB');
const fmtSkew = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(Math.round(ms))}ms`;

export function ResultScreen({ episodeId, token }: ResultScreenProps): React.ReactNode {
  const [status, setStatus] = useState<EpisodeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickedTakeId, setPickedTakeId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = async () => {
      try {
        const next = await api.episodeStatus(episodeId, token);
        if (cancelled) return;
        setStatus(next);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
      }
      if (!cancelled) timer = setTimeout(load, POLL_MS);
    };
    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, [episodeId, token]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('복사하지 못했습니다. 명령을 직접 선택해 복사해 주세요.');
    }
  };

  const top = (
    <TopBar
      title={status?.episode.name ?? '회차 결과'}
      subtitle="결과"
      role="host"
      homeHref="/"
      right={
        <>
          {status && status.role === 'host' && (
            <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              5초마다 갱신
            </span>
          )}
          <a
            href="/"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>회차 목록</span>
          </a>
        </>
      }
    />
  );

  if (!status) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        {error ? (
          <StateMessage kind="error" title="결과를 열 수 없습니다" body={error} />
        ) : (
          <StateMessage kind="loading" title="회차 결과를 불러오는 중" body="트랙 업로드 현황을 확인하고 있습니다." />
        )}
      </div>
    );
  }

  if (status.role !== 'host') {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        <StateMessage kind="error" title="진행자 링크로 열어 주세요" body="회차 결과는 진행자만 볼 수 있습니다." />
      </div>
    );
  }

  const takes = status.episode.takes;
  if (takes.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        <StateMessage
          kind="empty"
          title="아직 녹화가 없습니다"
          body="녹화실에서 녹화를 시작하면 참가자별 원본 트랙이 이곳에 쌓입니다."
        />
      </div>
    );
  }

  const take = takes.find((t) => t.id === pickedTakeId) ?? takes[takes.length - 1];
  const summary = deriveTakeSummary(take, status.tracks);
  const rows = buildRows(status, take);
  const totalTrackCount = status.tracks.filter((t) => t.takeId === take.id).length;
  const skewOk = summary.maxSkewMs !== null && summary.maxSkewMs <= SKEW_OK_MS;
  const command = `pnpm cli pull ${episodeId}${takes.length > 1 ? ` --take ${take.id}` : ''}`;

  return (
    <div className="flex min-h-screen flex-col">
      {top}

      <main className="mx-auto w-full max-w-[980px] flex-1 space-y-7 px-6 py-10">
        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>새로 불러오지 못했습니다: {error}</span>
          </div>
        )}

        {/* 멀티 테이크 세그먼트 탭 */}
        {takes.length > 1 && (
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#111114] p-1">
            {takes.map((t, i) => {
              const active = t.id === take.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPickedTakeId(t.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#F4F4F6] font-semibold text-[#09090B]'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                  }`}
                >
                  <span>{i + 1}번째 녹화</span>
                  <span className={`font-mono text-[11px] ${active ? 'text-zinc-600' : 'text-zinc-500'}`}>{t.id}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 3열 KPI 스탯 카드 */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>녹화 길이</span>
              <Clock className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tabular-nums tracking-tight text-zinc-100">
              {summary.durationMs === null ? '녹화 중' : formatDuration(summary.durationMs)}
            </div>
            <div className="mt-1.5 text-xs text-zinc-500">
              {summary.durationMs === null ? '현재 녹화가 진행 중입니다' : `테이크 ${take.id} 완료`}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>최대 시작 어긋남</span>
              <Activity className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${
                  summary.maxSkewMs === null
                    ? 'text-zinc-500'
                    : skewOk
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                }`}
              >
                {summary.maxSkewMs === null ? '—' : `${Math.round(summary.maxSkewMs)}ms`}
              </span>
              {summary.maxSkewMs !== null && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    skewOk
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/30 bg-amber-500/12 text-amber-300'
                  }`}
                >
                  {skewOk ? '정상' : 'CLI 보정'}
                </span>
              )}
            </div>
            <div className="mt-1.5 text-xs text-zinc-500">목표 ≤{SKEW_OK_MS}ms · 합치기 시 0초 자동 정렬</div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>전체 용량</span>
              <HardDrive className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tabular-nums tracking-tight text-zinc-100">
              {fmtBytes(summary.totalBytes)}
            </div>
            <div className="mt-1.5 text-xs tabular-nums text-zinc-500">
              참가자 {rows.length}명 · 트랙 {totalTrackCount}개
            </div>
          </div>
        </section>

        {/* 참가자 × 트랙 테이블 */}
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
                                {cell.chunks}조각 · {fmtBytes(cell.bytes)}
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

        {/* 결과 폴더 받기 (CLI 터미널 카드) */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Terminal className="h-4 w-4 text-zinc-400" />
            <h2>결과 폴더 받기</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            이 레포 폴더에서 실행하면 <code className="font-mono text-zinc-300">./out-episodes</code> 아래에 시각을 맞춘 원본 트랙과{' '}
            <code className="font-mono text-zinc-300">manifest.json</code>이 생성됩니다.
          </p>
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-[#09090B] py-2 pr-2 pl-3.5">
            <span className="select-none font-mono text-sm text-zinc-600" aria-hidden="true">
              $
            </span>
            <code
              data-testid="pull-command"
              className="flex-1 overflow-x-auto whitespace-nowrap font-mono text-[13.5px] text-zinc-100 select-all"
            >
              {command}
            </code>
            <button
              type="button"
              onClick={() => void copy(command)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                copied
                  ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                  : 'bg-[#F4F4F6] text-[#09090B] hover:bg-white'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? '복사됨' : '복사'}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
