'use client';
// 화면 3 — 녹화실(모두). 시안: mockups/3-room.html
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Peer } from '@/client/call';
import type { Session } from '@/client/session';
import { uploadStatusLabel } from '@/client/upload-status';
import { formatDuration } from '@/shared/summary';

export interface RoomScreenProps {
  session: Session;
  onLeave: () => void;
}

function Video({ track, mirror }: { track: MediaStreamTrack; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = new MediaStream([track]);
    void element.play().catch(() => undefined);
    return () => {
      element.srcObject = null;
    };
  }, [track]);
  return (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      style={{ width: '100%', height: '100%', objectFit: 'contain', transform: mirror ? 'scaleX(-1)' : undefined }}
    />
  );
}

function Tile({ peer }: { peer: Peer }) {
  return (
    <div className={`video${peer.speaking ? ' speaking' : ''}`} data-testid="peer-tile">
      {peer.camTrack ? <Video track={peer.camTrack} mirror={peer.isLocal} /> : <div className="face">{peer.displayName.slice(0, 1)}</div>}
      <span className="name">
        {peer.displayName}
        {peer.isLocal ? ' (나)' : ''}
        {peer.micMuted ? ' · 음소거' : ''}
      </span>
    </div>
  );
}

const DOT: Record<string, string> = { ok: 'ok', lagging: 'warn', offline: 'rec' };

export function RoomScreen({ session, onLeave }: RoomScreenProps): React.ReactNode {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const take = state.activeTake;

  useEffect(() => {
    if (!take) {
      setElapsedMs(null);
      return;
    }
    const tick = () => setElapsedMs(session.clock.now() - take.startAtMs);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [take, session]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const sharer = state.peers.find((peer) => peer.screenTrack);
  const isHost = state.role === 'host';
  const started = elapsedMs !== null && elapsedMs >= 0;

  return (
    <>
      <style>{`.stage{display:flex;gap:16px;padding:16px;height:calc(100vh - 56px - 132px)} .side{width:300px;display:flex;flex-direction:column;gap:12px} .side .video{flex:1;min-height:0} .grid{flex:1;display:grid;gap:16px;grid-auto-rows:1fr} .bottom{height:132px;border-top:1px solid #26272b;padding:12px 24px;display:flex;gap:32px;align-items:center} button.btn{font:inherit;cursor:pointer} button.btn:disabled{opacity:.5;cursor:default} .video{overflow:hidden}`}</style>
      <div className="top">
        <span className="title">{state.episode.name}</span>
        <div className="right">
          {state.connection !== 'connected' && (
            <span className="warn small">{state.connection === 'reconnecting' ? '다시 연결하는 중' : '연결 끊김'}</span>
          )}
          {take ? (
            <span className="rec" data-testid="rec-indicator">
              <span className="dot rec" /> {started ? `녹화 중 ${formatDuration(elapsedMs)}` : '곧 녹화를 시작합니다'}
            </span>
          ) : (
            <span className="muted small" data-testid="rec-idle">
              {isHost ? '녹화 대기' : '진행자가 녹화를 시작하면 표시됩니다'}
            </span>
          )}
          {isHost &&
            (take ? (
              <button className="btn danger" data-testid="stop-take" disabled={busy} onClick={() => run(session.stopTake)}>
                녹화 정지
              </button>
            ) : (
              <button className="btn primary" data-testid="start-take" disabled={busy} onClick={() => run(session.startTake)}>
                녹화 시작
              </button>
            ))}
        </div>
      </div>
      <div className="stage">
        {sharer?.screenTrack ? (
          <>
            <div className="video grow">
              <Video track={sharer.screenTrack} />
              <span className="name">화면 공유 · {sharer.displayName}</span>
            </div>
            <div className="side">
              {state.peers.map((peer) => (
                <Tile key={peer.id} peer={peer} />
              ))}
            </div>
          </>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, state.peers.length))}, 1fr)` }}>
            {state.peers.map((peer) => (
              <Tile key={peer.id} peer={peer} />
            ))}
          </div>
        )}
      </div>
      <div className="bottom">
        <div style={{ minWidth: 420 }}>
          <div className="muted small" style={{ marginBottom: 8 }}>
            업로드 상태
          </div>
          <div className="row small" style={{ gap: 20, flexWrap: 'wrap' }}>
            {state.peers.map((peer) => {
              const view = state.peerUpload[peer.id];
              return (
                <span key={peer.id} data-testid="upload-status">
                  <span className={`dot ${view ? DOT[view.state] : ''}`} /> {peer.displayName}{' '}
                  <span className={view && view.state !== 'ok' ? 'warn' : undefined}>{view ? uploadStatusLabel(view) : '대기'}</span>
                </span>
              );
            })}
          </div>
          {state.notice && (
            <div className="warn small" style={{ marginTop: 8 }} data-testid="notice">
              {state.notice}
            </div>
          )}
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <button className="btn" data-testid="toggle-mic" onClick={session.toggleMic}>
            🎤 {state.micMuted ? '음소거 해제' : '마이크'}
          </button>
          <button className="btn" data-testid="toggle-cam" onClick={session.toggleCam}>
            📷 {state.camOff ? '카메라 켜기' : '카메라'}
          </button>
          <button className="btn" data-testid="toggle-share" onClick={() => void session.toggleShare()}>
            🖥 {state.sharing ? '공유 중지' : '화면 공유 (창·탭)'}
          </button>
          <button className="btn" data-testid="leave" onClick={onLeave}>
            나가기
          </button>
        </div>
      </div>
    </>
  );
}
