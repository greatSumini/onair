'use client';
// 가입 직후 한 번 보이는 온보딩 설문 — 한 화면에 질문 하나씩.
// 하나만 고르는 질문은 누르면 바로 넘어가고, 여럿 고르는 질문에만 '다음' 버튼을 둔다. 마지막 화면(인원·빈도·경로)은 선택.
// 건너뛰기는 왼쪽 아래에 작게 둔다 — 건너뛴 것도 기록해 다시 묻지 않는다.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { captureEvent } from '@/client/analytics';
import { api } from '@/client/api';
import { FormErrorBanner, TextInput } from '@/components/ui/form';
import { cn } from '@/lib/cn';
import {
  AFTER_OPTIONS,
  FREQUENCY_OPTIONS,
  ORG_OPTIONS,
  OTHER_TEXT_MAX,
  PEOPLE_OPTIONS,
  PURPOSE_OPTIONS,
  SOURCE_OPTIONS,
  TOOL_OPTIONS,
  onboardingAnswersSchema,
} from '@/shared/schemas/survey';
import { ChoiceChips, type ChoiceOption } from './ChoiceChips';

const STEP_COUNT = 5;
const AUTO_ADVANCE_MS = 220;

function OptionList({
  options,
  selected,
  onToggle,
  multiple = false,
  name,
}: {
  options: readonly ChoiceOption[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  multiple?: boolean;
  name: string;
}) {
  return (
    <div role={multiple ? 'group' : 'radiogroup'} aria-label={name} className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={on}
            onClick={() => onToggle(option.value)}
            className={cn(
              'flex min-h-12 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
              on
                ? 'border-white/40 bg-white/[0.1] text-zinc-50'
                : 'border-white/[0.09] bg-white/[0.02] text-zinc-300 hover:border-white/[0.2] hover:bg-white/[0.05]',
            )}
          >
            <span>{option.label}</span>
            {on && <Check className="h-4 w-4 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

export function OnboardingSurvey({ userName, onDone }: { userName: string; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [purpose, setPurpose] = useState<string>();
  const [after, setAfter] = useState<string[]>([]);
  const [tools, setTools] = useState<string[]>([]);
  const [toolsOtherOn, setToolsOtherOn] = useState(false);
  const [toolsOther, setToolsOther] = useState('');
  const [org, setOrg] = useState<string>();
  const [people, setPeople] = useState<string>();
  const [frequency, setFrequency] = useState<string>();
  const [source, setSource] = useState<string>();
  const [busy, setBusy] = useState<'submit' | 'skip' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 단계별 이탈을 보려고 각 질문 화면이 열릴 때 기록한다(PostHog)
  useEffect(() => {
    captureEvent('onboarding_step_viewed', { step: step + 1, step_count: STEP_COUNT });
  }, [step]);

  const answers = {
    purpose,
    after,
    tools,
    toolsOther: toolsOtherOn ? toolsOther : undefined,
    org,
    people,
    frequency,
    source,
  };
  const parsed = onboardingAnswersSchema.safeParse(answers);

  const toggleIn = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  const toggleOptional = (current: string | undefined, value: string) => (current === value ? undefined : value);

  const goTo = (next: number) => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setError(null);
    setStep(next);
  };
  /** 하나만 고르는 질문: 고른 표시를 잠깐 보여 준 뒤 다음 질문으로 */
  const pickAndAdvance = (set: (v: string) => void, value: string) => {
    set(value);
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = setTimeout(() => goTo(step + 1), AUTO_ADVANCE_MS);
  };

  const toggleTool = (value: string) => {
    if (value === '__other') {
      setToolsOtherOn((on) => !on);
      setTools((prev) => prev.filter((t) => t !== 'none'));
      return;
    }
    if (value === 'none') {
      const next = tools.includes('none') ? [] : ['none'];
      setTools(next);
      if (next.length) setToolsOtherOn(false);
      return;
    }
    setTools((prev) => toggleIn(prev.filter((v) => v !== 'none'), value));
  };

  const toolsReady = tools.length > 0 || (toolsOtherOn && toolsOther.trim().length > 0);

  const send = async (mode: 'submit' | 'skip') => {
    if (busy) return;
    if (mode === 'submit' && !parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '빠진 답이 있어요');
      return;
    }
    const body = mode === 'skip' || !parsed.success ? null : parsed.data;
    setBusy(mode);
    setError(null);
    try {
      await api.submitSurvey({ kind: 'onboarding', answers: body });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장하지 못했어요. 다시 눌러 주세요.');
      setBusy(null);
    }
  };

  const steps: { title: string; hint?: string; body: React.ReactNode; next?: React.ReactNode }[] = [
    {
      title: '주로 어떤 걸 녹화하세요?',
      body: (
        <OptionList
          name="주로 녹화하는 것"
          options={PURPOSE_OPTIONS}
          selected={purpose ? [purpose] : []}
          onToggle={(v) => pickAndAdvance(setPurpose, v)}
        />
      ),
    },
    {
      title: '녹화한 다음엔 보통 뭘 하세요?',
      hint: '여러 개 골라도 돼요',
      body: (
        <OptionList
          name="녹화한 뒤 하는 일"
          multiple
          options={AFTER_OPTIONS}
          selected={after}
          onToggle={(v) => setAfter((prev) => toggleIn(prev, v))}
        />
      ),
      next: <NextButton disabled={after.length === 0} onClick={() => goTo(step + 1)} />,
    },
    {
      title: '지금 회의 기록은 뭘로 하세요?',
      hint: '쓰는 걸 모두 골라 주세요',
      body: (
        <div className="space-y-3">
          <OptionList
            name="회의 기록 도구"
            multiple
            options={[
              ...TOOL_OPTIONS.filter((o) => o.value !== 'none'),
              { value: '__other', label: '직접 입력' },
              TOOL_OPTIONS.at(-1)!,
            ]}
            selected={[...tools, ...(toolsOtherOn ? ['__other'] : [])]}
            onToggle={toggleTool}
          />
          {toolsOtherOn && (
            <TextInput
              autoFocus
              value={toolsOther}
              maxLength={OTHER_TEXT_MAX}
              onChange={(e) => setToolsOther(e.target.value)}
              placeholder="도구 이름을 적어 주세요 (예: Otter, tl;dv)"
              aria-label="직접 입력한 회의 기록 도구"
            />
          )}
        </div>
      ),
      next: <NextButton disabled={!toolsReady} onClick={() => goTo(step + 1)} />,
    },
    {
      title: '누구와 같이 쓰세요?',
      body: (
        <OptionList
          name="이용 환경"
          options={ORG_OPTIONS}
          selected={org ? [org] : []}
          onToggle={(v) => pickAndAdvance(setOrg, v)}
        />
      ),
    },
    {
      title: '마지막으로, 조금만 더 알려 주세요',
      hint: '안 골라도 돼요',
      body: (
        <div className="space-y-6">
          <div className="space-y-2.5">
            <p className="text-sm text-zinc-300">보통 몇 명이서, 얼마나 자주 녹화하세요?</p>
            <ChoiceChips
              name="녹화 인원"
              options={PEOPLE_OPTIONS}
              selected={people ? [people] : []}
              onToggle={(v) => setPeople((cur) => toggleOptional(cur, v))}
            />
            <ChoiceChips
              name="녹화 빈도"
              options={FREQUENCY_OPTIONS}
              selected={frequency ? [frequency] : []}
              onToggle={(v) => setFrequency((cur) => toggleOptional(cur, v))}
            />
          </div>
          <div className="space-y-2.5">
            <p className="text-sm text-zinc-300">OnAir는 어떻게 알게 되셨어요?</p>
            <ChoiceChips
              name="알게 된 경로"
              options={SOURCE_OPTIONS}
              selected={source ? [source] : []}
              onToggle={(v) => setSource((cur) => toggleOptional(cur, v))}
            />
          </div>
        </div>
      ),
      next: (
        <button
          type="button"
          onClick={() => void send('submit')}
          disabled={busy !== null}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
        >
          {busy === 'submit' && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>OnAir 시작하기</span>
          {busy !== 'submit' && <ArrowRight className="h-4 w-4" />}
        </button>
      ),
    },
  ];
  const current = steps[step];

  return (
    <main className="flex flex-1 justify-center px-5 py-10 sm:py-16">
      <div className="w-full max-w-[560px]">
        <div className="flex items-center gap-3">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {Array.from({ length: STEP_COUNT }, (_, i) => (
              <span key={i} className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-zinc-200' : 'bg-white/[0.08]')} />
            ))}
          </div>
          <span className="font-mono text-xs tabular-nums text-zinc-500">
            {step + 1}/{STEP_COUNT}
          </span>
        </div>

        {step === 0 && (
          <p className="mt-8 text-sm text-zinc-400 break-keep">
            {userName}님, 반가워요. 어떻게 쓰실지 알려 주시면 OnAir를 더 잘 맞춰 갈게요.
          </p>
        )}
        <h1 className={cn('text-xl font-semibold tracking-tight text-zinc-100 break-keep', step === 0 ? 'mt-2' : 'mt-8')}>
          {current.title}
        </h1>
        {current.hint && <p className="mt-1.5 text-sm text-zinc-500">{current.hint}</p>}

        <div className="mt-6">{current.body}</div>

        <FormErrorBanner message={error} className="mt-4" />

        <div className="mt-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {step > 0 && (
              <button
                type="button"
                onClick={() => goTo(step - 1)}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 transition-colors hover:text-zinc-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>이전</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void send('skip')}
              disabled={busy !== null}
              className="text-xs text-zinc-600 underline-offset-4 transition-colors hover:text-zinc-400 hover:underline disabled:opacity-50"
            >
              {busy === 'skip' ? '넘어가는 중…' : '건너뛰기'}
            </button>
          </div>
          {current.next}
        </div>
      </div>
    </main>
  );
}

function NextButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
    >
      <span>다음</span>
      <ArrowRight className="h-4 w-4" />
    </button>
  );
}
