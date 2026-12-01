'use client';
// 화면 공유 시험 — 입장 전에 창 하나를 골라 보게 해서 맥의 화면 기록 권한을 미리 받는다.
import { useEffect, useRef, useState } from 'react';
import { pickScreen, type PickedScreen } from '@/client/screen-share';

const PREVIEW_MS = 3000;

type Phase =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'preview' }
  | { kind: 'ok' }
  | { kind: 'warn'; message: string };

/**
 * 버튼 [화면 공유 시험] → pickScreen() → 성공하면 작은 미리보기를 3초 보여 주고 stop, "화면 공유 가능" 표시.
 * null이면 "창이나 탭을 골라 주세요", throw면 그 메시지를 그대로 보여 준다. 선택 사항이라 실패해도 입장을 막지 않는다.
 */
export function ScreenShareTest(): React.ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const pickedRef = useRef<PickedScreen | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const release = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pickedRef.current?.stop();
    pickedRef.current = null;
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      release();
    };
  }, []);

  // 미리보기 영상 연결
  useEffect(() => {
    const video = videoRef.current;
    const picked = pickedRef.current;
    if (phase.kind !== 'preview' || !video || !picked) return;
    video.srcObject = new MediaStream([picked.video]);
    return () => {
      video.srcObject = null;
    };
  }, [phase.kind]);

  const start = async () => {
    release();
    setPhase({ kind: 'picking' });
    let picked: PickedScreen | null;
    try {
      picked = await pickScreen();
    } catch (err) {
      if (aliveRef.current) setPhase({ kind: 'warn', message: err instanceof Error ? err.message : String(err) });
      return;
    }
    if (!aliveRef.current) {
      picked?.stop();
      return;
    }
    if (!picked) {
      setPhase({ kind: 'warn', message: '창이나 탭을 골라 주세요' });
      return;
    }
    pickedRef.current = picked;
    const finish = () => {
      if (pickedRef.current !== picked) return;
      release();
      if (aliveRef.current) setPhase({ kind: 'ok' });
    };
    picked.onEnded(finish);
    timerRef.current = setTimeout(finish, PREVIEW_MS);
    setPhase({ kind: 'preview' });
  };

  let dot = 'dot';
  let right: React.ReactNode = null;
  let sub: React.ReactNode = <span className="muted small">선택 사항입니다. 미리 해 두면 녹화 중에 권한을 묻지 않습니다</span>;
  if (phase.kind === 'picking') {
    sub = <span className="muted small">공유할 창이나 탭을 골라 주세요</span>;
  } else if (phase.kind === 'preview') {
    dot = 'dot ok';
    sub = (
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        style={{ display: 'block', marginTop: 6, width: 160, height: 90, objectFit: 'contain', background: '#000', borderRadius: 6 }}
      />
    );
  } else if (phase.kind === 'ok') {
    dot = 'dot ok';
    sub = null;
    right = <span className="ok small">OK</span>;
  } else if (phase.kind === 'warn') {
    dot = 'dot warn';
    sub = <span className="muted small">{phase.message}</span>;
  }

  return (
    <div className="check">
      <span className={dot} style={dot === 'dot' ? { background: '#3a3c44' } : undefined} />
      <span className="what">
        {phase.kind === 'ok' ? '화면 공유 가능' : '화면 공유 시험'}
        {sub && (
          <>
            <br />
            {sub}
          </>
        )}
      </span>
      {right ?? (
        <button
          type="button"
          className="btn"
          data-testid="screen-share-test"
          disabled={phase.kind === 'picking' || phase.kind === 'preview'}
          onClick={() => void start()}
        >
          시험
        </button>
      )}
    </div>
  );
}
