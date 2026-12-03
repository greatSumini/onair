'use client';
// 회차를 캘린더에 넣는 모달 — 시작 시각·길이를 고르면 Google Calendar 작성 화면을 열거나 .ics(Apple·Outlook)를 내려받는다.
// Google 캘린더를 연결해 둔 진행자는 '내 캘린더에 바로 넣기'로 저장까지 끝내고, 원하면 게스트에게 Google 초대 메일을 보낸다.
// 게스트 링크는 서버가 일정 끝 + 1일까지 유효하게 새로 서명한다(POST /api/episodes/[id]/calendar).
import { useEffect, useState } from 'react';
import { AlertCircle, CalendarCheck, CalendarPlus, Download, ExternalLink, Loader2, X } from 'lucide-react';
import { ApiCallError, api } from '@/client/api';
import { pick, useEnglish } from '@/client/display-lang';
import { CALENDAR_DEFAULT_MINUTES, CALENDAR_MAX_DAYS_AHEAD, CALENDAR_MAX_GUESTS } from '@/shared/calendar';
import type { CalendarConnectionResponse, CalendarEventResponse } from '@/shared/types';

const DURATIONS = [30, 60, 90, 120, 180];

/** `<input type="datetime-local">` 값(로컬 시각, 분 단위) */
function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 다음 정각 */
function nextHourMs(now = Date.now()): number {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  return d.getTime() + 3_600_000;
}

export interface CalendarEventModalProps {
  episode: { id: string; name: string };
  onClose: () => void;
  onUnauthorized: (err: ApiCallError) => void;
}

export function CalendarEventModal({ episode, onClose, onUnauthorized }: CalendarEventModalProps): React.ReactNode {
  const [start, setStart] = useState(() => toLocalInput(nextHourMs()));
  const [duration, setDuration] = useState(CALENDAR_DEFAULT_MINUTES);
  const L = pick(useEnglish());
  const [busy, setBusy] = useState<'google' | 'ics' | 'sync' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<CalendarConnectionResponse | null>(null);
  const [invite, setInvite] = useState(false);
  const [guests, setGuests] = useState('');
  const [synced, setSynced] = useState<NonNullable<CalendarEventResponse['googleEvent']> | null>(null);

  useEffect(() => {
    api.calendarConnection().then(setConnection, () => setConnection(null));
  }, []);

  const guestEmails = () =>
    guests
      .split(/[\s,;]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, CALENDAR_MAX_GUESTS);

  const request = async (sync = false) => {
    const startMs = new Date(start).getTime();
    if (!Number.isFinite(startMs)) throw new Error(L('시작 시각을 골라 주세요', 'Pick a start time'));
    return api.calendarEvent(episode.id, {
      startAt: new Date(startMs).toISOString(),
      durationMinutes: duration,
      ...(sync ? { addToGoogleCalendar: true, guestEmails: invite ? guestEmails() : [] } : {}),
    });
  };

  const syncToGoogle = async () => {
    if (busy) return;
    if (invite && guestEmails().length === 0) {
      setError(L('초대 메일을 받을 게스트 이메일을 적어 주세요', 'Enter the guest emails to invite'));
      return;
    }
    setBusy('sync');
    setError(null);
    try {
      const res = await request(true);
      setSynced(res.googleEvent);
    } catch (err) {
      fail(err);
      if (err instanceof ApiCallError && err.body?.code === 'CALENDAR_NOT_CONNECTED') {
        setConnection((prev) => (prev ? { ...prev, connected: false, googleEmail: null } : prev));
      }
    } finally {
      setBusy(null);
    }
  };

  const fail = (err: unknown) => {
    if (err instanceof ApiCallError && err.status === 401) {
      onUnauthorized(err);
      return;
    }
    setError(err instanceof Error ? err.message : L('일정을 만들지 못했습니다.', 'Could not create the event.'));
  };

  const openGoogle = async () => {
    if (busy) return;
    setBusy('google');
    setError(null);
    // 팝업 차단을 피하려고 클릭 즉시 새 탭을 열고, 응답이 오면 주소를 채운다
    const tab = window.open('', '_blank');
    try {
      const res = await request();
      if (tab) tab.location.href = res.googleCalendarUrl;
      else window.location.href = res.googleCalendarUrl;
      onClose();
    } catch (err) {
      tab?.close();
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const downloadIcs = async () => {
    if (busy) return;
    setBusy('ics');
    setError(null);
    try {
      const res = await request();
      const url = URL.createObjectURL(new Blob([res.ics], { type: 'text/calendar;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `onair-${episode.id}.ics`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const now = Date.now();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-event-title"
      data-testid="calendar-event-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#141418] shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <CalendarPlus className="h-4 w-4 shrink-0 text-zinc-300" />
            <h2 id="calendar-event-title" className="text-sm font-semibold text-zinc-100">
              {L('캘린더에 추가', 'Add to calendar')}
            </h2>
          </div>
          <button
            type="button"
            aria-label={L('닫기', 'Close')}
            disabled={Boolean(busy)}
            onClick={onClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] px-3.5 py-2.5 text-xs">
            <div className="font-medium text-zinc-100">{episode.name}</div>
            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">{episode.id}</div>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <label className="block text-xs font-medium text-zinc-300">
              {L('시작', 'Start')}
              <input
                type="datetime-local"
                data-testid="calendar-start"
                value={start}
                min={toLocalInput(now)}
                max={toLocalInput(now + CALENDAR_MAX_DAYS_AHEAD * 86_400_000)}
                onChange={(e) => setStart(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 text-sm text-zinc-100 [color-scheme:dark] focus:border-white/[0.25] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-medium text-zinc-300">
              {L('길이', 'Duration')}
              <select
                data-testid="calendar-duration"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="mt-1.5 block h-10 rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 text-sm text-zinc-100 focus:border-white/[0.25] focus:outline-none"
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={m}>
                    {L(m < 60 ? `${m}분` : m % 60 === 0 ? `${m / 60}시간` : `${Math.floor(m / 60)}시간 ${m % 60}분`, m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} hr` : `${Math.floor(m / 60)} hr ${m % 60} min`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {connection?.connected && (
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-3.5">
              <label className="flex items-start gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  data-testid="calendar-invite"
                  checked={invite}
                  onChange={(e) => setInvite(e.target.checked)}
                  className="mt-0.5 accent-zinc-100"
                />
                <span>
                  {L('게스트에게 Google 초대 메일 보내기', 'Send Google Calendar invites to guests')}
                  <span className="mt-0.5 block text-[11px] text-zinc-500">
                    {L(`${connection.googleEmail} 이름으로 Google이 초대 메일을 보냅니다`, `Google sends the invite from ${connection.googleEmail}`)}
                  </span>
                </span>
              </label>
              {invite && (
                <input
                  type="text"
                  data-testid="calendar-guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  placeholder={L('guest@example.com, 다른 게스트도 쉼표로', 'guest@example.com, separate more with commas')}
                  className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#141418] px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/[0.25] focus:outline-none"
                />
              )}
            </div>
          )}

          <p className="text-xs leading-relaxed text-zinc-400">
            {L(
              '일정 본문에 게스트 초대 링크가 들어갑니다. 이 링크는 일정이 끝나고 하루 뒤까지 열립니다. 게스트 링크를 재발급하면 일정에 넣은 링크도 함께 막힙니다.',
              'The event description includes the guest join link. It stays valid until one day after the event ends. Rotating the guest link also disables the link in the event.',
            )}
          </p>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {synced && (
            <div
              data-testid="calendar-synced"
              className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
            >
              <span className="flex items-center gap-2">
                <CalendarCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {synced.invitedCount > 0
                  ? L(`내 캘린더에 넣고 ${synced.invitedCount}명에게 초대 메일을 보냈어요`, `Added to your calendar and invited ${synced.invitedCount} guest(s)`)
                  : L('내 캘린더에 넣었어요', 'Added to your calendar')}
              </span>
              <a href={synced.htmlLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-emerald-100 hover:underline">
                {L('Google에서 보기', 'Open in Google Calendar')} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {connection?.available && !connection.connected && (
            <p className="text-[11px] text-zinc-500">
              <a href={L('/api/calendar/connect', '/api/calendar/connect?hl=en')} className="font-medium text-zinc-300 underline-offset-2 hover:underline">
                {L('Google 캘린더를 연결', 'Connect Google Calendar')}
              </a>
              {L('하면 저장 버튼 없이 바로 넣고 게스트 초대 메일까지 보낼 수 있어요.', ' to add events directly and send guest invites.')}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              data-testid="calendar-ics"
              disabled={Boolean(busy)}
              onClick={() => void downloadIcs()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] disabled:opacity-45"
            >
              {busy === 'ics' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>{L('.ics 받기 (Apple · Outlook)', 'Download .ics (Apple · Outlook)')}</span>
            </button>
            {connection?.connected ? (
              <button
                type="button"
                data-testid="calendar-sync"
                disabled={Boolean(busy)}
                onClick={() => void syncToGoogle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-50"
              >
                {busy === 'sync' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarCheck className="h-3.5 w-3.5" />}
                <span>{synced ? L('다시 넣기 (일정 고치기)', 'Update event') : L('내 Google 캘린더에 바로 넣기', 'Add to my Google Calendar')}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="calendar-google"
                disabled={Boolean(busy)}
                onClick={() => void openGoogle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-50"
              >
                {busy === 'google' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarPlus className="h-3.5 w-3.5" />}
                <span>{L('Google 캘린더에 추가', 'Open in Google Calendar')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
