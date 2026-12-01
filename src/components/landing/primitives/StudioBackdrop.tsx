// 스튜디오 상단 은은한 오버헤드 스포트라이트 + 방사형 페이드 엔지니어링 그리드 배경 (순수 CSS).
import { cn } from '@/lib/cn';

export function StudioBackdrop({ className }: { className?: string }) {
  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      {/* 미세한 스튜디오 48px 정밀 그리드 — 바깥쪽으로 부드럽게 소멸 */}
      <div
        className="absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 75% 60% at 50% 0%, #000 35%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 60% at 50% 0%, #000 35%, transparent 100%)',
        }}
      />

      {/* 오버헤드 스튜디오 콘솔 조명 (모노크롬 실버 확산광) */}
      <div
        className="absolute left-1/2 -top-36 h-[420px] w-[min(920px,95vw)] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0.025) 45%, transparent 74%)',
        }}
      />

      {/* 상단 수평 광택 헤어라인 */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 5%, rgba(255,255,255,0.16) 50%, transparent 95%)',
        }}
      />
    </div>
  );
}
