'use client';
// 진행자 대시보드 웹훅 설정 카드 — URL·이벤트·HMAC 시크릿·선택적 Authorization 헤더·테스트 발송·최근 전송 기록.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
import { api } from '@/client/api';
import type {
  WebhookConfigPublic,
  WebhookDelivery,
  WebhookEvent,
  WebhookSubscribableEvent,
} from '@/shared/types';

const EVENT_LABELS: Record<WebhookEvent, string> = {
  'assemble.succeeded': '합치기 완료',
  'assemble.failed': '합치기 실패',
  'webhook.test': '테스트',
};

function formatTime(ms: number): string {
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

const PAYLOAD_SAMPLE = `{
  "version": 1,
  "event": "assemble.succeeded",
  "deliveryId": "whd_...",
  "episode": { "id": "261201-k3f9", "name": "EP03 · AI 커닝페이퍼" },
  "take": { "id": "t01", "startAtMs": 1733056000000, "stoppedAtMs": 1733059600000 },
  "job": { "id": "j_...", "state": "succeeded", "generation": 1 },
  "result": {
    "resultPageUrl": "https://podroom.now/261201-k3f9/result",
    "retentionDays": 14,
    "downloadExpiresAtMs": 1733146400000,
    "totalBytes": 7123456789,
    "manifest": { "version": 1, "participants": [ ... ] },
    "files": [
      { "path": "manifest.json", "size": 1234, "sha256": "...", "downloadUrl": "https://..." },
      { "path": "진행자/mic.wav", "size": 350000000, "sha256": "...", "downloadUrl": "https://..." }
    ]
  }
}`;

const VERIFY_SAMPLE = `// Node.js 서명 검증 예시
import crypto from 'node:crypto';
const ts = req.headers['x-podroom-timestamp'];
const sig = req.headers['x-podroom-signature']; // "sha256=..."
const expected = 'sha256=' + crypto.createHmac('sha256', SECRET).update(\`\${ts}.\${rawBody}\`).digest('hex');
const valid = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));`;

export function WebhookSettingsCard(): React.ReactNode {
  const [loading, setLoading] = useState(true);
  const [webhook, setWebhook] = useState<WebhookConfigPublic | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);

  const [url, setUrl] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [onSucceeded, setOnSucceeded] = useState(true);
  const [onFailed, setOnFailed] = useState(false);
  const [authHeaderInput, setAuthHeaderInput] = useState('');
  const [clearAuthHeader, setClearAuthHeader] = useState(false);

  const [showSecret, setShowSecret] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastTest, setLastTest] = useState<WebhookDelivery | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyConfig = useCallback((cfg: WebhookConfigPublic | null) => {
    setWebhook(cfg);
    if (cfg) {
      setUrl(cfg.url);
      setEnabled(cfg.enabled);
      setOnSucceeded(cfg.events.includes('assemble.succeeded'));
      setOnFailed(cfg.events.includes('assemble.failed'));
    } else {
      setUrl('');
      setEnabled(true);
      setOnSucceeded(true);
      setOnFailed(false);
    }
    setAuthHeaderInput('');
    setClearAuthHeader(false);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.webhookSettings();
      applyConfig(res.webhook);
      setDeliveries(res.recentDeliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : '웹훅 설정을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    void load();
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, [load]);

  const buildSelectedEvents = (): WebhookSubscribableEvent[] => {
    const out: WebhookSubscribableEvent[] = [];
    if (onSucceeded) out.push('assemble.succeeded');
    if (onFailed) out.push('assemble.failed');
    return out;
  };

  const hasUnsavedChanges =
    webhook === null
      ? url.trim().length > 0 || authHeaderInput.trim().length > 0
      : url.trim() !== webhook.url ||
        enabled !== webhook.enabled ||
        onSucceeded !== webhook.events.includes('assemble.succeeded') ||
        onFailed !== webhook.events.includes('assemble.failed') ||
        authHeaderInput.trim().length > 0 ||
        clearAuthHeader;

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    const events = buildSelectedEvents();
    if (events.length === 0) {
      setError('최소 1개 이상의 이벤트를 선택해 주세요.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const authHeader = clearAuthHeader
        ? ''
        : authHeaderInput.trim()
          ? authHeaderInput.trim()
          : undefined;
      const res = await api.saveWebhookSettings({
        url: url.trim(),
        enabled,
        events,
        ...(authHeader !== undefined ? { authHeader } : {}),
      });
      applyConfig(res.webhook);
      setNotice('웹훅 설정을 저장했습니다.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '웹훅 설정을 저장하지 못했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleRotateSecret = async () => {
    if (!webhook || rotating) return;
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
      applyConfig(res.webhook);
      setShowSecret(true);
      setNotice('서명 시크릿을 새로 발급했습니다. 수신 서버의 검증 키도 함께 교체해 주세요.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '시크릿을 재발급하지 못했습니다.');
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
      applyConfig(null);
      setNotice('웹훅 설정을 삭제했습니다.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '웹훅 설정을 삭제하지 못했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  const copySecret = async () => {
    if (!webhook) return;
    try {
      await navigator.clipboard.writeText(webhook.signingSecret);
      setCopiedSecret(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      setError('시크릿을 복사하지 못했습니다.');
    }
  };

  const statusBadge = webhook
    ? webhook.enabled
      ? { label: '연결됨', cls: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300', dot: 'bg-emerald-400' }
      : { label: '일시 중지', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300', dot: 'bg-amber-400' }
    : { label: '미설정', cls: 'border-white/[0.08] bg-white/[0.04] text-zinc-400', dot: 'bg-zinc-500' };

  return (
    <section id="webhook" className="mt-10 scroll-mt-20">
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
          <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
            {/* Webhook URL */}
            <div>
              <label htmlFor="webhook-url" className="mb-1.5 block text-xs font-medium text-zinc-300">
                수신 URL (HTTPS)
              </label>
              <input
                id="webhook-url"
                data-testid="webhook-url"
                type="url"
                placeholder="https://your-agent.example.com/webhooks/podroom"
                value={url}
                maxLength={2048}
                onChange={(e) => setUrl(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15"
              />
            </div>

            {/* 활성 여부 + 발송 이벤트 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <div className="mb-2 text-[11px] font-medium text-zinc-400">발송 이벤트</div>
                <div className="space-y-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
                    <input
                      type="checkbox"
                      data-testid="webhook-event-succeeded"
                      checked={onSucceeded}
                      onChange={(e) => setOnSucceeded(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-900 accent-white"
                    />
                    <span>합치기 완료</span>
                    <code className="font-mono text-[11px] text-zinc-500">assemble.succeeded</code>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
                    <input
                      type="checkbox"
                      data-testid="webhook-event-failed"
                      checked={onFailed}
                      onChange={(e) => setOnFailed(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-900 accent-white"
                    />
                    <span>합치기 실패</span>
                    <code className="font-mono text-[11px] text-zinc-500">assemble.failed</code>
                  </label>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <div className="text-[11px] font-medium text-zinc-400">자동 발송 상태</div>
                <label className="mt-2 flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-zinc-200">
                      {enabled ? '합치기 완료 시 자동 전송' : '자동 전송 일시 중지'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      꺼두어도 결과 페이지에서 수동 전송할 수 있습니다
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="webhook-enabled"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-white/20 bg-zinc-900 accent-emerald-400"
                  />
                </label>
              </div>
            </div>

            {/* 선택적 Authorization 헤더 */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="webhook-auth-header" className="text-xs font-medium text-zinc-300">
                  Authorization 헤더 <span className="font-normal text-zinc-500">(선택 · Bearer 토큰 등)</span>
                </label>
                {webhook?.hasAuthHeader && !clearAuthHeader && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-zinc-300">
                      설정됨: {webhook.authHeaderHint ?? '••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setClearAuthHeader(true);
                        setAuthHeaderInput('');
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
                      onClick={() => setClearAuthHeader(false)}
                      className="text-zinc-400 underline underline-offset-2 hover:text-zinc-200"
                    >
                      취소
                    </button>
                  </div>
                )}
              </div>
              <input
                id="webhook-auth-header"
                data-testid="webhook-auth-header"
                type="password"
                autoComplete="off"
                placeholder={
                  webhook?.hasAuthHeader && !clearAuthHeader
                    ? '비워 두면 기존 Authorization 헤더를 유지합니다'
                    : 'Bearer your-agent-token'
                }
                value={authHeaderInput}
                disabled={clearAuthHeader}
                maxLength={1024}
                onChange={(e) => setAuthHeaderInput(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/[0.18] focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:opacity-45"
              />
            </div>

            {/* HMAC 서명 시크릿 (저장 후 표시) */}
            {webhook && (
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
                    <span>HMAC 서명 시크릿</span>
                    <code className="font-mono text-[11px] text-zinc-500">X-PodRoom-Signature</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRotateSecret()}
                    disabled={rotating}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 text-[11px] font-medium text-zinc-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.07] hover:text-zinc-200 disabled:opacity-45"
                  >
                    <RefreshCw className={`h-3 w-3 ${rotating ? 'animate-spin' : ''}`} />
                    <span>재발급</span>
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <code
                    data-testid="webhook-secret"
                    className="min-w-0 flex-1 truncate rounded-lg border border-white/[0.07] bg-[#141418] px-3 py-1.5 font-mono text-xs text-zinc-200 select-all"
                  >
                    {showSecret ? webhook.signingSecret : 'whsec_••••••••••••••••••••••••••••••••'}
                  </code>
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    aria-label={showSecret ? '시크릿 숨기기' : '시크릿 보기'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.08]"
                  >
                    {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copySecret()}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                      copiedSecret
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/[0.09] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
                    }`}
                  >
                    {copiedSecret ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedSecret ? '복사됨' : '복사'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 액션 버튼 바 */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  data-testid="webhook-save"
                  disabled={!url.trim() || saving}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span>{saving ? '저장 중…' : '설정 저장'}</span>
                </button>

                {webhook && (
                  <button
                    type="button"
                    data-testid="webhook-test"
                    disabled={testing || hasUnsavedChanges}
                    title={hasUnsavedChanges ? '변경 사항을 먼저 저장해 주세요' : '샘플 페이로드를 즉시 발송합니다'}
                    onClick={() => void handleTest()}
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
                  onClick={() => void handleDelete()}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-transparent px-3 text-xs font-medium text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-45"
                >
                  {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  <span>삭제</span>
                </button>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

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
                  <div className="mt-1.5 truncate font-mono text-[11px] opacity-80">
                    응답: {lastTest.responseSnippet}
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        {/* 최근 전송 기록 */}
        {deliveries.length > 0 && (
          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <div className="mb-2 text-xs font-medium text-zinc-400">최근 전송 기록</div>
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
              {deliveries.slice(0, 5).map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                        d.state === 'succeeded'
                          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                          : 'border-red-500/25 bg-red-500/10 text-red-300'
                      }`}
                    >
                      {d.state === 'succeeded' ? `HTTP ${d.httpStatus ?? 200}` : d.httpStatus ? `HTTP ${d.httpStatus}` : '실패'}
                    </span>
                    <span className="font-medium text-zinc-200">{EVENT_LABELS[d.event]}</span>
                    {d.episodeId && (
                      <span className="truncate font-mono text-[11px] text-zinc-500">
                        {d.episodeId}
                        {d.takeId ? `/${d.takeId}` : ''}
                      </span>
                    )}
                    {d.state === 'failed' && d.error && (
                      <span className="truncate text-[11px] text-red-300/80">{d.error}</span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                    {formatTime(d.createdAtMs)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 페이로드 & 서명 검증 가이드 */}
        <details className="mt-4 rounded-xl border border-white/[0.07] bg-[#0B0B0E] px-3.5 py-2.5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-zinc-400 hover:text-zinc-200">
            <Code2 className="h-3.5 w-3.5 text-zinc-500" />
            <span>전송 헤더 · 페이로드 구조 · 서명 검증 예시 보기</span>
          </summary>
          <div className="mt-3 space-y-3 text-[11px] text-zinc-400">
            <div>
              <div className="mb-1 font-medium text-zinc-300">전송 헤더</div>
              <ul className="space-y-0.5 font-mono text-zinc-400">
                <li>X-PodRoom-Event: assemble.succeeded | assemble.failed | webhook.test</li>
                <li>X-PodRoom-Delivery: whd_... (중복 수신 방지용 고유 ID)</li>
                <li>X-PodRoom-Timestamp: &lt;unix-seconds&gt;</li>
                <li>X-PodRoom-Signature: sha256=&lt;HMAC-SHA256(secret, &quot;timestamp.rawBody&quot;)&gt;</li>
                <li>Authorization: (설정한 경우에만 포함)</li>
              </ul>
            </div>
            <div>
              <div className="mb-1 font-medium text-zinc-300">assemble.succeeded 페이로드</div>
              <pre className="overflow-x-auto rounded-lg border border-white/[0.06] bg-[#141418] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {PAYLOAD_SAMPLE}
              </pre>
            </div>
            <div>
              <div className="mb-1 font-medium text-zinc-300">서명 검증</div>
              <pre className="overflow-x-auto rounded-lg border border-white/[0.06] bg-[#141418] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {VERIFY_SAMPLE}
              </pre>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
