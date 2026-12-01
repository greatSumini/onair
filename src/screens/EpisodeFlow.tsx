'use client';
// 회차 링크로 들어온 사람의 흐름: 입장 전 점검 → 녹화실 → 녹화 끝. 장치·녹화 상태를 잃지 않게 한 페이지 안에서 화면만 바꾼다.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle } from 'lucide-react';
import { api } from '@/client/api';
import type { CheckResult } from '@/client/devices';
import { startSession, type Session } from '@/client/session';
import { deriveUploadStatus } from '@/client/upload-status';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import type { EpisodeStatus } from '@/shared/types';
import { CheckScreen } from './CheckScreen';
import { DoneScreen } from './DoneScreen';
import { RoomScreen } from './RoomScreen';

export interface EpisodeFlowProps {
  episodeId: string;
  token: string;
}

type Stage = 'loading' | 'check' | 'joining' | 'room' | 'done';

function Live({
  session,
  stage,
  setStage,
  resultPath,
}: {
  session: Session;
  stage: Stage;
  setStage: (s: Stage) => void;
  resultPath: string | null;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const [hasLeft, setHasLeft] = useState(false);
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
        allDone={
          tracks.every((track) => track.done) &&
          state.upload.pendingCount === 0 &&
          state.failedUploads === 0 &&
          !state.authExpired
        }
        uploadState={deriveUploadStatus(state.upload).state}
        resultPath={resultPath}
        hasLeft={hasLeft}
        storageDegraded={state.storageDegraded}
        failedUploads={state.failedUploads}
        authExpired={state.authExpired}
        onBack={() => setStage('room')}
      />
    );
  }
  return (
    <RoomScreen
      session={session}
      onLeave={() => {
        setHasLeft(true);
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
  const mountedRef = useRef(true);
  const sessionRef = useRef<Session | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void sessionRef.current?.leave();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .episodeStatus(episodeId, token || undefined)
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
      const created = await startSession({ episodeId, token, check });
      if (!mountedRef.current) {
        void created.leave();
        return;
      }
      sessionRef.current = created;
      setSession(created);
      setStage('room');
    } catch (e) {
      check.mic.stop();
      check.cam.stop();
      if (!mountedRef.current) return;
      setError(`입장하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
      setStage('check');
    }
  };

  if (stage === 'loading') {
    return (
      <>
        <TopBar title="녹화실" />
        {error ? (
          <StateMessage kind="error" title="들어갈 수 없습니다" body={error} />
        ) : (
          <StateMessage kind="loading" title="회차 정보를 불러오는 중" body="잠시만 기다려 주세요." />
        )}
      </>
    );
  }
  if (!status) return null;
  if (stage === 'check') {
    return (
      <>
        {error && (
          <div
            data-testid="enter-error"
            className="flex items-center justify-center gap-2 border-b border-red-500/30 bg-red-500/12 px-5 py-2.5 text-xs font-medium text-red-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}
        <CheckScreen episodeName={status.episode.name} role={status.role} onReady={enter} />
      </>
    );
  }
  if (stage === 'joining' || !session) {
    return (
      <>
        <TopBar title={status.episode.name} subtitle="연결 중" role={status.role} />
        <StateMessage kind="loading" title="녹화실에 입장하는 중" body="통화 연결과 시각 동기화를 준비하고 있습니다." />
      </>
    );
  }
  return (
    <Live
      session={session}
      stage={stage}
      setStage={setStage}
      resultPath={
        status.role === 'host'
          ? token
            ? `/${episodeId}/result?t=${encodeURIComponent(token)}`
            : `/${episodeId}/result`
          : null
      }
    />
  );
}
