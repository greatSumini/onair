"use client";
// 녹화실 하단 스튜디오 컨트롤 독(전체 업로드 헬스 · 마이크/카메라(⌄ 장치 고르기)/공유/나가기 · 로컬 녹화 규격).
import {
  CloudAlert,
  CloudCheck,
  CloudOff,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react";
import type { Peer } from "@/client/call";
import type { Session, SessionState } from "@/client/session";
import {
  uploadStatusLabel,
  type UploadStatusView,
} from "@/client/upload-status";
import { DeviceMenu } from "./DeviceMenu";

export interface ControlDockProps {
  session: Session;
  state: SessionState;
  specLabel: string;
  onOpenSettings: () => void;
  onLeaveClick: () => void;
}

export function ControlDock({
  session,
  state,
  specLabel,
  onOpenSettings,
  onLeaveClick,
}: ControlDockProps): React.ReactNode {
  const { peers, peerUpload, micMuted, camOff, sharing } = state;
  const peerIssues = peers
    .map((peer) => ({ peer, view: peerUpload[peer.id] }))
    .filter(
      (item): item is { peer: Peer; view: UploadStatusView } =>
        item.view !== null &&
        item.view !== undefined &&
        item.view.state !== "ok",
    );
  const firstOffline = peerIssues.find((x) => x.view.state === "offline");
  const firstLagging = peerIssues.find((x) => x.view.state === "lagging");
  const anyKnownUpload = peers.some(
    (p) => peerUpload[p.id] !== null && peerUpload[p.id] !== undefined,
  );

  return (
    <footer className="flex h-[76px] shrink-0 items-center justify-between gap-4 border-t border-white/[0.07] bg-[#0B0B0E]/95 px-6 backdrop-blur-md">
      {/* 좌측: 전체 업로드 헬스 요약 */}
      <div className="hidden min-w-0 flex-1 items-center lg:flex">
        {firstOffline ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/12 px-3 py-1.5 text-xs font-medium text-red-300">
            <CloudOff className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {firstOffline.peer.displayName} 업로드 끊김
            </span>
          </span>
        ) : firstLagging ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-300">
            <CloudAlert className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate tabular-nums">
              {firstLagging.peer.displayName}{" "}
              {uploadStatusLabel(firstLagging.view)}
            </span>
          </span>
        ) : anyKnownUpload ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300">
            <CloudCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>{peers.length}명 모두 정상</span>
          </span>
        ) : (
          <span className="text-xs text-zinc-500">업로드 대기</span>
        )}
      </div>

      {/* 중앙: 하드웨어 감성 컨트롤 독 */}
      <div className="mx-auto flex items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-[#141418] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        <div className="flex items-center">
          <button
            type="button"
            data-testid="toggle-mic"
            onClick={session.toggleMic}
            className={`inline-flex h-10 items-center gap-2 rounded-l-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              micMuted
                ? "border-r-0 border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25"
                : "border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]"
            }`}
          >
            {micMuted ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            <span>{micMuted ? "음소거됨" : "마이크"}</span>
          </button>
          <DeviceMenu
            kind="mic"
            session={session}
            state={state}
            alert={micMuted}
            onOpenSettings={onOpenSettings}
          />
        </div>

        <div className="flex items-center">
          <button
            type="button"
            data-testid="toggle-cam"
            onClick={session.toggleCam}
            className={`inline-flex h-10 items-center gap-2 rounded-l-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              camOff
                ? "border-r-0 border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25"
                : "border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]"
            }`}
          >
            {camOff ? (
              <VideoOff className="h-4 w-4" />
            ) : (
              <Video className="h-4 w-4" />
            )}
            <span>{camOff ? "카메라 꺼짐" : "카메라"}</span>
          </button>
          <DeviceMenu
            kind="cam"
            session={session}
            state={state}
            alert={camOff}
            onOpenSettings={onOpenSettings}
          />
        </div>

        <button
          type="button"
          data-testid="toggle-share"
          onClick={() => void session.toggleShare()}
          className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
            sharing
              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
              : "border-transparent bg-transparent text-zinc-200 hover:bg-white/[0.07]"
          }`}
        >
          {sharing ? (
            <MonitorOff className="h-4 w-4" />
          ) : (
            <MonitorUp className="h-4 w-4" />
          )}
          <span>{sharing ? "공유 중지" : "화면 공유"}</span>
        </button>

        <span className="mx-1 h-5 w-px bg-white/[0.1]" aria-hidden="true" />

        <button
          type="button"
          data-testid="leave"
          onClick={onLeaveClick}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-transparent px-3.5 text-[13px] font-medium text-red-300 transition-colors hover:border-red-500/30 hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/40"
        >
          <PhoneOff className="h-4 w-4" />
          <span>나가기</span>
        </button>
      </div>

      {/* 우측: 스튜디오 로컬 녹화 규격 표시 (중앙 정렬 균형) */}
      <div className="hidden flex-1 items-center justify-end lg:flex">
        <span className="font-mono text-[11px] text-zinc-500">{specLabel}</span>
      </div>
    </footer>
  );
}
