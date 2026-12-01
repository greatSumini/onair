'use client';
// 회의 중 마이크·카메라 교체 및 실시간 프리뷰·입력 레벨·5초 녹음 테스트 모달.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Info,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { listDevices, onDeviceChange, type DeviceOption } from '@/client/devices';
import type { Session } from '@/client/session';
import { LevelMeter } from '@/components/check/LevelMeter';
import { MicTest } from '@/components/check/MicTest';
import { Avatar } from '@/components/ui/Avatar';

export interface DeviceSettingsModalProps {
  session: Session;
  onClose: () => void;
}

export function DeviceSettingsModal({ session, onClose }: DeviceSettingsModalProps): React.ReactNode {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const [mics, setMics] = useState<DeviceOption[]>([]);
  const [cams, setCams] = useState<DeviceOption[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [switchingMic, setSwitchingMic] = useState(false);
  const [switchingCam, setSwitchingCam] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const refreshList = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await listDevices();
      setMics(list.mics);
      setCams(list.cams);
    } catch (err) {
      setError(err instanceof Error ? err.message : '장치 목록을 불러오지 못했습니다.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void refreshList();
    return onDeviceChange(() => void refreshList());
  }, [refreshList]);

  // Esc 키로 닫기
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // 실시간 카메라 프리뷰 연결
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (state.camTrack && !state.camOff) {
      video.srcObject = new MediaStream([state.camTrack]);
      void video.play().catch(() => undefined);
    } else {
      video.srcObject = null;
    }
    return () => {
      video.srcObject = null;
    };
  }, [state.camTrack, state.camOff]);

  const handleMicChange = async (deviceId: string) => {
    if (!deviceId || switchingMic) return;
    setSwitchingMic(true);
    setError(null);
    try {
      await session.switchMic(deviceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : '마이크를 바꾸지 못했습니다.');
    } finally {
      setSwitchingMic(false);
    }
  };

  const handleCamChange = async (deviceId: string) => {
    if (!deviceId || switchingCam) return;
    setSwitchingCam(true);
    setError(null);
    try {
      await session.switchCam(deviceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : '카메라를 바꾸지 못했습니다.');
    } finally {
      setSwitchingCam(false);
    }
  };

  const localPeer = state.peers.find((p) => p.isLocal);
  const displayName = localPeer?.displayName ?? '나';
  const camSettings = state.camTrack?.getSettings();
  const camHeight = camSettings?.height;
  const recording = Boolean(state.activeTake);
  const micLost = state.lostTracks.includes('mic');
  const camLost = state.lostTracks.includes('cam');

  // 현재 사용 중인 장치 id가 목록에 아직 없더라도 선택값이 깨지지 않게 보정
  const micOptions =
    state.micDeviceId && !mics.some((d) => d.deviceId === state.micDeviceId) && state.micTrack
      ? [{ deviceId: state.micDeviceId, label: state.micTrack.label || '현재 마이크' }, ...mics]
      : mics;
  const camOptions =
    state.camDeviceId && !cams.some((d) => d.deviceId === state.camDeviceId) && state.camTrack
      ? [{ deviceId: state.camDeviceId, label: state.camTrack.label || '현재 카메라' }, ...cams]
      : cams;
  const reconnectMicId = state.micDeviceId || micOptions[0]?.deviceId || '';
  const reconnectCamId = state.camDeviceId || camOptions[0]?.deviceId || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-settings-title"
      data-testid="device-settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[calc(100vh-48px)] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111114] shadow-[0_28px_72px_rgba(0,0,0,0.7)]">
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div>
            <h2 id="device-settings-title" className="text-[15px] font-semibold tracking-tight text-zinc-100">
              장치 설정 및 테스트
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">통화를 끊지 않고 마이크와 카메라를 바꾸거나 확인할 수 있습니다.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 본문 */}
        <div className="space-y-5 overflow-y-auto p-5">
          {recording && (
            <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-300">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span>녹화 중에 장치를 변경하면 새 트랙으로 이어서 녹화되며, 합치기 시 시간축에 맞춰 자동으로 연결됩니다.</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* 16:9 실시간 카메라 프리뷰 */}
          <div>
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/[0.09] bg-gradient-to-b from-[#1a1a21] to-[#101014]">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-200 ${
                  state.camTrack && !state.camOff ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {(state.camOff || !state.camTrack) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <Avatar name={displayName} size="md" />
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <VideoOff className="h-3.5 w-3.5" />
                    <span>카메라가 꺼져 있습니다</span>
                  </div>
                  {state.camTrack && (
                    <button
                      type="button"
                      onClick={session.toggleCam}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/[0.12]"
                    >
                      <Video className="h-3.5 w-3.5" />
                      <span>카메라 켜기</span>
                    </button>
                  )}
                </div>
              )}

              {switchingCam && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-[2px]">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#111114]/90 px-3 py-1.5 text-xs text-zinc-200">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    카메라 전환 중…
                  </span>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-md">
                  <span className={`h-1.5 w-1.5 rounded-full ${state.camTrack && !state.camOff ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                  미리보기
                </span>
                {camHeight && !state.camOff && (
                  <span className="rounded-full border border-white/[0.1] bg-black/55 px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-300 backdrop-blur-md">
                    {camHeight}p
                  </span>
                )}
              </div>
            </div>

            {/* 카메라 선택 */}
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="room-cam-select" className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <Video className="h-3.5 w-3.5 text-zinc-400" />
                  <span>카메라</span>
                  {camLost && (
                    <span className="inline-flex items-center rounded-full border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-300">
                      연결 끊김
                    </span>
                  )}
                </label>
                <div className="flex items-center gap-2">
                  {camLost && (
                    <button
                      type="button"
                      data-testid="reconnect-cam"
                      disabled={switchingCam || !reconnectCamId}
                      onClick={() => void handleCamChange(reconnectCamId)}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-red-500/35 bg-red-500/15 px-2 text-[11px] font-medium text-red-200 transition-colors hover:bg-red-500/25 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${switchingCam ? 'animate-spin' : ''}`} />
                      <span>이 장치 다시 연결</span>
                    </button>
                  )}
                  {switchingCam && <span className="text-[11px] text-zinc-400">전환 중…</span>}
                </div>
              </div>
              <div className="relative">
                <select
                  id="room-cam-select"
                  data-testid="room-cam-select"
                  value={state.camDeviceId ?? ''}
                  disabled={switchingCam || camOptions.length === 0}
                  onChange={(e) => void handleCamChange(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-white/[0.1] bg-[#0B0B0E] pr-9 pl-3.5 text-sm text-zinc-100 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:opacity-50"
                >
                  {camOptions.length === 0 && <option value="">{loadingList ? '불러오는 중…' : '카메라 없음'}</option>}
                  {camOptions.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              </div>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* 마이크 선택 + 실시간 VU 미터 + 5초 녹음 테스트 */}
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="room-mic-select" className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <Mic className="h-3.5 w-3.5 text-zinc-400" />
                  <span>마이크</span>
                  {micLost && (
                    <span className="inline-flex items-center rounded-full border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-300">
                      연결 끊김
                    </span>
                  )}
                </label>
                <div className="flex items-center gap-2">
                  {micLost && (
                    <button
                      type="button"
                      data-testid="reconnect-mic"
                      disabled={switchingMic || !reconnectMicId}
                      onClick={() => void handleMicChange(reconnectMicId)}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-red-500/35 bg-red-500/15 px-2 text-[11px] font-medium text-red-200 transition-colors hover:bg-red-500/25 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${switchingMic ? 'animate-spin' : ''}`} />
                      <span>이 장치 다시 연결</span>
                    </button>
                  )}
                  {switchingMic && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      전환 중…
                    </span>
                  )}
                </div>
              </div>
              <div className="relative">
                <select
                  id="room-mic-select"
                  data-testid="room-mic-select"
                  value={state.micDeviceId ?? ''}
                  disabled={switchingMic || micOptions.length === 0}
                  onChange={(e) => void handleMicChange(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-white/[0.1] bg-[#0B0B0E] pr-9 pl-3.5 text-sm text-zinc-100 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:opacity-50"
                >
                  {micOptions.length === 0 && <option value="">{loadingList ? '불러오는 중…' : '마이크 없음'}</option>}
                  {micOptions.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              </div>

              <div className="mt-2.5">
                <LevelMeter track={state.micTrack} />
              </div>

              {state.micMuted && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <span className="inline-flex items-center gap-1.5">
                    <MicOff className="h-3.5 w-3.5 text-amber-400" />
                    현재 음소거 상태라 마이크 입력이 꺼져 있습니다
                  </span>
                  <button
                    type="button"
                    onClick={session.toggleMic}
                    className="shrink-0 rounded-md border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-100 transition-colors hover:bg-amber-500/25"
                  >
                    음소거 해제
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
              <MicTest track={state.micTrack} muted={state.micMuted} />
            </div>
            {recording && (
              <p className="text-[11px] text-zinc-500">녹화 중 5초 듣기 재생은 이어폰 착용 시에만 사용을 권장합니다.</p>
            )}
          </div>
        </div>

        {/* 푸터 */}
        <div className="flex items-center justify-between border-t border-white/[0.07] bg-[#0E0E11] px-5 py-3.5">
          <button
            type="button"
            disabled={loadingList}
            onClick={() => void refreshList()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-transparent px-3 text-xs font-medium text-zinc-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>목록 새로고침</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  );
}
