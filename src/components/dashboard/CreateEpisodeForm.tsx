'use client';
// 대시보드 새 회차 생성 폼 — react-hook-form + 공유 Zod 스키마.
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { Loader2, Plus } from 'lucide-react';
import { ApiCallError, api } from '@/client/api';
import { FormErrorBanner, TextInput } from '@/components/ui/form';
import {
  createEpisodeSchema,
  EPISODE_NAME_MAX,
  type CreateEpisodeFormValues,
} from '@/shared/schemas/episode';
import type { EpisodeWithLinks } from '@/shared/types';

export interface CreateEpisodeFormProps {
  onCreated: (episode: EpisodeWithLinks) => void;
  onUnauthorized: () => void;
  /** 폼 바깥 틀 (모달 안에서는 테두리 없이 쓴다) */
  className?: string;
  autoFocus?: boolean;
}

function CreateEpisodeSubmitButton({
  control,
  isSubmitting,
}: {
  control: Control<CreateEpisodeFormValues>;
  isSubmitting: boolean;
}) {
  const name = useWatch({ control, name: 'name' }) ?? '';
  return (
    <button
      type="submit"
      data-testid="create-episode"
      disabled={!name.trim() || isSubmitting}
      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.2)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-35"
    >
      {isSubmitting ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>만드는 중…</span>
        </>
      ) : (
        <>
          <Plus className="h-4 w-4" />
          <span>회차 만들기</span>
        </>
      )}
    </button>
  );
}

const CARD_CLASS = 'rounded-2xl border border-white/[0.08] bg-[#141418] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]';

export function CreateEpisodeForm({ onCreated, onUnauthorized, className = CARD_CLASS, autoFocus }: CreateEpisodeFormProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<CreateEpisodeFormValues>({
    resolver: zodResolver(createEpisodeSchema),
    defaultValues: { name: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const onSubmit = async (values: CreateEpisodeFormValues) => {
    clearErrors('root');
    try {
      const res = await api.createEpisode({ name: values.name });
      reset();
      onCreated(res);
    } catch (err) {
      if (err instanceof ApiCallError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError('root', {
        message: err instanceof Error ? err.message : '알 수 없는 오류가 났습니다.',
      });
    }
  };

  const errorMessage = errors.name?.message ?? errors.root?.message;

  return (
    <form
      noValidate
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className={className}
    >
      <label htmlFor="episode-name" className="mb-2 block text-xs font-medium text-zinc-300">
        회차 이름
      </label>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <TextInput
          id="episode-name"
          data-testid="episode-name"
          placeholder="EP03 · AI 커닝페이퍼 (조명근)"
          maxLength={EPISODE_NAME_MAX}
          autoFocus={autoFocus}
          invalid={Boolean(errors.name)}
          className="h-11 min-w-0 flex-1"
          {...register('name')}
        />
        <CreateEpisodeSubmitButton control={control} isSubmitting={isSubmitting} />
      </div>
      <FormErrorBanner message={errorMessage} className="mt-3 px-3 py-2" />
    </form>
  );
}
