'use client';
// 디스크 여유 표시 — 조각을 올리기 전 탭 안 저장소에 잠깐 두므로 여유가 필요하다.
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HardDrive } from 'lucide-react';
import { diskFreeBytes } from '@/client/devices';

const GB = 1e9;
const MIN_BYTES = 5 * GB;

/** 프리뷰 하단에 놓이는 컴팩트 시스템 상태 칩. 5GB 미만이면 경고 스타일로 강조한다. */
export function DiskSpace(): React.ReactNode {
  /** undefined: 재는 중, null: 알 수 없음 */
  const [free, setFree] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void diskFreeBytes().then((bytes) => {
      if (alive) setFree(bytes);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (free === undefined) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141418] px-3 py-1.5 text-xs text-zinc-400">
        <HardDrive className="h-3.5 w-3.5 text-zinc-500" />
        <span>디스크 확인 중</span>
      </span>
    );
  }

  if (free === null) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141418] px-3 py-1.5 text-xs text-zinc-400">
        <HardDrive className="h-3.5 w-3.5 text-zinc-500" />
        <span>디스크 확인 불가</span>
      </span>
    );
  }

  const gb = Math.floor(free / GB);
  const low = free < MIN_BYTES;

  if (low) {
    return (
      <span
        data-testid="disk-space"
        title="녹화 조각 임시 저장에 약 5GB가 필요합니다. 파일을 정리한 뒤 입장해 주세요."
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-300"
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        <span className="tabular-nums">디스크 여유 약 {gb}GB · 부족 (필요 5GB)</span>
      </span>
    );
  }

  return (
    <span
      data-testid="disk-space"
      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141418] px-3 py-1.5 text-xs text-zinc-300"
    >
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
      <span className="tabular-nums">디스크 여유 약 {gb}GB</span>
    </span>
  );
}
