'use client';
// 오픈베타 신청 입력 폼 — react-hook-form + 공유 Zod 스키마 + 격리된 글자수/제출 버튼 구독.
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { ArrowRight, Loader2 } from 'lucide-react';
import { api } from '@/client/api';
import {
  FieldCharCount,
  FormErrorBanner,
  FormField,
  SelectInput,
  Textarea,
  TextInput,
} from '@/components/ui/form';
import {
  BETA_CHANNEL_NAME_MAX,
  BETA_FREQUENCY_OPTIONS,
  BETA_NOTE_MAX,
  BETA_PEOPLE_OPTIONS,
  betaApplyFormSchema,
  type BetaApplyFormValues,
} from '@/shared/schemas/beta';
import type { BetaApplication } from '@/shared/types';

export interface BetaApplyFormProps {
  onSubmitted: (application: BetaApplication) => void;
}

function BetaSubmitButton({
  control,
  isSubmitting,
}: {
  control: Control<BetaApplyFormValues>;
  isSubmitting: boolean;
}) {
  const channelName = useWatch({ control, name: 'channelName' }) ?? '';
  return (
    <button
      type="submit"
      data-testid="beta-submit"
      disabled={!channelName.trim() || isSubmitting}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.2)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
    >
      {isSubmitting ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>제출하는 중…</span>
        </>
      ) : (
        <>
          <span>베타 신청 제출</span>
          <ArrowRight className="h-4 w-4" />
        </>
      )}
    </button>
  );
}

export function BetaApplyForm({ onSubmitted }: BetaApplyFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<BetaApplyFormValues>({
    resolver: zodResolver(betaApplyFormSchema),
    defaultValues: {
      channelName: '',
      peopleCount: 3,
      frequency: BETA_FREQUENCY_OPTIONS[0],
      note: '',
      website: '',
    },
    mode: 'onTouched',
    reValidateMode: 'onChange',
  });

  const onSubmit = async (values: BetaApplyFormValues) => {
    clearErrors('root');
    try {
      const res = await api.applyBeta({
        channelName: values.channelName,
        peopleCount: values.peopleCount,
        frequency: values.frequency,
        note: values.note || undefined,
        website: values.website,
      });
      onSubmitted(res.application);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : '신청서를 제출하지 못했습니다.',
      });
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-6 py-12">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
          OPEN BETA
        </span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-100">오픈베타 신청</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
          간단한 녹화 정보를 남겨주시면 확인 후 승인해 드립니다. 승인되면 바로 회차를 만들고 게스트를 초대할 수 있습니다.
        </p>
      </div>

      <form
        noValidate
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        className="relative rounded-2xl border border-white/[0.08] bg-[#141418] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.45)] sm:p-7"
      >
        {/* 봇 차단용 숨김 필드 (honeypot) */}
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          autoComplete="off"
          className="sr-only"
          {...register('website')}
        />

        <div className="space-y-5">
          <FormField
            htmlFor="beta-channel"
            label="채널 / 팟캐스트 이름"
            required
            right={<FieldCharCount control={control} name="channelName" max={BETA_CHANNEL_NAME_MAX} />}
            error={errors.channelName?.message}
          >
            <TextInput
              id="beta-channel"
              data-testid="beta-channel"
              type="text"
              maxLength={BETA_CHANNEL_NAME_MAX}
              placeholder="예: 바이브마피아 팟캐스트"
              invalid={Boolean(errors.channelName)}
              className="h-11"
              {...register('channelName')}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField htmlFor="beta-people" label="평균 녹화 인원" error={errors.peopleCount?.message}>
              <SelectInput
                id="beta-people"
                data-testid="beta-people"
                invalid={Boolean(errors.peopleCount)}
                className="h-11"
                {...register('peopleCount', { valueAsNumber: true })}
              >
                {BETA_PEOPLE_OPTIONS.map((count) => (
                  <option key={count} value={count}>
                    {count}명
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField htmlFor="beta-frequency" label="녹화 빈도" error={errors.frequency?.message}>
              <SelectInput
                id="beta-frequency"
                data-testid="beta-frequency"
                invalid={Boolean(errors.frequency)}
                className="h-11"
                {...register('frequency')}
              >
                {BETA_FREQUENCY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>

          <FormField
            htmlFor="beta-note"
            label="메모 / 용도"
            labelHint="(선택)"
            right={<FieldCharCount control={control} name="note" max={BETA_NOTE_MAX} />}
            error={errors.note?.message}
          >
            <Textarea
              id="beta-note"
              data-testid="beta-note"
              rows={3}
              maxLength={BETA_NOTE_MAX}
              placeholder="진행 방식이나 녹화 환경, 기대하는 점 등을 자유롭게 적어 주세요."
              invalid={Boolean(errors.note)}
              {...register('note')}
            />
          </FormField>

          <FormErrorBanner message={errors.root?.message} />

          <BetaSubmitButton control={control} isSubmitting={isSubmitting} />
        </div>
      </form>
    </main>
  );
}
