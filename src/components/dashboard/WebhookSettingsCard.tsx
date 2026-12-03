'use client';
// 진행자 대시보드 웹훅 설정 카드 — 초기 설정 조회 및 폼·전송 기록·가이드 조합.
import { useCallback, useEffect, useState } from 'react';
import { Loader2, Webhook } from 'lucide-react';
import { api } from '@/client/api';
import type { WebhookConfigPublic, WebhookDelivery } from '@/shared/types';
import { WebhookDeliveryList } from './webhook/WebhookDeliveryList';
import { WebhookPayloadGuide } from './webhook/WebhookPayloadGuide';
import { WebhookSettingsForm } from './webhook/WebhookSettingsForm';

export function WebhookSettingsCard(): React.ReactNode {
  const [loading, setLoading] = useState(true);
  const [webhook, setWebhook] = useState<WebhookConfigPublic | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);

  const [rotating, setRotating] = useState(false);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastTest, setLastTest] = useState<WebhookDelivery | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.webhookSettings();
      setWebhook(res.webhook);
      setDeliveries(res.recentDeliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : '웹훅 설정을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const clearFeedback = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  const handleSaved = useCallback((saved: WebhookConfigPublic) => {
    setWebhook(saved);
    setError(null);
    setNotice('웹훅 설정을 저장했습니다.');
  }, []);

  const handleRotateSecret = async (): Promise<boolean> => {
    if (!webhook || rotating) return false;
    setRotating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.saveWebhookSettings({
        url: webhook.url,
        enabled: webhook.enabled,
        events: webhook.events,
        rotateSecret: true,
      });
      setWebhook(res.webhook);
      setNotice('서명 시크릿을 새로 발급했습니다. 수신 서버의 검증 키도 함께 교체해 주세요.');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : '시크릿을 재발급하지 못했습니다.');
      return false;
    } finally {
      setRotating(false);
    }
  };

  const handleTest = async () => {
    if (!webhook || testing) return;
    setTesting(true);
    setError(null);
    setNotice(null);
    setLastTest(null);
    try {
      const res = await api.testWebhook();
      setLastTest(res.delivery);
      setDeliveries((prev) => [res.delivery, ...prev].slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : '테스트 웹훅 전송에 실패했습니다.');
    } finally {
      setTesting(false);
    }
  };

  const handleDelete = async () => {
    if (!webhook || deleting) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    setLastTest(null);
    try {
      await api.deleteWebhookSettings();
      setWebhook(null);
      setNotice('웹훅 설정을 삭제했습니다.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '웹훅 설정을 삭제하지 못했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  const statusBadge = webhook
    ? webhook.enabled
      ? { label: '연결됨', cls: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300', dot: 'bg-emerald-400' }
      : { label: '일시 중지', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300', dot: 'bg-amber-400' }
    : { label: '미설정', cls: 'border-white/[0.08] bg-white/[0.04] text-zinc-400', dot: 'bg-zinc-500' };

  return (
    <section id="webhook" className="ph-no-capture mt-10 scroll-mt-20" data-clarity-mask="true">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Webhook className="h-4 w-4 text-zinc-300" />
          <h2 className="text-sm font-semibold text-zinc-200">완료 웹훅 (AI 에이전트 연동)</h2>
          <span
            data-testid="webhook-status-badge"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadge.cls}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]">
        <p className="text-xs leading-relaxed text-zinc-400">
          결과물 만들기가 끝나면 등록한 URL로 <code className="font-mono text-zinc-300">manifest.json</code>과{' '}
          <strong className="font-medium text-zinc-200">24시간 유효한 파일 다운로드 링크</strong>를 JSON POST로 보냅니다.
          AI 에이전트·n8n·자동화 서버가 별도 로그인 없이 바로 파일을 내려받아 영상 편집을 시작할 수 있습니다.
        </p>

        {loading ? (
          <div className="mt-5 flex items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>웹훅 설정을 불러오는 중…</span>
          </div>
        ) : (
          <WebhookSettingsForm
            webhook={webhook}
            rotating={rotating}
            testing={testing}
            deleting={deleting}
            externalError={error}
            notice={notice}
            lastTest={lastTest}
            onSaved={handleSaved}
            onClearFeedback={clearFeedback}
            onRotateSecret={handleRotateSecret}
            onTest={handleTest}
            onDelete={handleDelete}
            onCopyError={setError}
          />
        )}

        <WebhookDeliveryList deliveries={deliveries} />
        <WebhookPayloadGuide />
      </div>
    </section>
  );
}
