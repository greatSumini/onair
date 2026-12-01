'use client';
// "5초 녹음해 듣기" — 마이크를 5초 녹음해 바로 들려준다(입장 전 점검).
import { useEffect, useRef, useState } from 'react';

export interface MicTestProps {
  track: MediaStreamTrack | null;
}

const SECONDS = 5;
const MIME = 'audio/webm;codecs=opus';

type Phase =
  | { kind: 'idle' }
  | { kind: 'recording'; left: number }
  | { kind: 'playing' }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

/**
 * 버튼 하나: [5초 녹음해 듣기] → 녹음 중 남은 초 표시 → 끝나면 자동 재생, 다시 누르면 새로 녹음.
 * MediaRecorder(audio/webm;codecs=opus)로 track의 clone을 녹음하고, 끝나면 clone만 stop 한다(원본 트랙은 건드리지 않는다).
 */
export function MicTest(props: MicTestProps): React.ReactNode {
  const { track } = props;
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  /** 언마운트·새 녹음 때 앞선 녹음·재생을 정리하는 함수 */
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const start = () => {
    if (!track || track.readyState !== 'live') return;
    cleanupRef.current?.();

    let alive = true;
    const clone = track.clone();
    let recorder: MediaRecorder;
    try {
      const options = MediaRecorder.isTypeSupported(MIME) ? { mimeType: MIME } : undefined;
      recorder = new MediaRecorder(new MediaStream([clone]), options);
    } catch (err) {
      clone.stop();
      setPhase({ kind: 'error', message: `녹음을 시작하지 못했습니다${err instanceof Error && err.message ? `: ${err.message}` : '.'}` });
      return;
    }

    const chunks: Blob[] = [];
    let audio: HTMLAudioElement | null = null;
    let url: string | null = null;
    let left = SECONDS;
    const releaseAudio = () => {
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio = null;
      }
      if (url) {
        URL.revokeObjectURL(url);
        url = null;
      }
    };
    const timer = setInterval(() => {
      left -= 1;
      if (left > 0) setPhase({ kind: 'recording', left });
      else if (recorder.state !== 'inactive') recorder.stop();
    }, 1000);

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      clearInterval(timer);
      clone.stop();
      if (!alive) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size === 0) {
        setPhase({ kind: 'error', message: '녹음된 소리가 없습니다. 마이크를 확인해 주세요.' });
        return;
      }
      url = URL.createObjectURL(blob);
      audio = new Audio(url);
      audio.onended = () => {
        releaseAudio();
        if (alive) setPhase({ kind: 'done' });
      };
      audio.onerror = () => {
        releaseAudio();
        if (alive) setPhase({ kind: 'error', message: '녹음한 소리를 재생하지 못했습니다.' });
      };
      setPhase({ kind: 'playing' });
      audio.play().catch((err: unknown) => {
        releaseAudio();
        if (alive) setPhase({ kind: 'error', message: `재생하지 못했습니다${err instanceof Error && err.message ? `: ${err.message}` : '.'}` });
      });
    };

    cleanupRef.current = () => {
      alive = false;
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
      clone.stop();
      releaseAudio();
    };

    recorder.start();
    setPhase({ kind: 'recording', left });
  };

  const usable = track !== null && track.readyState === 'live';
  const busy = phase.kind === 'recording' || phase.kind === 'playing';

  let dot = 'dot';
  let sub: React.ReactNode = null;
  let label = '녹음';
  if (!usable) {
    sub = <span className="muted small">마이크가 열리면 시험할 수 있습니다</span>;
  } else if (phase.kind === 'recording') {
    dot = 'dot rec';
    sub = <span className="small">녹음 중입니다. 평소처럼 말해 보세요</span>;
    label = `${phase.left}초 남음`;
  } else if (phase.kind === 'playing') {
    dot = 'dot ok';
    sub = <span className="muted small">녹음한 소리를 들려주는 중</span>;
    label = '듣는 중';
  } else if (phase.kind === 'done') {
    dot = 'dot ok';
    label = '다시 녹음';
  } else if (phase.kind === 'error') {
    dot = 'dot bad';
    sub = <span className="bad small">{phase.message}</span>;
    label = '다시 녹음';
  }

  return (
    <div className="check">
      <span className={dot} style={dot === 'dot' ? { background: '#3a3c44' } : undefined} />
      <span className="what">
        5초 녹음해서 들어 보기
        {sub && (
          <>
            <br />
            {sub}
          </>
        )}
      </span>
      <button type="button" className="btn" data-testid="mic-test" disabled={!usable || busy} onClick={start}>
        {label}
      </button>
    </div>
  );
}
