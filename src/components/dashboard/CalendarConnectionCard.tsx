'use client';
// 진행자 대시보드 Google 캘린더 연결 카드 — 연결(추가 동의) · 연결된 계정 · 연결 끊기. 쓸 수 없는 계정에는 보이지 않는다.
// OAuth 콜백이 /dashboard/settings?calendar=<결과>#calendar로 돌려보내면 결과 문구를 한 번 보여 주고 주소에서 지운다.
import { useEffect, useState } from 'react';
import { CalendarCheck, Loader2, Unlink } from 'lucide-react';
import { api } from '@/client/api';
import { pick, useEnglish } from '@/client/display-lang';
import { FormErrorBanner, FormNoticeBanner } from '@/components/ui/form';
import { formatShortDate } from '@/shared/date';
import type { CalendarConnectionResponse } from '@/shared/types';

const RESULT_MESSAGES: Record<string, { ok: boolean; ko: string; en: string }> = {
  connected: {
    ok: true,
    ko: 'Google 캘린더를 연결했어요. 회차의 "캘린더" 버튼에서 바로 넣을 수 있어요.',
    en: 'Google Calendar connected. Use the "Calendar" button on a session to add it.',
  },
  cancelled: { ok: false, ko: 'Google 캘린더 연결을 취소했어요.', en: 'Google Calendar connection was cancelled.' },
  scope_missing: {
    ok: false,
    ko: '동의 화면에서 캘린더 항목이 체크되지 않았어요. 다시 연결하고 캘린더 항목을 체크해 주세요.',
    en: 'Calendar access was not granted. Connect again and allow calendar access.',
  },
  account_mismatch: { ok: false, ko: '로그인한 계정과 같은 Google 계정으로 연결해 주세요.', en: 'Connect the same Google account you signed in with.' },
  failed: { ok: false, ko: 'Google 캘린더를 연결하지 못했어요. 다시 시도해 주세요.', en: 'Could not connect Google Calendar. Please try again.' },
};

export function CalendarConnectionCard(): React.ReactNode {
  const english = useEnglish();
  const L = pick(english);
  const [state, setState] = useState<CalendarConnectionResponse | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api.calendarConnection().then(setState, () => setState(null));
    const url = new URL(location.href);
    const result = url.searchParams.get('calendar');
    if (result) {
      setResult(result);
      url.searchParams.delete('calendar');
      history.replaceState(null, '', url.toString());
    }
  }, []);

  // 언어가 정해진 뒤 결과 문구를 고른다
  const resultMessage = result ? (RESULT_MESSAGES[result] ?? RESULT_MESSAGES.failed) : null;
  const shownNotice = notice ?? (resultMessage?.ok ? L(resultMessage.ko, resultMessage.en) : null);
  const shownError = error ?? (resultMessage && !resultMessage.ok ? L(resultMessage.ko, resultMessage.en) : null);

  if (!state?.available) return null;

  const disconnect = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      setState(await api.disconnectCalendar());
      setNotice(L('연결을 끊었어요. Google 쪽 권한도 함께 거뒀어요.', 'Disconnected. Access was also revoked on Google.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : L('연결을 끊지 못했어요.', 'Could not disconnect.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="calendar" className="mt-10 scroll-mt-20" data-testid="calendar-connection">
      <div className="mb-3 flex items-center gap-2">
        <CalendarCheck className="h-4 w-4 text-zinc-300" />
        <h2 className="text-sm font-semibold text-zinc-200">{L('Google 캘린더', 'Google Calendar')}</h2>
      </div>
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-zinc-400">
            {state.connected ? (
              <>
                <span className="font-medium text-zinc-100">{state.googleEmail}</span>
                {english
                  ? ` calendar connected${state.connectedAtMs ? ` on ${formatShortDate(state.connectedAtMs)}` : ''}. OnAir adds session events to your calendar and, if you choose, sends Google invites to guests. It only creates and updates events on calendars you own.`
                  : ` 캘린더에 연결됨${state.connectedAtMs ? ` · ${formatShortDate(state.connectedAtMs)} 연결` : ''}. 회차 일정을 바로 넣고, 원하면 게스트에게 Google 초대 메일을 보냅니다. 내 캘린더의 일정만 만들고 고칩니다.`}
              </>
            ) : (
              L(
                '연결하면 회차 일정을 내 Google 캘린더에 바로 넣고, 원하면 게스트에게 Google 초대 메일을 보냅니다. 로그인과 별도로 캘린더 일정 권한만 추가로 받습니다.',
                'Connect to add session events directly to your Google Calendar and, if you choose, send Google invites to guests. Calendar access is requested separately from sign-in.',
              )
            )}
          </p>
          {state.connected ? (
            <button
              type="button"
              data-testid="calendar-disconnect"
              disabled={busy}
              onClick={() => void disconnect()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] disabled:opacity-45"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
              <span>{L('연결 끊기', 'Disconnect')}</span>
            </button>
          ) : (
            <a
              href={english ? '/api/calendar/connect?hl=en' : '/api/calendar/connect'}
              data-testid="calendar-connect"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              <span>{L('Google 캘린더 연결', 'Connect Google Calendar')}</span>
            </a>
          )}
        </div>
        <FormErrorBanner message={shownError} className="mt-3 px-3 py-2" />
        <FormNoticeBanner message={shownNotice} className="mt-3 px-3 py-2" />
      </div>
    </section>
  );
}
