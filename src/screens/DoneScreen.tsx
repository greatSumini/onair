'use client';
// 화면 4 — 녹화 끝(모두). 업로드가 끝날 때까지 창을 닫지 말라고 알린다. 시안: mockups/4-uploading.html
import { useEffect } from 'react';
import { formatBytes } from '@/shared/summary';
import type { TrackKind, TrackProgress, UploadState } from '@/shared/types';

export interface DoneScreenProps {
  episodeName: string;
  tracks: TrackProgress[];
  /** 모든 트랙이 done */
  allDone: boolean;
  uploadState: UploadState;
  /** 진행자에게만 보이는 [회차 결과 보기] 경로. 게스트는 null */
  resultPath: string | null;
  /** [녹화실로 돌아가기] — 통화는 계속 이어져 있다 */
  onBack: () => void;
}

const STYLE = `
button.btn, a.btn { cursor: pointer; font-family: inherit; text-decoration: none; }
.done-track { padding: 10px 0; border-bottom: 1px solid #26272b; }
.done-track:last-child { border-bottom: 0; padding-bottom: 0; }
.done-track .bar { height: 6px; margin-top: 8px; }
.done-actions { display: flex; gap: 8px; margin-top: 24px; flex-wrap: wrap; }
`;

const KIND_LABEL: Record<TrackKind, string> = { mic: '마이크', cam: '카메라', screen: '화면 공유' };

/** mic-01 → '마이크', mic-02 → '마이크 2', screen-01 → '화면 공유 1' */
function trackLabel(track: TrackProgress): string {
  const n = Number(track.trackId.split('-')[1]) || 1;
  const name = KIND_LABEL[track.kind];
  if (track.kind === 'screen') return `${name} ${n}`;
  return n === 1 ? name : `${name} ${n}`;
}

/** formatBytes는 0도 1KB로 적으므로 0은 따로 적는다 */
const bytes = (n: number) => (n > 0 ? formatBytes(n) : '0KB');

function percent(uploaded: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((uploaded / total) * 100));
}

/** 용량을 알면 용량으로, 아니면 조각 수로 진행률을 낸다 */
function trackPercent(track: TrackProgress): number {
  if (track.done) return 100;
  return track.totalBytes > 0
    ? percent(track.uploadedBytes, track.totalBytes)
    : percent(track.uploadedChunks, track.totalChunks);
}

/**
 * - allDone 전: 큰 글씨 "업로드 중 — 창을 닫지 마세요" + 트랙별 진행률 막대(마이크 / 카메라 / 화면 공유 N, 올린 용량 / 전체 용량).
 *   uploadState가 offline이면 "인터넷 연결이 끊겼습니다. 다시 연결되면 이어서 올립니다".
 * - allDone 후: "업로드 완료 — 창을 닫아도 됩니다".
 * - allDone 전에는 beforeunload로 닫기 확인을 띄운다.
 * - 트랙 이름 표기: kind와 trackId 번호로 '마이크', '카메라', '화면 공유 1'. 같은 종류가 여러 개면(재입장) '마이크 2'.
 */
export function DoneScreen(props: DoneScreenProps): React.ReactNode {
  const { episodeName, tracks, allDone, uploadState, resultPath, onBack } = props;

  // 업로드가 남아 있으면 창 닫기 전에 확인을 띄운다
  useEffect(() => {
    if (allDone) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [allDone]);

  // 여러 take의 트랙이 섞여 있으면 take id를 앞에 붙인다
  const multiTake = new Set(tracks.map((t) => t.takeId)).size > 1;
  const totalBytes = tracks.reduce((sum, t) => sum + t.totalBytes, 0);
  const uploadedBytes = tracks.reduce((sum, t) => sum + (t.done ? t.totalBytes : t.uploadedBytes), 0);
  const overall = allDone ? 100 : percent(uploadedBytes, totalBytes);

  const actions = (
    <div className="done-actions">
      <button type="button" className="btn" onClick={onBack}>
        녹화실로 돌아가기
      </button>
      {resultPath && (
        <a className="btn" href={resultPath}>
          회차 결과 보기
        </a>
      )}
    </div>
  );

  return (
    <>
      <style>{STYLE}</style>
      <div className="top">
        <span className="title">{episodeName}</span>
        <span className="muted small">녹화 끝</span>
      </div>
      <div className="wrap" style={{ maxWidth: 640, marginTop: 96 }}>
        {allDone ? (
          <>
            <h1 className="ok" data-testid="upload-done">
              {tracks.length === 0 ? '올릴 것이 없습니다 — 창을 닫아도 됩니다' : '업로드 완료 — 창을 닫아도 됩니다'}
            </h1>
            {tracks.length > 0 && <p className="muted">녹화 조각이 모두 올라갔습니다.</p>}
          </>
        ) : (
          <>
            <h1 className="warn" data-testid="uploading">
              업로드 중 — 창을 닫지 마세요
            </h1>
            <p className="muted">남은 녹화 조각을 올리는 중입니다. 다 올라가면 알려 드립니다.</p>
            {uploadState === 'offline' && (
              <p className="note" style={{ marginTop: 16 }}>
                인터넷 연결이 끊겼습니다. 다시 연결되면 이어서 올립니다.
              </p>
            )}
          </>
        )}

        {tracks.length > 0 && (
          <div className="card" style={{ marginTop: 24 }}>
            <div className="row" style={{ marginBottom: 8 }}>
              <span className="grow">전체</span>
              <span className="num">
                {overall}% · {bytes(allDone ? totalBytes : uploadedBytes)} / {bytes(totalBytes)}
              </span>
            </div>
            <div className="bar">
              <i style={{ width: `${overall}%` }} />
            </div>
            <div style={{ height: 16 }} />
            {tracks.map((track) => {
              const p = trackPercent(track);
              return (
                <div className="done-track" key={`${track.takeId}/${track.trackId}`}>
                  <div className="row">
                    <span className="grow">
                      {multiTake && <span className="muted small">{track.takeId} · </span>}
                      {trackLabel(track)}
                    </span>
                    {track.done ? (
                      <span className="ok small">완료</span>
                    ) : (
                      <span className="small num">
                        {p}% · {bytes(track.uploadedBytes)} / {bytes(track.totalBytes)}
                      </span>
                    )}
                  </div>
                  {!track.done && (
                    <div className="bar">
                      <i style={{ width: `${p}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {actions}
      </div>
    </>
  );
}
