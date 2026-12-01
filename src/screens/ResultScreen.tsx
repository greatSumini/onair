'use client';
// 화면 5 — 회차 결과(진행자). 올라온 트랙 현황과 받기 명령을 보여 준다. 시안: mockups/5-result.html
import { useEffect, useRef, useState } from 'react';
import { api } from '@/client/api';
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

const STYLE = `
button.btn, a.btn { cursor: pointer; font-family: inherit; text-decoration: none; }
.res-stat .v { font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
.res-tabs { display: flex; gap: 8px; margin-top: 20px; flex-wrap: wrap; }
.res-tabs .btn.on { background: #e8e8ea; color: #111214; border-color: #e8e8ea; font-weight: 600; }
.res-cmd { flex: 1; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; background: #111214; border: 1px solid #33343a; border-radius: 8px; padding: 10px 12px; overflow-x: auto; white-space: nowrap; }
`;

const KINDS: TrackKind[] = ['mic', 'cam', 'screen'];
const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };

type CellState = 'done' | 'uploading' | 'broken';
const STATE_LABEL: Record<CellState, { text: string; cls: string }> = {
  done: { text: '완료', cls: 'ok' },
  uploading: { text: '올리는 중', cls: 'warn' },
  broken: { text: '끊김', cls: 'bad' },
};
/** 클수록 나쁘다 */
const STATE_RANK: Record<CellState, number> = { done: 0, uploading: 1, broken: 2 };

function trackKind(track: TrackStatus): TrackKind {
  return track.meta?.kind ?? (track.trackId.split('-')[0] as TrackKind);
}

/** 완료: chunkCount와 올라온 조각 수가 같음 / 끊김: take가 멈췄는데 chunkCount가 없음 / 그 밖은 올리는 중 */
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

function Stat({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="res-stat">
      <div className="muted small">{label}</div>
      <div className={`v ${cls ?? ''}`}>{value}</div>
    </div>
  );
}

/**
 * - api.episodeStatus를 5초마다 다시 불러 갱신한다(진행 중인 업로드가 보이게). role이 host가 아니면 "진행자 링크로 열어 주세요".
 * - take 고르기(여러 개면 탭, 기본은 마지막). 요약 줄: 길이 · 최대 어긋남 · 용량 (deriveTakeSummary).
 * - 사람×트랙 표: 행=참가자(표시 이름), 열=마이크·카메라·화면 공유. 칸에는 조각 수·용량과 상태
 *   (완료: meta.chunkCount와 올라온 조각 수가 같음 / 올리는 중 / 끊김: take가 멈췄는데 chunkCount가 null).
 * - 받기 명령을 코드 블록 + [복사]로: `pnpm cli pull {episodeId}` (take가 여러 개면 `--take {takeId}`).
 *   시안의 "결과 폴더 받기" 버튼 자리다 — 웹 다운로드는 없다.
 */
export function ResultScreen(props: ResultScreenProps): React.ReactNode {
  const { episodeId, token } = props;
  const [status, setStatus] = useState<EpisodeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickedTakeId, setPickedTakeId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 마운트 후에만 불러오고, 5초마다 다시 불러온다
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
      copiedTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('복사하지 못했습니다. 명령을 직접 선택해 복사해 주세요.');
    }
  };

  const top = (
    <div className="top">
      <span className="title">{status?.episode.name ?? '회차 결과'}</span>
      <span className="muted small">결과 · 진행자</span>
    </div>
  );

  const message = (title: string, body?: string) => (
    <>
      <style>{STYLE}</style>
      {top}
      <div className="wrap" style={{ paddingTop: 72, textAlign: 'center' }}>
        <h1>{title}</h1>
        {body && <p className="muted" style={{ marginTop: 12 }}>{body}</p>}
      </div>
    </>
  );

  if (!status) return error ? message('결과를 열 수 없습니다', error) : message('불러오는 중');
  if (status.role !== 'host') return message('진행자 링크로 열어 주세요', '회차 결과는 진행자만 볼 수 있습니다.');

  const takes = status.episode.takes;
  if (takes.length === 0) return message('아직 녹화가 없습니다', '녹화실에서 녹화를 시작하면 여기에 트랙이 쌓입니다.');

  const take = takes.find((t) => t.id === pickedTakeId) ?? takes[takes.length - 1];
  const summary = deriveTakeSummary(take, status.tracks);
  const rows = buildRows(status, take);
  const command = `pnpm cli pull ${episodeId}${takes.length > 1 ? ` --take ${take.id}` : ''}`;

  return (
    <>
      <style>{STYLE}</style>
      {top}
      <div className="wrap" style={{ maxWidth: 1000 }}>
        {error && (
          <p className="note" style={{ marginBottom: 16 }}>
            새로 불러오지 못했습니다: {error}
          </p>
        )}

        {takes.length > 1 && (
          <div className="res-tabs" style={{ marginTop: 0, marginBottom: 24 }}>
            {takes.map((t, i) => (
              <button
                key={t.id}
                type="button"
                className={`btn ${t.id === take.id ? 'on' : ''}`}
                onClick={() => setPickedTakeId(t.id)}
              >
                {i + 1}번째 녹화 <span className="small" style={{ opacity: 0.7 }}>{t.id}</span>
              </button>
            ))}
          </div>
        )}

        <div className="row" style={{ gap: 32 }}>
          <Stat label="녹화 길이" value={summary.durationMs === null ? '녹화 중' : formatDuration(summary.durationMs)} />
          <Stat
            label="시각 맞춤"
            value={summary.maxSkewMs === null ? '—' : `최대 어긋남 ${Math.round(summary.maxSkewMs)}ms`}
            cls={summary.maxSkewMs === null ? 'muted' : summary.maxSkewMs <= SKEW_OK_MS ? 'ok' : 'warn'}
          />
          <Stat label="전체 용량" value={fmtBytes(summary.totalBytes)} />
        </div>

        <h2>트랙</h2>
        <div className="card">
          {rows.length === 0 ? (
            <p className="muted small">아직 올라온 트랙이 없습니다.</p>
          ) : (
            <table data-testid="result-table">
              <thead>
                <tr>
                  <th>사람</th>
                  <th>어긋남</th>
                  {KINDS.map((kind) => (
                    <th key={kind}>{KIND_LABEL[kind]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.participantId}>
                    <td>{row.name}</td>
                    <td className="num">{row.skewMs === null ? <span className="muted">—</span> : fmtSkew(row.skewMs)}</td>
                    {KINDS.map((kind) => {
                      const cell = row.cells[kind];
                      if (!cell) {
                        return (
                          <td key={kind} className="muted">
                            —
                          </td>
                        );
                      }
                      const label = STATE_LABEL[cell.state];
                      return (
                        <td key={kind} className="num">
                          <span className={label.cls}>{label.text}</span>
                          <div className="muted small">
                            {cell.pieces > 1 && `${cell.pieces}개 · `}
                            {cell.chunks}조각 · {fmtBytes(cell.bytes)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <h2>결과 폴더 받기</h2>
        <div className="card">
          <div className="row">
            <code className="res-cmd" data-testid="pull-command">
              {command}
            </code>
            <button type="button" className="btn" onClick={() => copy(command)}>
              {copied ? '복사됨' : '복사'}
            </button>
          </div>
          <p className="muted small" style={{ marginTop: 12 }}>
            이 레포 폴더에서 실행하면 ./out-episodes 아래에 결과 폴더가 생깁니다. 폴더에는 시각을 맞춘 트랙과 트랙별 시작 시각 표(manifest.json)가
            들어 있습니다.
          </p>
        </div>
        <p className="muted small" style={{ marginTop: 12 }}>
          5초마다 새로 불러옵니다. 한 사람이 다시 들어와 같은 종류 트랙이 여러 개면 한 칸에 합쳐 보여 줍니다.
        </p>
      </div>
    </>
  );
}
