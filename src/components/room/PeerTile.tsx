'use client';
// 녹화실의 16:9 참가자 비디오 타일(카메라/아바타 + 업로드 배지 + 이름표·화자 표시).
import { MicOff, VideoOff } from 'lucide-react';
import type { Peer } from '@/client/call';
import type { UploadStatusView } from '@/client/upload-status';
import { Avatar } from '@/components/ui/Avatar';
import { Equalizer } from '@/components/ui/Equalizer';
import { StreamVideo } from './StreamVideo';
import { UploadBadge } from './UploadBadge';

export interface PeerTileProps {
  peer: Peer;
  upload: UploadStatusView | null;
  recording: boolean;
  sizeClass: string;
}

export function gridTileClass(count: number): string {
  if (count <= 1) return 'room-tile-1';
  if (count === 2) return 'room-tile-2';
  if (count <= 4) return 'room-tile-pyramid';
  return 'room-tile-dense';
}

export function PeerTile({ peer, upload, recording, sizeClass }: PeerTileProps): React.ReactNode {
  return (
    <div
      data-testid="peer-tile"
      className={`relative aspect-video overflow-hidden rounded-2xl border bg-gradient-to-b from-[#1a1a21] to-[#111115] transition-all duration-200 ${sizeClass} ${
        peer.speaking
          ? 'border-emerald-400/80 ring-2 ring-emerald-400/30 shadow-[0_0_28px_rgba(16,185,129,0.2)]'
          : 'border-white/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.45)]'
      }`}
    >
      {peer.camTrack ? (
        <StreamVideo track={peer.camTrack} mirror={peer.isLocal} fit="cover" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5">
          <Avatar name={peer.displayName} size="lg" />
          <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-400">
            <VideoOff className="h-3 w-3" />
            카메라 꺼짐
          </span>
        </div>
      )}

      {/* 우상단: 참가자별 업로드 상태 */}
      <div className="pointer-events-none absolute top-3 right-3">
        <UploadBadge view={upload} recording={recording} />
      </div>

      {/* 좌하단: 이름표 + 마이크/화자 상태 */}
      <div className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-24px)]">
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/[0.09] bg-black/60 px-2.5 py-1 text-xs font-medium text-zinc-100 backdrop-blur-md">
          {peer.micMuted ? (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-red-400" />
          ) : peer.speaking ? (
            <Equalizer className="shrink-0" />
          ) : null}
          <span className="truncate">{peer.displayName}</span>
          {peer.isLocal && <span className="shrink-0 text-[11px] font-normal text-zinc-400">(나)</span>}
        </span>
      </div>
    </div>
  );
}
