'use client';
// 화면 2 — 입장 전 점검(모두). 시안: mockups/2-check.html
import { useCallback, useEffect, useRef, useState } from 'react';
import { isDesktopChrome, listDevices, onDeviceChange, openCam, openMic, type DeviceOption } from '@/client/devices';
import { DiskSpace } from '@/components/check/DiskSpace';
import { LevelMeter } from '@/components/check/LevelMeter';
import { MicTest } from '@/components/check/MicTest';
import { ScreenShareTest } from '@/components/check/ScreenShareTest';
import type { Role } from '@/shared/types';

export interface CheckResult {
  displayName: string;
  /** 열려 있는 트랙. 녹화실이 그대로 이어 쓴다(다시 열지 않는다) */
  mic: MediaStreamTrack;
  cam: MediaStreamTrack;
}

export interface CheckScreenProps {
  episodeName: string;
  role: Role;
  onReady: (result: CheckResult) => void;
}

const NAME_KEY = 'podcast-room:name';
const MIC_KEY = 'podcast-room:mic';
const CAM_KEY = 'podcast-room:cam';
const NAME_MAX = 40;

const STYLE = `
button.btn { cursor: pointer; font-family: inherit; }
button.btn:disabled { opacity: .45; cursor: default; }
.check-preview { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
`;

function pick(list: DeviceOption[], want: string | null): string | null {
  if (want && list.some((d) => d.deviceId === want)) return want;
  return list[0]?.deviceId ?? null;
}

function describe(err: unknown, what: string): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError')
      return `${what} 권한이 막혀 있습니다. 주소창 왼쪽 아이콘에서 허용한 뒤 다시 시도해 주세요.`;
    if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') return `${what}를 찾지 못했습니다. 연결을 확인해 주세요.`;
    if (err.name === 'NotReadableError' || err.name === 'AbortError')
      return `${what}를 열지 못했습니다. 다른 앱(Zoom 등)이 쓰고 있으면 닫고 다시 시도해 주세요.`;
  }
  if (err instanceof Error && err.message) return err.message;
  return `${what}를 열지 못했습니다.`;
}

/**
 * - Chrome이 아니면 "Chrome에서 열어 주세요" 안내만 보여 주고 입장 버튼을 막는다.
 * - 표시 이름(닉네임): localStorage('podcast-room:name')에서 불러오고 저장한다. 1~40자.
 * - 마이크·카메라 선택(select) + 카메라 미리보기 + LevelMeter. 장치를 바꾸면 이전 트랙을 stop 하고 새로 연다.
 *   고른 장치 id는 localStorage에 두고 다음에 먼저 고른다. 장치가 꽂히거나 빠지면 목록을 다시 읽는다.
 * - MicTest, ScreenShareTest, DiskSpace.
 * - [입장] — 이름과 두 트랙이 있어야 눌린다. 누르면 onReady. 이 화면이 사라질 때 트랙을 stop 하지 않는다(onReady로 넘긴 뒤에는 녹화실 소유).
 *   onReady 없이 언마운트되면 stop 한다.
 * - 권한 거부 등 오류는 화면에 한국어로 보여 주고 [다시 시도].
 */
export function CheckScreen(props: CheckScreenProps): React.ReactNode {
  const { episodeName, role, onReady } = props;
  const [chrome, setChrome] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [mics, setMics] = useState<DeviceOption[]>([]);
  const [cams, setCams] = useState<DeviceOption[]>([]);
  const [micId, setMicId] = useState<string | null>(null);
  const [camId, setCamId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mic, setMic] = useState<MediaStreamTrack | null>(null);
  const [cam, setCam] = useState<MediaStreamTrack | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** onReady로 넘긴 뒤에는 트랙이 녹화실 소유라 정리 때 stop 하지 않는다 */
  const handedOff = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // 마운트 후에만 브라우저·localStorage를 본다
  useEffect(() => {
    setChrome(isDesktopChrome());
    setName(localStorage.getItem(NAME_KEY) ?? '');
  }, []);

  const loadDevices = useCallback(async () => {
    try {
      const list = await listDevices();
      setMics(list.mics);
      setCams(list.cams);
      setMicId((prev) => pick(list.mics, prev ?? localStorage.getItem(MIC_KEY)));
      setCamId((prev) => pick(list.cams, prev ?? localStorage.getItem(CAM_KEY)));
      setListError(null);
    } catch (err) {
      setListError(describe(err, '마이크·카메라'));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (chrome !== true) return;
    void loadDevices();
  }, [chrome, attempt, loadDevices]);

  useEffect(() => {
    if (chrome !== true) return;
    return onDeviceChange(() => void loadDevices());
  }, [chrome, loadDevices]);

  // 마이크: 고른 장치가 바뀔 때마다 이전 트랙을 stop 하고 새로 연다
  useEffect(() => {
    if (!micId) return;
    let cancelled = false;
    let opened: MediaStreamTrack | null = null;
    setMicError(null);
    openMic(micId).then(
      (track) => {
        if (cancelled) {
          track.stop();
          return;
        }
        opened = track;
        setMic(track);
      },
      (err: unknown) => {
        if (!cancelled) setMicError(describe(err, '마이크'));
      },
    );
    return () => {
      cancelled = true;
      if (opened && !handedOff.current) opened.stop();
      setMic(null);
    };
  }, [micId, attempt]);

  // 카메라: 마이크와 같은 규칙
  useEffect(() => {
    if (!camId) return;
    let cancelled = false;
    let opened: MediaStreamTrack | null = null;
    setCamError(null);
    openCam(camId).then(
      (track) => {
        if (cancelled) {
          track.stop();
          return;
        }
        opened = track;
        setCam(track);
      },
      (err: unknown) => {
        if (!cancelled) setCamError(describe(err, '카메라'));
      },
    );
    return () => {
      cancelled = true;
      if (opened && !handedOff.current) opened.stop();
      setCam(null);
    };
  }, [camId, attempt]);

  // 카메라 미리보기
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = cam ? new MediaStream([cam]) : null;
    return () => {
      video.srcObject = null;
    };
  }, [cam]);

  const changeName = (value: string) => {
    setName(value);
    localStorage.setItem(NAME_KEY, value);
  };

  const changeMic = (id: string) => {
    localStorage.setItem(MIC_KEY, id);
    setMicId(id);
  };

  const changeCam = (id: string) => {
    localStorage.setItem(CAM_KEY, id);
    setCamId(id);
  };

  const trimmed = name.trim();
  const nameOk = trimmed.length >= 1 && trimmed.length <= NAME_MAX;
  const canEnter = chrome === true && nameOk && mic !== null && cam !== null;

  const enter = () => {
    if (!canEnter || !mic || !cam) return;
    handedOff.current = true;
    onReady({ displayName: trimmed, mic, cam });
  };

  const errors = [
    listError,
    loaded && !listError && mics.length === 0 ? '마이크를 찾지 못했습니다. 연결을 확인해 주세요.' : null,
    loaded && !listError && cams.length === 0 ? '카메라를 찾지 못했습니다. 연결을 확인해 주세요.' : null,
    micError,
    camError,
  ].filter((x): x is string => x !== null);

  const top = (
    <div className="top">
      <span className="title">{episodeName}</span>
      <span className="muted small">입장 전 점검{role === 'host' ? ' · 진행자' : ''}</span>
    </div>
  );

  if (chrome === null) {
    return (
      <>
        <style>{STYLE}</style>
        {top}
      </>
    );
  }

  if (!chrome) {
    return (
      <>
        <style>{STYLE}</style>
        {top}
        <div className="wrap" style={{ maxWidth: 520 }}>
          <div className="card">
            <div className="check">
              <span className="dot bad" />
              <span className="what">
                Chrome에서 열어 주세요
                <br />
                <span className="muted small">이 녹화실은 컴퓨터용 Chrome에서만 녹화가 안정적으로 됩니다. 이 주소를 Chrome에 붙여 넣어 주세요.</span>
              </span>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button type="button" className="btn primary lg" style={{ width: '100%' }} data-testid="enter-room" disabled>
              입장
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{STYLE}</style>
      {top}
      <div className="wrap" style={{ maxWidth: 1100 }}>
        <div className="row" style={{ alignItems: 'flex-start', gap: 24 }}>
          <div className="grow">
            <div className="video" style={{ height: 420 }}>
              <div className="face">{trimmed.slice(0, 1) || '?'}</div>
              <video ref={videoRef} className="check-preview" autoPlay muted playsInline style={{ display: cam ? 'block' : 'none' }} />
              <span className="name">내 카메라</span>
            </div>
            <p className="muted small" style={{ marginTop: 10 }}>
              이어폰을 끼면 소리가 더 깨끗하게 녹음됩니다.
            </p>
          </div>
          <div style={{ width: 420, flexShrink: 0 }}>
            <div className="card">
              <label htmlFor="display-name">
                표시 이름 <span className="muted">(영상에 본명을 안 쓰려면 닉네임)</span>
              </label>
              <input
                id="display-name"
                data-testid="display-name"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="nickname"
                onChange={(e) => changeName(e.target.value)}
              />
              {!nameOk && <p className="muted small" style={{ marginTop: 6 }}>이름을 1~{NAME_MAX}자로 적어 주세요.</p>}
              <div style={{ height: 14 }} />
              <label htmlFor="mic-select">마이크</label>
              <select id="mic-select" value={micId ?? ''} onChange={(e) => changeMic(e.target.value)} disabled={mics.length === 0}>
                {mics.length === 0 && <option value="">{loaded ? '마이크 없음' : '불러오는 중…'}</option>}
                {mics.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
              <div style={{ marginTop: 8 }}>
                <LevelMeter track={mic} />
              </div>
              <div style={{ height: 14 }} />
              <label htmlFor="cam-select">카메라</label>
              <select id="cam-select" value={camId ?? ''} onChange={(e) => changeCam(e.target.value)} disabled={cams.length === 0}>
                {cams.length === 0 && <option value="">{loaded ? '카메라 없음' : '불러오는 중…'}</option>}
                {cams.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            {errors.length > 0 && (
              <div className="note" style={{ marginTop: 16 }}>
                {errors.map((msg) => (
                  <p key={msg} style={{ marginBottom: 6 }}>
                    {msg}
                  </p>
                ))}
                <button type="button" className="btn" style={{ marginTop: 4 }} onClick={() => setAttempt((n) => n + 1)}>
                  다시 시도
                </button>
              </div>
            )}

            <div className="card" style={{ marginTop: 16 }}>
              <div className="check">
                <span className="dot ok" />
                <span className="what">Chrome</span>
                <span className="ok small">OK</span>
              </div>
              <MicTest track={mic} />
              <ScreenShareTest />
              <DiskSpace />
            </div>

            <div style={{ marginTop: 16 }}>
              <button
                type="button"
                className="btn primary lg"
                style={{ width: '100%' }}
                data-testid="enter-room"
                disabled={!canEnter}
                onClick={enter}
              >
                입장
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
