'use client';
// 완료 웹훅 설정 폼 — react-hook-form + Zod 검증 · isDirty 기반 미저장 변경 추적 · 테스트/재발급/삭제 액션.
import { useEffect, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { AlertCircle, Check, CheckCircle2, Loader2, Send, Trash2 } from 'lucide-react';
import { api } from '@/client/api';
import { FormErrorBanner, FormField, FormNoticeBanner, TextInput } from '@/components/ui/form';
import {
  toUpdateWebhookPayload,
  toWebhookFormValues,
  WEBHOOK_AUTH_HEADER_MAX,
  WEBHOOK_URL_MAX,
  webhookSettingsFormSchema,
  type WebhookSettingsFormValues,
} from '@/shared/schemas/webhook';
import type { WebhookConfigPublic, WebhookDelivery } from '@/shared/types';
import { WebhookSecretBox } from './WebhookSecretBox';

export interface WebhookSettingsFormProps {
  webhook: WebhookConfigPublic | null;
  rotating: boolean;
  testing: boolean;
  deleting: boolean;
  externalError: string | null;
  notice: string | null;
  lastTest: WebhookDelivery | null;
  onSaved: (webhook: WebhookConfigPublic) => void;
  onClearFeedback: () => void;
  onRotateSecret: () => Promise<boolean>;
  onTest: () => Promise<void>;
  onDelete: () => Promise<void>;
  onCopyError: (message: string) => void;
}

function EnabledStatusText({ control }: { control: Control<WebhookSettingsFormValues> }) {
  const enabled = useWatch({ control, name: 'enabled' });
  return (
    <div className="text-xs font-medium text-zinc-200">
      {enabled ? '합치기 완료 시 자동 전송' : '자동 전송 일시 중지'}
    </div>
  );
}

function WebhookSaveButton({
  control,
  isSubmitting,
}: {
  control: Control<WebhookSettingsFormValues>;
  isSubmitting: boolean;
}) {
  const url = useWatch({ control, name: 'url' }) ?? '';
  return (
    <button
      type="submit"
      data-testid="webhook-save"
      disabled={!url.trim() || isSubmitting}
      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
      <span>{isSubmitting ? '저장 중…' : '설정 저장'}</span>
    </button>
  );
}

export function WebhookSettingsForm({
  webhook,
  rotating,
  testing,
  deleting,
  externalError,
  notice,
  lastTest,
  onSaved,
  onClearFeedback,
  onRotateSecret,
  onTest,
  onDelete,
  onCopyError,
}: WebhookSettingsFormProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<WebhookSettingsFormValues>({
    resolver: zodResolver(webhookSettingsFormSchema),
    defaultValues: toWebhookFormValues(webhook),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const clearAuthHeader = useWatch({ control, name: 'clearAuthHeader' });
  const isFirstMount = useRef(true);

  // 서버에서 재발급·삭제 등으로 webhook prop이 갱신될 때 폼 기준값을 동기화해 isDirty를 초기화한다.
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    reset(toWebhookFormValues(webhook));
  }, [webhook, reset]);

  const onSubmit = async (values: WebhookSettingsFormValues) => {
    onClearFeedback();
    clearErrors('root');
    try {
      const res = await api.saveWebhookSettings(toUpdateWebhookPayload(values));
      reset(toWebhookFormValues(res.webhook));
      onSaved(res.webhook);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : '웹훅 설정을 저장하지 못했습니다.',
      });
    }
  };

  const eventsError = errors.onSucceeded?.message ?? errors.onFailed?.message;
  const bannerError = errors.root?.message ?? externalError;

  return (
    <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="mt-5 space-y-4">
      {/* Webhook URL */}
      <FormField htmlFor="webhook-url" label="수신 URL (HTTPS)" error={errors.url?.message}>
        <TextInput
          id="webhook-url"
          data-testid="webhook-url"
          type="url"
          maxLength={WEBHOOK_URL_MAX}
          placeholder="https://your-agent.example.com/webhooks/onair"
          invalid={Boolean(errors.url)}
          className="font-mono text-xs"
          {...register('url')}
        />
      </FormField>

      {/* 활성 여부 + 발송 이벤트 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          className={`rounded-xl border bg-[#0B0B0E] p-3.5 ${
            eventsError ? 'border-red-500/45' : 'border-white/[0.07]'
          }`}
        >
          <div className="mb-2 text-[11px] font-medium text-zinc-400">발송 이벤트</div>
          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                data-testid="webhook-event-succeeded"
                className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-900 accent-white"
                {...register('onSucceeded')}
              />
              <span>합치기 완료</span>
              <code className="font-mono text-[11px] text-zinc-500">assemble.succeeded</code>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                data-testid="webhook-event-failed"
                className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-900 accent-white"
                {...register('onFailed')}
              />
              <span>합치기 실패</span>
              <code className="font-mono text-[11px] text-zinc-500">assemble.failed</code>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                data-testid="webhook-event-transcript"
                className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-900 accent-white"
                {...register('onTranscript')}
              />
              <span>대본·요약 준비</span>
              <code className="font-mono text-[11px] text-zinc-500">transcript.ready</code>
            </label>
          </div>
          {eventsError && (
            <p role="alert" className="mt-2 text-xs text-red-300">
              {eventsError}
            </p>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
          <div className="text-[11px] font-medium text-zinc-400">자동 발송 상태</div>
          <label className="mt-2 flex cursor-pointer items-center justify-between gap-3">
            <div>
              <EnabledStatusText control={control} />
              <div className="mt-0.5 text-[11px] text-zinc-500">
                꺼두어도 결과 페이지에서 수동 전송할 수 있습니다
              </div>
            </div>
            <input
              type="checkbox"
              data-testid="webhook-enabled"
              className="h-4 w-4 shrink-0 rounded border-white/20 bg-zinc-900 accent-emerald-400"
              {...register('enabled')}
            />
          </label>
        </div>
      </div>

      {/* 선택적 Authorization 헤더 */}
      <FormField
        htmlFor="webhook-auth-header"
        label="Authorization 헤더"
        labelHint="(선택 · Bearer 토큰 등)"
        error={errors.authHeaderInput?.message}
        right={
          <>
            {webhook?.hasAuthHeader && !clearAuthHeader && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-zinc-300">
                  설정됨: {webhook.authHeaderHint ?? '••••'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setValue('clearAuthHeader', true, { shouldDirty: true });
                    setValue('authHeaderInput', '', { shouldDirty: true });
                  }}
                  className="text-zinc-400 underline underline-offset-2 hover:text-red-300"
                >
                  헤더 지우기
                </button>
              </div>
            )}
            {clearAuthHeader && (
              <div className="flex items-center gap-2 text-[11px] text-amber-300">
                <span>저장 시 Authorization 헤더가 제거됩니다</span>
                <button
                  type="button"
                  onClick={() => setValue('clearAuthHeader', false, { shouldDirty: true })}
                  className="text-zinc-400 underline underline-offset-2 hover:text-zinc-200"
                >
                  취소
                </button>
              </div>
            )}
          </>
        }
      >
        <TextInput
          id="webhook-auth-header"
          data-testid="webhook-auth-header"
          type="password"
          autoComplete="off"
          disabled={clearAuthHeader}
          maxLength={WEBHOOK_AUTH_HEADER_MAX}
          placeholder={
            webhook?.hasAuthHeader && !clearAuthHeader
              ? '비워 두면 기존 Authorization 헤더를 유지합니다'
              : 'Bearer your-agent-token'
          }
          invalid={Boolean(errors.authHeaderInput)}
          className="font-mono text-xs"
          {...register('authHeaderInput')}
        />
      </FormField>

      {/* HMAC 서명 시크릿 (저장 후 표시) */}
      {webhook && (
        <WebhookSecretBox
          signingSecret={webhook.signingSecret}
          rotating={rotating}
          onRotate={onRotateSecret}
          onCopyError={onCopyError}
        />
      )}

      {/* 액션 버튼 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <WebhookSaveButton control={control} isSubmitting={isSubmitting} />

          {webhook && (
            <button
              type="button"
              data-testid="webhook-test"
              disabled={testing || isDirty}
              title={isDirty ? '변경 사항을 먼저 저장해 주세요' : '샘플 페이로드를 즉시 발송합니다'}
              onClick={() => void onTest()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.2] hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>{testing ? '발송 중…' : '테스트 발송'}</span>
            </button>
          )}
        </div>

        {webhook && (
          <button
            type="button"
            data-testid="webhook-delete"
            disabled={deleting}
            onClick={() => void onDelete()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-transparent px-3 text-xs font-medium text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-45"
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            <span>삭제</span>
          </button>
        )}
      </div>

      <FormErrorBanner message={bannerError} className="px-3 py-2" />
      <FormNoticeBanner message={notice} className="px-3 py-2" />

      {lastTest && (
        <div
          data-testid="webhook-test-result"
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            lastTest.state === 'succeeded'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/25 bg-red-500/10 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {lastTest.state === 'succeeded' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
            )}
            <span>
              {lastTest.state === 'succeeded'
                ? `테스트 발송 성공 (HTTP ${lastTest.httpStatus})`
                : `테스트 발송 실패${lastTest.httpStatus ? ` (HTTP ${lastTest.httpStatus})` : ''}: ${lastTest.error ?? '알 수 없는 오류'}`}
            </span>
          </div>
          {lastTest.responseSnippet && (
            <div className="mt-1.5 truncate font-mono text-[11px] opacity-80">응답: {lastTest.responseSnippet}</div>
          )}
        </div>
      )}
    </form>
  );
}
