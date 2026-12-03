'use client';
// 첫 합치기 결과가 나온 뒤 결과 화면에 한 번 보이는 가치 설문 카드(Sean Ellis 질문 + 대안 한 줄).
// 닫기(X)는 건너뛰기로 기록해 다시 묻지 않는다.
import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { api } from '@/client/api';
import { FormErrorBanner, TextInput } from '@/components/ui/form';
import { DISAPPOINTMENT_OPTIONS, FREE_TEXT_MAX, valueAnswersSchema } from '@/shared/schemas/survey';
import { ChoiceChips } from './ChoiceChips';

export function ValueSurveyCard({ onDone }: { onDone: () => void }) {
  const [disappointment, setDisappointment] = useState<string>();
  const [alternative, setAlternative] = useState('');
  const [busy, setBusy] = useState<'submit' | 'skip' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thanked, setThanked] = useState(false);

  const parsed = valueAnswersSchema.safeParse({ disappointment, alternative });

  const send = async (mode: 'submit' | 'skip') => {
    if (busy) return;
    if (mode === 'submit' && !parsed.success) return;
    setBusy(mode);
    setError(null);
    try {
      await api.submitSurvey({ kind: 'value', answers: mode === 'skip' || !parsed.success ? null : parsed.data });
      if (mode === 'skip') return onDone();
      setThanked(true);
      setTimeout(onDone, 1600);
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장하지 못했습니다.');
      setBusy(null);
    }
  };

  if (thanked) {
    return (
      <section className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] px-5 py-4 text-sm text-emerald-200">
        <Check className="h-4 w-4" />
        <span>답해 주셔서 고맙습니다.</span>
      </section>
    );
  }

  return (
    <section className="relative rounded-2xl border border-white/[0.1] bg-[#141418] p-5 sm:p-6" aria-label="OnAir 사용 경험 설문">
      <button
        type="button"
        onClick={() => void send('skip')}
        disabled={busy !== null}
        aria-label="닫기"
        className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-300"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="font-mono text-xs text-zinc-500">질문 하나만</p>
      <h2 className="mt-1.5 pr-8 text-[15px] font-semibold tracking-tight text-zinc-100 break-keep">
        OnAir를 더 쓸 수 없게 되면 얼마나 아쉬울까요?
      </h2>
      <div className="mt-4">
        <ChoiceChips
          name="아쉬운 정도"
          options={DISAPPOINTMENT_OPTIONS}
          selected={disappointment ? [disappointment] : []}
          onToggle={setDisappointment}
        />
      </div>
      {disappointment && (
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <TextInput
            value={alternative}
            maxLength={FREE_TEXT_MAX}
            onChange={(e) => setAlternative(e.target.value)}
            placeholder="OnAir가 없다면 대신 무엇을 쓰시겠어요? (선택)"
            aria-label="대신 쓸 도구"
          />
          <button
            type="button"
            onClick={() => void send('submit')}
            disabled={!parsed.success || busy !== null}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-35"
          >
            {busy === 'submit' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>보내기</span>
          </button>
        </div>
      )}
      <FormErrorBanner message={error} className="mt-3" />
    </section>
  );
}
