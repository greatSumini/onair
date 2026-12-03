'use client';
// 진행자 대시보드 API 키 카드 — 개인 API 키 발급(원문은 한 번만 표시) · 목록 · 폐기, MCP·CLI 연결 명령 안내.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Copy, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react';
import { api } from '@/client/api';
import { FormErrorBanner, FormNoticeBanner, TextInput } from '@/components/ui/form';
import { formatFullDateTime, formatRelativeTime, formatShortDate, toIsoString } from '@/shared/date';
import { API_KEY_NAME_MAX, createApiKeySchema } from '@/shared/schemas/api-key';
import type { ApiKeyInfo } from '@/shared/types';

export function ApiKeysCard(): React.ReactNode {
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<ApiKeyInfo[]>([]);
  const [maxKeys, setMaxKeys] = useState(5);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ id: string; rawKey: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [origin, setOrigin] = useState('https://onair.so');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.listApiKeys();
      setKeys(res.keys);
      setMaxKeys(res.maxKeys);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'API 키 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrigin(location.origin);
    void load();
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, [load]);

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(null), 1800);
    } catch {
      setError('복사하지 못했습니다. 직접 선택해 복사해 주세요.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setError(null);
    setNotice(null);
    const parsed = createApiKeySchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '키 이름을 확인해 주세요.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createApiKey({ name: parsed.data.name });
      setKeys((prev) => [res.key, ...prev]);
      setFresh({ id: res.key.id, rawKey: res.rawKey });
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'API 키를 만들지 못했습니다.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (key: ApiKeyInfo) => {
    if (revokingId) return;
    setRevokingId(key.id);
    setError(null);
    setNotice(null);
    try {
      await api.revokeApiKey(key.id);
      setKeys((prev) => prev.filter((k) => k.id !== key.id));
      setFresh((prev) => (prev?.id === key.id ? null : prev));
      setNotice(`"${key.name}" 키를 폐기했습니다. 이 키를 쓰던 MCP·CLI·스크립트는 더 이상 동작하지 않습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'API 키를 폐기하지 못했습니다.');
    } finally {
      setRevokingId(null);
      setConfirmId(null);
    }
  };

  const limitReached = keys.length >= maxKeys;
  const keyForSnippet = fresh?.rawKey ?? '<API 키>';
  const mcpCommand = `claude mcp add --transport http onair ${origin}/api/mcp --header "Authorization: Bearer ${keyForSnippet}"`;
  const cliCommand = `onair login --key ${keyForSnippet}`;

  const copyButton = (id: string, text: string, label = '복사') => (
    <button
      type="button"
      onClick={() => void copy(id, text)}
      className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
        copied === id
          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
          : 'border-white/[0.09] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
      }`}
    >
      {copied === id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      <span>{copied === id ? '복사됨' : label}</span>
    </button>
  );

  return (
    <section id="api-keys" className="ph-no-capture mt-10 scroll-mt-20" data-clarity-mask="true">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-zinc-300" />
          <h2 className="text-sm font-semibold text-zinc-200">API 키 (API · MCP · CLI)</h2>
          {!loading && (
            <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
              {keys.length}/{maxKeys}
            </span>
          )}
        </div>
        <a
          href="/docs"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>사용법 문서</span>
        </a>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]">
        <p className="text-xs leading-relaxed text-zinc-400">
          Claude Code 같은 AI 에이전트(MCP), 터미널(CLI), 직접 만든 스크립트(API)에서 회차 만들기 · 게스트 링크 ·
          결과물 합치기 · 다운로드를 할 수 있습니다. 키는{' '}
          <strong className="font-medium text-zinc-200">녹화 원본을 내려받을 수 있는 권한</strong>이니 비밀번호처럼
          다루고, 새어 나갔으면 바로 폐기해 주세요.
        </p>

        <form onSubmit={(e) => void handleCreate(e)} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={API_KEY_NAME_MAX}
            placeholder="키 이름 (예: 내 맥북 Claude Code)"
            aria-label="API 키 이름"
            data-testid="api-key-name"
            disabled={limitReached}
            className="sm:flex-1"
          />
          <button
            type="submit"
            data-testid="create-api-key"
            disabled={!name.trim() || creating || limitReached}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-sm font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>{creating ? '만드는 중…' : '키 만들기'}</span>
          </button>
        </form>
        {limitReached && (
          <p className="mt-2 text-[11px] text-amber-300">키는 최대 {maxKeys}개입니다. 안 쓰는 키를 폐기하면 새로 만들 수 있습니다.</p>
        )}
        <FormErrorBanner message={error} className="mt-3 px-3 py-2" />
        <FormNoticeBanner message={notice} className="mt-3 px-3 py-2" />

        {fresh && (
          <div data-testid="api-key-fresh" className="mt-4 rounded-xl border border-emerald-500/25 bg-[#111614] p-4">
            <div className="text-xs font-medium text-emerald-300">
              새 키가 만들어졌습니다. 이 화면을 벗어나면 다시 볼 수 없으니 지금 복사해 두세요.
            </div>
            <div className="mt-2 flex items-center gap-2">
              <code
                data-testid="api-key-raw"
                className="min-w-0 flex-1 truncate rounded-lg border border-white/[0.07] bg-[#09090B] px-3 py-1.5 font-mono text-xs text-zinc-100 select-all"
              >
                {fresh.rawKey}
              </code>
              {copyButton('raw', fresh.rawKey, '키 복사')}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {[
            { id: 'mcp', label: 'Claude Code에 MCP로 연결', command: mcpCommand },
            { id: 'cli', label: '터미널 CLI (설치 방법은 사용법 문서 3번)', command: cliCommand },
          ].map((row) => (
            <div key={row.id} className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3">
              <div className="mb-1.5 text-[11px] font-medium text-zinc-400">{row.label}</div>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#141418] px-3 py-1.5 font-mono text-[11px] whitespace-nowrap text-zinc-300">
                  {fresh ? row.command.replace(fresh.rawKey, `${fresh.rawKey.slice(0, 8)}…`) : row.command}
                </code>
                {copyButton(row.id, row.command)}
              </div>
            </div>
          ))}
          {!fresh && (
            <p className="text-[11px] text-zinc-500">키를 만들면 위 명령에 키가 채워진 채로 복사됩니다.</p>
          )}
        </div>

        <div className="mt-5 border-t border-white/[0.07] pt-4">
          <div className="mb-2 text-xs font-medium text-zinc-400">내 키</div>
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>불러오는 중…</span>
            </div>
          ) : keys.length === 0 ? (
            <p className="text-xs text-zinc-500">아직 만든 키가 없습니다.</p>
          ) : (
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
              {keys.map((key) => (
                <div
                  key={key.id}
                  data-testid={`api-key-row-${key.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-zinc-100">{key.name}</span>
                      <code className="font-mono text-[11px] text-zinc-500">{key.keyHint}</code>
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      <time dateTime={toIsoString(key.createdAtMs)} title={formatFullDateTime(key.createdAtMs)}>
                        {formatShortDate(key.createdAtMs)} 발급
                      </time>
                      <span className="mx-1.5 text-zinc-700">·</span>
                      {key.lastUsedAtMs ? (
                        <time dateTime={toIsoString(key.lastUsedAtMs)} title={formatFullDateTime(key.lastUsedAtMs)}>
                          마지막 사용 {formatRelativeTime(key.lastUsedAtMs)}
                        </time>
                      ) : (
                        <span>아직 사용 안 함</span>
                      )}
                    </div>
                  </div>
                  {confirmId === key.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        disabled={revokingId === key.id}
                        className="inline-flex h-8 items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-45"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        data-testid={`confirm-revoke-${key.id}`}
                        onClick={() => void handleRevoke(key)}
                        disabled={revokingId === key.id}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/15 px-2.5 text-[11px] font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-45"
                      >
                        {revokingId === key.id && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>폐기 확정</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid={`revoke-${key.id}`}
                      onClick={() => setConfirmId(key.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.08] bg-transparent px-2.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-200"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>폐기</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
