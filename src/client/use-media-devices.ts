'use client';
// Green Room(입장 전 점검)용 마이크·카메라 장치 목록 조회, 선택 영속화, 실시간 트랙 열기/교체/소유권 이관 훅.
import { useCallback, useEffect, useRef, useState } from 'react';
import { detectBrowserSupport, type BrowserSupport } from './browser-support';
import { listDevices, onDeviceChange, openCam, openMic, type DeviceOption } from './devices';

const MIC_KEY = 'podcast-room:mic';
const CAM_KEY = 'podcast-room:cam';

function pick(list: DeviceOption[], want: string | null): string | null {
  if (want && list.some((d) => d.deviceId === want)) return want;
  return list[0]?.deviceId ?? null;
}

function describeDeviceError(err: unknown, what: string): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
      return `${what} 권한이 막혀 있습니다. 주소창 왼쪽 아이콘에서 허용한 뒤 다시 시도해 주세요.`;
    }
    if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') {
      return `${what}를 찾지 못했습니다. 연결을 확인해 주세요.`;
    }
    if (err.name === 'NotReadableError' || err.name === 'AbortError') {
      return `${what}를 열지 못했습니다. 다른 앱(Zoom 등)이 쓰고 있으면 닫고 다시 시도해 주세요.`;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return `${what}를 열지 못했습니다.`;
}

export interface UseMediaDevicesResult {
  /** 입장 전 환경 판별(null이면 아직 판별 전). supported가 아니면 장치를 열지 않는다 */
  support: BrowserSupport | null;
  mics: DeviceOption[];
  cams: DeviceOption[];
  micId: string | null;
  camId: string | null;
  loaded: boolean;
  mic: MediaStreamTrack | null;
  cam: MediaStreamTrack | null;
  errors: string[];
  ready: boolean;
  camHeight: number | undefined;
  camLoading: boolean;
  selectMic: (id: string) => void;
  selectCam: (id: string) => void;
  retry: () => void;
  /** 열려 있는 마이크·카메라 트랙의 소유권을 녹화실로 이관(언마운트 시 stop 방지)한다. */
  handoff: () => { mic: MediaStreamTrack; cam: MediaStreamTrack } | null;
}

export function useMediaDevices(): UseMediaDevicesResult {
  const [support, setSupport] = useState<BrowserSupport | null>(null);
  const supported = support?.kind === 'supported';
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

  useEffect(() => {
    setSupport(detectBrowserSupport());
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
      setListError(describeDeviceError(err, '마이크·카메라'));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!supported) return;
    void loadDevices();
  }, [supported, attempt, loadDevices]);

  useEffect(() => {
    if (!supported) return;
    return onDeviceChange(() => void loadDevices());
  }, [supported, loadDevices]);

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
        if (!cancelled) setMicError(describeDeviceError(err, '마이크'));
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
        if (!cancelled) setCamError(describeDeviceError(err, '카메라'));
      },
    );
    return () => {
      cancelled = true;
      if (opened && !handedOff.current) opened.stop();
      setCam(null);
    };
  }, [camId, attempt]);

  const selectMic = useCallback((id: string) => {
    localStorage.setItem(MIC_KEY, id);
    setMicId(id);
  }, []);

  const selectCam = useCallback((id: string) => {
    localStorage.setItem(CAM_KEY, id);
    setCamId(id);
  }, []);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const handoff = useCallback(() => {
    if (!mic || !cam) return null;
    handedOff.current = true;
    return { mic, cam };
  }, [mic, cam]);

  const errors = [
    listError,
    loaded && !listError && mics.length === 0 ? '마이크를 찾지 못했습니다. 연결을 확인해 주세요.' : null,
    loaded && !listError && cams.length === 0 ? '카메라를 찾지 못했습니다. 연결을 확인해 주세요.' : null,
    micError,
    camError,
  ].filter((x): x is string => x !== null);

  return {
    support,
    mics,
    cams,
    micId,
    camId,
    loaded,
    mic,
    cam,
    errors,
    ready: mic !== null && cam !== null,
    camHeight: cam?.getSettings().height,
    camLoading: !cam && !camError && (!loaded || camId !== null),
    selectMic,
    selectCam,
    retry,
    handoff,
  };
}
