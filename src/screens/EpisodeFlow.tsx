'use client';
// 회차 링크로 들어온 사람의 흐름: 입장 전 점검 → 녹화실 → 녹화 끝. 장치·녹화 상태를 잃지 않게 한 페이지 안에서 화면만 바꾼다.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '@/client/api';
import { startSession, type Session } from '@/client/session';
import { deriveUploadStatus } from '@/client/upload-status';
import type { EpisodeStatus } from '@/shared/types';
import { CheckScreen, type CheckResult } from './CheckScreen';
import { DoneScreen } from './DoneScreen';
import { RoomScreen } from './RoomScreen';

export interface EpisodeFlowProps {
  episodeId: string;
  token: string;
}

type Stage = 'loading' | 'check' | 'joining' | 'room' | 'done';

function Message({ title, body }: { title: string; body?: string }) {
  return (
    <div className="wrap" style={{ paddingTop: 120, textAlign: 'center' }}>
      <h1>{title}</h1>
      {body && <p className="muted" style={{ marginTop: 12 }}>{body}</p>}
    </div>
  );
}

function Live({ session, stage, setStage, resultPath }: { session: Session; stage: Stage; setStage: (s: Stage) => void; resultPath: string | null }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const shownTakeId = useRef<string | null>(null);

  // take가 끝나면 한 번 "녹화 끝" 화면으로 넘긴다
  useEffect(() => {
    const finished = state.finishedTake;
    if (finished && !state.activeTake && shownTakeId.current !== finished.id) {
      shownTakeId.current = finished.id;
      setStage('done');
    }
  }, [state.finishedTake, state.activeTake, setStage]);

  if (stage === 'done') {
    const tracks = state.upload.tracks;
    return (
      <DoneScreen
        episodeName={state.episode.name}
        tracks={tracks}
        allDone={tracks.every((track) => track.done) && state.upload.pendingCount === 0}
        uploadState={deriveUploadStatus(state.upload).state}
        resultPath={resultPath}
        onBack={() => setStage('room')}
      />
    );
  }
  return (
    <RoomScreen
      session={session}
      onLeave={() => {
        void session.leave();
        setStage('done');
      }}
    />
  );
}

export function EpisodeFlow({ episodeId, token }: EpisodeFlowProps): React.ReactNode {
  const [stage, setStage] = useState<Stage>('loading');
  const [status, setStatus] = useState<EpisodeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .episodeStatus(episodeId, token)
      .then((value) => {
        if (cancelled) return;
        setStatus(value);
        setStage('check');
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [episodeId, token]);

  const enter = async (check: CheckResult) => {
    setStage('joining');
    setError(null);
    try {
      setSession(await startSession({ episodeId, token, check }));
      setStage('room');
    } catch (e) {
      check.mic.stop();
      check.cam.stop();
      setError(`입장하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
      setStage('check');
    }
  };

  if (stage === 'loading') return error ? <Message title="들어갈 수 없습니다" body={error} /> : <Message title="불러오는 중" />;
  if (!status) return null;
  if (stage === 'check') {
    return (
      <>
        {error && (
          <div className="warn" style={{ padding: '12px 24px' }} data-testid="enter-error">
            {error}
          </div>
        )}
        <CheckScreen episodeName={status.episode.name} role={status.role} onReady={enter} />
      </>
    );
  }
  if (stage === 'joining' || !session) return <Message title="입장하는 중" />;
  return (
    <Live
      session={session}
      stage={stage}
      setStage={setStage}
      resultPath={status.role === 'host' ? `/${episodeId}/result?t=${encodeURIComponent(token)}` : null}
    />
  );
}
