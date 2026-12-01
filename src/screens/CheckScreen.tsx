'use client';
// 화면 2 — 입장 전 점검 / Green Room(모두).
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Loader2,
  Mic,
  RefreshCw,
  Video,
} from 'lucide-react';
import { isDesktopChrome, listDevices, onDeviceChange, openCam, openMic, type DeviceOption } from '@/client/devices';
import { DiskSpace } from '@/components/check/DiskSpace';
import { LevelMeter } from '@/components/check/LevelMeter';
import { MicTest } from '@/components/check/MicTest';
import { ScreenShareTest } from '@/components/check/ScreenShareTest';
import { Avatar } from '@/components/ui/Avatar';
import { TopBar } from '@/components/ui/TopBar';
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

export function CheckScreen({ episodeName, role, onReady }: CheckScreenProps): React.ReactNode {
  const [chrome, setChrome] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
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
    setNameTouched(true);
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
  const devicesReady = mic !== null && cam !== null;
  const canEnter = chrome === true && nameOk && devicesReady;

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

  const camHeight = cam?.getSettings().height;
  const camLoading = !cam && !camError && (!loaded || camId !== null);

  const top = <TopBar title={episodeName} subtitle="입장 전 점검" role={role} />;

  if (chrome === null) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
      </div>
    );
  }

  if (!chrome) {
    return (
      <div className="flex min-h-screen flex-col">
        {top}
        <main className="flex flex-1 items-center justify-center px-6 py-12">
          <div className="w-full max-w-[460px] rounded-2xl border border-white/[0.08] bg-[#111114] p-7 shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/12 text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold tracking-tight text-zinc-100">Chrome에서 열어 주세요</h1>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                  이 녹화실은 컴퓨터용 Google Chrome에서만 로컬 원본 녹화가 안정적으로 동작합니다. 현재 주소를 복사해 Chrome에서 다시 열어 주세요.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="enter-room"
              disabled
              className="mt-6 flex h-11 w-full items-center justify-center rounded-xl bg-[#F4F4F6] text-sm font-semibold text-[#09090B] opacity-35"
            >
              입장
            </button>
          </div>
        </main>
      </div>
    );
  }

  const disabledHint = !devicesReady
    ? errors.length > 0
      ? '장치 오류를 해결하면 입장할 수 있습니다'
      : '마이크와 카메라를 연결하는 중입니다…'
    : !nameOk
      ? '표시 이름을 입력하면 입장할 수 있습니다'
      : null;

  return (
    <div className="flex min-h-screen flex-col">
      {top}
      <main className="mx-auto flex w-full max-w-[1160px] flex-1 items-center px-6 py-8">
        <div className="grid w-full grid-cols-1 items-center gap-7 lg:grid-cols-[minmax(0,1fr)_416px]">
          {/* 좌측: 16:9 스튜디오 카메라 프리뷰 + 시스템 상태 칩 */}
          <section className="flex flex-col gap-4">
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#1a1a21] to-[#101014] shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-300 ${cam ? 'opacity-100' : 'opacity-0'}`}
              />

              {!cam && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5">
                  <Avatar name={trimmed || '?'} size="lg" />
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-black/40 px-3 py-1 text-xs text-zinc-400 backdrop-blur-md">
                    {camLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-300" />
                        <span>카메라 연결 중…</span>
                      </>
                    ) : (
                      <span>카메라 미리보기 없음</span>
                    )}
                  </div>
                </div>
              )}

              {/* 상단 오버레이 */}
              <div className="pointer-events-none absolute inset-x-3.5 top-3.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-black/55 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md">
                  <span className={`h-1.5 w-1.5 rounded-full ${cam ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                  내 카메라
                </span>
                {camHeight && (
                  <span className="rounded-full border border-white/[0.09] bg-black/55 px-2.5 py-1 font-mono text-[11px] tabular-nums text-zinc-300 backdrop-blur-md">
                    {camHeight}p
                  </span>
                )}
              </div>

              {/* 하단 이름표 미리보기 */}
              <div className="pointer-events-none absolute bottom-3.5 left-3.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-black/60 px-2.5 py-1 text-xs font-medium text-zinc-100 backdrop-blur-md">
                  {trimmed || '표시 이름'}
                </span>
              </div>
            </div>

            {/* 프리뷰 하단 팁 + 자동 시스템 상태 칩 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs text-zinc-400">
                <Headphones className="h-3.5 w-3.5 shrink-0 text-zinc-300" />
                <span>이어폰을 끼면 상대 목소리가 섞이지 않아 가장 깨끗하게 녹음됩니다.</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141418] px-3 py-1.5 text-xs text-zinc-300">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Chrome</span>
                </span>
                <DiskSpace />
              </div>
            </div>
          </section>

          {/* 우측: 장치 설정 + 선택 테스트 + 입장 CTA */}
          <aside className="flex flex-col gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]">
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label htmlFor="display-name" className="text-xs font-medium text-zinc-300">
                      표시 이름
                    </label>
                    <span className="text-[11px] text-zinc-500">영상에 본명을 안 쓰려면 닉네임</span>
                  </div>
                  <input
                    id="display-name"
                    data-testid="display-name"
                    value={name}
                    maxLength={NAME_MAX}
                    autoComplete="nickname"
                    placeholder="닉네임 또는 이름 입력"
                    onChange={(e) => changeName(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
                  />
                  {nameTouched && !nameOk && (
                    <p className="mt-1.5 text-xs text-amber-400">이름을 1~{NAME_MAX}자로 입력해 주세요.</p>
                  )}
                </div>

                <div>
                  <label htmlFor="mic-select" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Mic className="h-3.5 w-3.5 text-zinc-400" />
                    <span>마이크</span>
                  </label>
                  <div className="relative">
                    <select
                      id="mic-select"
                      value={micId ?? ''}
                      onChange={(e) => changeMic(e.target.value)}
                      disabled={mics.length === 0}
                      className="h-10 w-full appearance-none rounded-xl border border-white/[0.1] bg-[#0B0B0E] pr-9 pl-3.5 text-sm text-zinc-100 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:opacity-50"
                    >
                      {mics.length === 0 && <option value="">{loaded ? '마이크 없음' : '불러오는 중…'}</option>}
                      {mics.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  </div>
                  <div className="mt-2.5">
                    <LevelMeter track={mic} />
                  </div>
                </div>

                <div>
                  <label htmlFor="cam-select" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Video className="h-3.5 w-3.5 text-zinc-400" />
                    <span>카메라</span>
                  </label>
                  <div className="relative">
                    <select
                      id="cam-select"
                      value={camId ?? ''}
                      onChange={(e) => changeCam(e.target.value)}
                      disabled={cams.length === 0}
                      className="h-10 w-full appearance-none rounded-xl border border-white/[0.1] bg-[#0B0B0E] pr-9 pl-3.5 text-sm text-zinc-100 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:opacity-50"
                    >
                      {cams.length === 0 && <option value="">{loaded ? '카메라 없음' : '불러오는 중…'}</option>}
                      {cams.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  </div>
                </div>
              </div>
            </div>

            {errors.length > 0 && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="min-w-0 flex-1 space-y-1 text-xs leading-relaxed text-amber-200">
                    {errors.map((msg) => (
                      <p key={msg}>{msg}</p>
                    ))}
                    <button
                      type="button"
                      onClick={() => setAttempt((n) => n + 1)}
                      className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 text-xs font-medium text-amber-100 transition-colors hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>다시 시도</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
                <span className="text-xs font-medium text-zinc-300">사전 테스트</span>
                <span className="text-[11px] text-zinc-500">선택 사항</span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                <MicTest track={mic} />
                <ScreenShareTest />
              </div>
            </div>

            <div>
              <button
                type="button"
                data-testid="enter-room"
                disabled={!canEnter}
                onClick={enter}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] text-[15px] font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.25),0_8px_24px_rgba(0,0,0,0.4)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
              >
                {!devicesReady && errors.length === 0 ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>장치 연결 중…</span>
                  </>
                ) : (
                  <>
                    <span>{role === 'host' ? '진행자로 입장' : '녹화실 입장'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
              {disabledHint && (
                <p className="mt-2 text-center text-xs text-zinc-500">{disabledHint}</p>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
