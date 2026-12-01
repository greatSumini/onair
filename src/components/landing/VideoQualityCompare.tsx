'use client';
// 360p 통화 압축 스트림 vs 1080p 로컬 원본 드래그 비교 슬라이더 (마우스·터치·키보드 좌우 화살표 지원).
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';

export function VideoQualityCompare() {
  const [split, setSplit] = useState(50);
  const [dragging, setDragging] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);

  const updateFromClientX = useCallback((clientX: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(4, Math.min(96, pct)));
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplit((v) => Math.max(4, v - 8));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplit((v) => Math.min(96, v + 8));
    }
  };

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-black/[0.08] bg-white p-4 shadow-[0_20px_50px_rgba(9,9,11,0.08)] sm:p-5">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold tracking-tight text-[#09090B]">화질 비교 · 좌우로 밀어보세요</h3>
          <div className="inline-flex rounded-lg border border-black/[0.08] bg-[#F4F4F6] p-0.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setSplit(85)}
              className={cn(
                'rounded-md px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/30',
                split >= 75 ? 'bg-[#09090B] text-white' : 'text-zinc-600 hover:text-[#09090B]',
              )}
            >
              통화 녹화
            </button>
            <button
              type="button"
              onClick={() => setSplit(50)}
              className={cn(
                'rounded-md px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/30',
                split > 25 && split < 75 ? 'bg-[#09090B] text-white' : 'text-zinc-600 hover:text-[#09090B]',
              )}
            >
              50:50
            </button>
            <button
              type="button"
              onClick={() => setSplit(15)}
              className={cn(
                'rounded-md px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/30',
                split <= 25 ? 'bg-[#09090B] text-white' : 'text-zinc-600 hover:text-[#09090B]',
              )}
            >
              원본 소스
            </button>
          </div>
        </div>

        {/* 16:9 인터랙티브 비교 프레임 */}
        <div
          ref={frameRef}
          role="slider"
          tabIndex={0}
          data-testid="video-quality-slider"
          aria-label="통화용 360p 압축 화질과 1080p 로컬 원본 화질 비교 슬라이더"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={Math.round(split)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          className="relative aspect-[16/10] w-full cursor-ew-resize select-none overflow-hidden rounded-xl border border-black/[0.1] bg-[#09090B] touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090B]/40"
        >
          {/* 우측(배경): 선명한 1080p 로컬 원본 */}
          <img
            src="/landing/studio-guest.jpg"
            alt="PodRoom 로컬 1080p 원본 카메라 화질"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[54%_22%]"
          />

          {/* 좌측(클립): 실제 360p 저비트레이트 통화 압축 열화 프레임 */}
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          >
            <img
              src="/landing/studio-guest-360p.jpg"
              alt="기존 화상회의 통화 스트림 360p 압축 화질"
              draggable={false}
              className="h-full w-full object-cover object-[54%_22%]"
            />
          </div>

          {/* 좌/우 라벨 배지 */}
          <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-medium text-amber-200 backdrop-blur-md">
            화상회의 녹화본 (360p 압축)
          </div>
          <div className="pointer-events-none absolute top-3 right-3 rounded-lg border border-emerald-400/35 bg-black/80 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-300 backdrop-blur-md">
            PodRoom 원본 소스 (1080p)
          </div>

          {/* 세로 분할선 + 중앙 드래그 핸들 */}
          <div
            className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_16px_rgba(0,0,0,0.65)]"
            style={{ left: `${split}%` }}
          >
            <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-black/15 bg-white text-[#09090B] shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
              <MoveHorizontal className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-zinc-500">
        <span>통화 화면 그대로 녹화</span>
        <span className="font-medium text-[#09090B]">단독 컷·쇼츠로 확대해도 선명한 1080p</span>
      </div>
    </div>
  );
}
