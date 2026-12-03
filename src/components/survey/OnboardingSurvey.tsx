'use client';
// 가입 직후 한 번 보이는 온보딩 설문(대시보드 앞). 1~4번을 고르면 시작할 수 있고, 5~6번은 선택.
// 건너뛰기는 왼쪽 아래에 작게 둔다 — 건너뛴 것도 기록해 다시 묻지 않는다.
import { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { api } from '@/client/api';
import { FormErrorBanner, TextInput } from '@/components/ui/form';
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
import { ChoiceChips, SurveyQuestion } from './ChoiceChips';

const single = (value: string | undefined) => (value ? [value] : []);

export function OnboardingSurvey({ userName, onDone }: { userName: string; onDone: () => void }) {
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

  const toggleTool = (value: string) => {
    if (value === 'none') {
      const next = tools.includes('none') ? [] : ['none'];
      setTools(next);
      if (next.length) setToolsOtherOn(false);
      return;
    }
    setTools((prev) => toggleIn(prev.filter((v) => v !== 'none'), value));
  };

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

  return (
    <main className="flex flex-1 justify-center px-5 py-10 sm:py-14">
      <div className="w-full max-w-[640px]">
        <p className="font-mono text-xs text-zinc-500">시작하기 전에 · 20초면 끝나요</p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100 break-keep">
          {userName}님, 어떻게 쓰실 건가요?
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400 break-keep">
          답해 주시면 OnAir를 더 잘 맞춰 갈게요. 딱 한 번만 물어봐요.
        </p>

        <div className="mt-8 space-y-7 rounded-2xl border border-white/[0.08] bg-[#141418] p-6 sm:p-7">
          <SurveyQuestion index={1} title="주로 어떤 걸 녹화하세요?">
            <ChoiceChips name="주로 녹화하는 것" options={PURPOSE_OPTIONS} selected={single(purpose)} onToggle={setPurpose} />
          </SurveyQuestion>

          <SurveyQuestion index={2} title="녹화한 다음엔 보통 뭘 하세요?" hint="여러 개 골라도 돼요">
            <ChoiceChips
              name="녹화한 뒤 하는 일"
              multiple
              options={AFTER_OPTIONS}
              selected={after}
              onToggle={(v) => setAfter((prev) => toggleIn(prev, v))}
            />
          </SurveyQuestion>

          <SurveyQuestion index={3} title="지금 회의 기록은 뭘로 하세요?" hint="쓰는 걸 모두 골라 주세요">
            <ChoiceChips
              name="회의 기록 도구"
              multiple
              options={[...TOOL_OPTIONS.filter((o) => o.value !== 'none'), { value: '__other', label: '직접 입력' }, TOOL_OPTIONS.at(-1)!]}
              selected={[...tools, ...(toolsOtherOn ? ['__other'] : [])]}
              onToggle={(v) => {
                if (v !== '__other') return toggleTool(v);
                setToolsOtherOn((on) => !on);
                setTools((prev) => prev.filter((t) => t !== 'none'));
              }}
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
          </SurveyQuestion>

          <SurveyQuestion index={4} title="누구와 같이 쓰세요?">
            <ChoiceChips name="이용 환경" options={ORG_OPTIONS} selected={single(org)} onToggle={setOrg} />
          </SurveyQuestion>

          <div className="h-px bg-white/[0.06]" />

          <SurveyQuestion index={5} title="보통 몇 명이서, 얼마나 자주 녹화하세요?" optional>
            <div className="space-y-2.5">
              <ChoiceChips
                name="녹화 인원"
                options={PEOPLE_OPTIONS}
                selected={single(people)}
                onToggle={(v) => setPeople((cur) => toggleOptional(cur, v))}
              />
              <ChoiceChips
                name="녹화 빈도"
                options={FREQUENCY_OPTIONS}
                selected={single(frequency)}
                onToggle={(v) => setFrequency((cur) => toggleOptional(cur, v))}
              />
            </div>
          </SurveyQuestion>

          <SurveyQuestion index={6} title="OnAir는 어떻게 알게 되셨어요?" optional>
            <ChoiceChips
              name="알게 된 경로"
              options={SOURCE_OPTIONS}
              selected={single(source)}
              onToggle={(v) => setSource((cur) => toggleOptional(cur, v))}
            />
          </SurveyQuestion>

          <FormErrorBanner message={error} />
        </div>

        <div className="mt-5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => void send('skip')}
            disabled={busy !== null}
            className="text-xs text-zinc-600 underline-offset-4 transition-colors hover:text-zinc-400 hover:underline disabled:opacity-50"
          >
            {busy === 'skip' ? '넘어가는 중…' : '건너뛰기'}
          </button>
          <button
            type="button"
            onClick={() => void send('submit')}
            disabled={!parsed.success || busy !== null}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
          >
            {busy === 'submit' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>OnAir 시작하기</span>
            {busy !== 'submit' && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </main>
  );
}
