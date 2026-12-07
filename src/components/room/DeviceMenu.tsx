"use client";
// 컨트롤 독 마이크·카메라 버튼 오른쪽 ⌄. 누르면 위로 장치 목록이 펼쳐지고, 고르면 바로 그 장치로 바꾼다.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, SlidersHorizontal } from "lucide-react";
import {
  listDevices,
  onDeviceChange,
  type DeviceOption,
} from "@/client/devices";
import type { BackgroundMode } from "@/client/call";
import type { Session, SessionState } from "@/client/session";

const BACKGROUND_OPTIONS: { mode: BackgroundMode; label: string }[] = [
  { mode: "off", label: "배경 그대로" },
  { mode: "blur", label: "배경 흐림" },
  { mode: "hide", label: "배경 없애기" },
];

export interface DeviceMenuProps {
  kind: "mic" | "cam";
  session: Session;
  state: SessionState;
  /** 버튼 묶음 색(음소거·꺼짐이면 빨강)에 맞춘다 */
  alert: boolean;
  /** "장치 테스트…" — 미리보기·입력 레벨·5초 녹음 테스트 창을 연다 */
  onOpenSettings: () => void;
}

export function DeviceMenu({
  kind,
  session,
  state,
  alert,
  onOpenSettings,
}: DeviceMenuProps): React.ReactNode {
  const [open, setOpen] = useState(false);
  const [devices, setDevices] = useState<DeviceOption[] | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const what = kind === "mic" ? "마이크" : "카메라";

  const refresh = useCallback(async () => {
    try {
      const list = await listDevices();
      setDevices(kind === "mic" ? list.mics : list.cams);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "장치 목록을 불러오지 못했습니다.",
      );
      setDevices([]);
    }
  }, [kind]);

  // 열려 있는 동안만 목록을 읽고, 장치가 꽂히거나 빠지면 다시 읽는다
  useEffect(() => {
    if (!open) return;
    setError(null);
    void refresh();
    return onDeviceChange(() => void refresh());
  }, [open, refresh]);

  // 바깥 클릭·Esc로 닫기
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node))
        setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const currentId = kind === "mic" ? state.micDeviceId : state.camDeviceId;
  const currentTrack = kind === "mic" ? state.micTrack : state.camTrack;
  // 지금 쓰는 장치가 목록에 아직 없더라도 체크 표시가 사라지지 않게 보정
  const options =
    devices &&
    currentId &&
    !devices.some((d) => d.deviceId === currentId) &&
    currentTrack
      ? [
          { deviceId: currentId, label: currentTrack.label || `현재 ${what}` },
          ...devices,
        ]
      : (devices ?? []);

  const choose = async (deviceId: string) => {
    if (switchingId) return;
    setSwitchingId(deviceId);
    setError(null);
    try {
      await (kind === "mic"
        ? session.switchMic(deviceId)
        : session.switchCam(deviceId));
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `${what}를 바꾸지 못했습니다.`,
      );
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid={`${kind}-menu`}
        aria-label={`${what} 고르기`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-10 w-7 items-center justify-center rounded-r-xl border border-l-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
          alert
            ? "border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25"
            : open
              ? "border-transparent bg-white/[0.1] text-white"
              : "border-transparent bg-transparent text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-200"
        }`}
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          data-testid={`${kind}-menu-list`}
          className="absolute bottom-[calc(100%+10px)] left-1/2 z-40 w-72 -translate-x-1/2 overflow-hidden rounded-xl border border-white/[0.1] bg-[#17171C] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
        >
          <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-zinc-500">
            {what}
          </div>
          {devices === null ? (
            <div className="flex items-center gap-2 px-2.5 py-2 text-[13px] text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              불러오는 중…
            </div>
          ) : options.length === 0 ? (
            <div className="px-2.5 py-2 text-[13px] text-zinc-400">
              {what}를 찾지 못했습니다.
            </div>
          ) : (
            options.map((d) => {
              const selected = d.deviceId === currentId;
              return (
                <button
                  key={d.deviceId}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  disabled={switchingId !== null}
                  onClick={() => void choose(d.deviceId)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-zinc-200 transition-colors hover:bg-white/[0.07] disabled:cursor-wait"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                    {switchingId === d.deviceId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                    ) : selected ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : null}
                  </span>
                  <span className={`truncate ${selected ? "text-white" : ""}`}>
                    {d.label}
                  </span>
                </button>
              );
            })
          )}
          {kind === "cam" && (
            <>
              <div className="my-1 h-px bg-white/[0.07]" />
              <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-zinc-500">
                배경 · 결과 폴더에 원본과 처리본 둘 다
              </div>
              {BACKGROUND_OPTIONS.map((option) => {
                const selected = state.background === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    data-testid={`bg-${option.mode}`}
                    disabled={state.backgroundBusy}
                    onClick={() => void session.setBackground(option.mode)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-zinc-200 transition-colors hover:bg-white/[0.07] disabled:cursor-wait"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                      {selected && state.backgroundBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                      ) : selected ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : null}
                    </span>
                    <span className={selected ? "text-white" : ""}>
                      {option.label}
                    </span>
                  </button>
                );
              })}
            </>
          )}
          {error && (
            <p className="px-2.5 py-1.5 text-xs leading-relaxed text-red-300">
              {error}
            </p>
          )}
          <div className="my-1 h-px bg-white/[0.07]" />
          <button
            type="button"
            role="menuitem"
            data-testid={`${kind}-menu-settings`}
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-200"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            장치 테스트…
          </button>
        </div>
      )}
    </div>
  );
}
