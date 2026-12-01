'use client';
// 녹화 중 나가기 실수 방지 확인 모달.

export interface LeaveConfirmModalProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export function LeaveConfirmModal({ onCancel, onConfirm }: LeaveConfirmModalProps): React.ReactNode {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[380px] rounded-2xl border border-white/[0.1] bg-[#141418] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
        <h2 className="text-base font-semibold tracking-tight text-zinc-100">녹화 중에 나가시겠습니까?</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          지금 나가면 내 녹화가 중단됩니다. 지금까지 녹화된 조각은 이어지는 화면에서 마저 업로드됩니다.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
          >
            계속 녹화
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex h-9 items-center rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#EF4444]"
          >
            나가기
          </button>
        </div>
      </div>
    </div>
  );
}
