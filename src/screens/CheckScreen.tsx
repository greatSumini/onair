'use client';
// 화면 2 — 입장 전 점검 / Green Room(모두).
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Headphones,
  Loader2,
  Mic,
  RefreshCw,
  Video,
} from 'lucide-react';
import { useMediaDevices } from '@/client/use-media-devices';
import { DiskSpace } from '@/components/check/DiskSpace';
import { LevelMeter } from '@/components/check/LevelMeter';
import { MicTest } from '@/components/check/MicTest';
import { ScreenShareTest } from '@/components/check/ScreenShareTest';
import { Avatar } from '@/components/ui/Avatar';
import { FormField, SelectInput, TextInput } from '@/components/ui/form';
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
const NAME_MAX = 40;

export function CheckScreen({ episodeName, role, onReady }: CheckScreenProps): React.ReactNode {
  const {
    chrome,
    mics,
    cams,
    micId,
    camId,
    loaded,
    mic,
    cam,
    errors,
    ready: devicesReady,
    camHeight,
    camLoading,
    selectMic,
    selectCam,
    retry,
    handoff,
  } = useMediaDevices();

  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setName(localStorage.getItem(NAME_KEY) ?? '');
  }, []);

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

  const trimmed = name.trim();
  const nameOk = trimmed.length >= 1 && trimmed.length <= NAME_MAX;
  const canEnter = chrome === true && nameOk && devicesReady;

  const enter = () => {
    if (!canEnter) return;
    const tracks = handoff();
    if (!tracks) return;
    onReady({ displayName: trimmed, mic: tracks.mic, cam: tracks.cam });
  };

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
                <FormField
                  htmlFor="display-name"
                  label="표시 이름"
                  right={<span className="text-[11px] text-zinc-500">영상에 본명을 안 쓰려면 닉네임</span>}
                >
                  <TextInput
                    id="display-name"
                    data-testid="display-name"
                    value={name}
                    maxLength={NAME_MAX}
                    autoComplete="nickname"
                    placeholder="닉네임 또는 이름 입력"
                    onChange={(e) => changeName(e.target.value)}
                  />
                  {nameTouched && !nameOk && (
                    <p className="mt-1.5 text-xs text-amber-400">이름을 1~{NAME_MAX}자로 입력해 주세요.</p>
                  )}
                </FormField>

                <div>
                  <FormField
                    htmlFor="mic-select"
                    label={
                      <>
                        <Mic className="h-3.5 w-3.5 text-zinc-400" />
                        <span>마이크</span>
                      </>
                    }
                  >
                    <SelectInput
                      id="mic-select"
                      value={micId ?? ''}
                      onChange={(e) => selectMic(e.target.value)}
                      disabled={mics.length === 0}
                    >
                      {mics.length === 0 && <option value="">{loaded ? '마이크 없음' : '불러오는 중…'}</option>}
                      {mics.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                  <div className="mt-2.5">
                    <LevelMeter track={mic} />
                  </div>
                </div>

                <FormField
                  htmlFor="cam-select"
                  label={
                    <>
                      <Video className="h-3.5 w-3.5 text-zinc-400" />
                      <span>카메라</span>
                    </>
                  }
                >
                  <SelectInput
                    id="cam-select"
                    value={camId ?? ''}
                    onChange={(e) => selectCam(e.target.value)}
                    disabled={cams.length === 0}
                  >
                    {cams.length === 0 && <option value="">{loaded ? '카메라 없음' : '불러오는 중…'}</option>}
                    {cams.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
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
                      onClick={retry}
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
              {disabledHint && <p className="mt-2 text-center text-xs text-zinc-500">{disabledHint}</p>}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
