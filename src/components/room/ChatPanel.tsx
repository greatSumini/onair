'use client';
// 녹화실 오른쪽 채팅 패널. 회의 중에만 보이고 저장하지 않는다(늦게 들어온 사람은 이전 대화를 못 본다).
import { useEffect, useRef, useState } from 'react';
import { SendHorizontal, X } from 'lucide-react';
import type { ChatMessage, Session, SessionState } from '@/client/session';
import { MAX_CHAT_LENGTH } from '@/shared/signals';

export interface ChatPanelProps {
  session: Session;
  state: SessionState;
  onClose: () => void;
}

const timeFormat = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' });

function Message({ message, showHeader }: { message: ChatMessage; showHeader: boolean }): React.ReactNode {
  return (
    <li data-testid="chat-message" className={`flex flex-col gap-1 ${message.mine ? 'items-end' : 'items-start'}`}>
      {showHeader && (
        <div className="flex items-baseline gap-2 px-1">
          <span className="text-xs font-semibold text-zinc-200">{message.mine ? '나' : message.speaker}</span>
          <span className="font-mono text-[10px] tabular-nums text-zinc-500">{timeFormat.format(message.sentAtMs)}</span>
        </div>
      )}
      <p
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[13px] leading-relaxed break-words ${
          message.mine ? 'bg-emerald-500/15 text-emerald-50' : 'bg-white/[0.06] text-zinc-200'
        }`}
      >
        {message.text}
      </p>
      {message.failed && <span className="px-1 text-[11px] text-red-300">보내지 못했어요</span>}
    </li>
  );
}

export function ChatPanel({ session, state, onClose }: ChatPanelProps): React.ReactNode {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [state.chat]);

  const send = () => {
    if (!draft.trim()) return;
    stickRef.current = true;
    void session.sendChat(draft);
    setDraft('');
  };

  return (
    <aside data-testid="chat-panel" className="flex h-full w-[320px] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0D10]/95 shadow-[0_16px_48px_rgba(0,0,0,0.5)] xl:w-[360px]">
      <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <span className="text-sm font-semibold text-zinc-100">채팅</span>
        <button type="button" aria-label="채팅 닫기" onClick={onClose} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200">
          <X className="h-4 w-4" />
        </button>
      </header>

      <ul
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-3"
      >
        {state.chat.length === 0 ? (
          <li className="py-8 text-center text-xs leading-relaxed text-zinc-500">
            링크·메모를 나눠 보세요
            <br />
            채팅은 회의 중에만 보이고 저장되지 않아요
          </li>
        ) : (
          state.chat.map((message, index) => {
            const prev = state.chat[index - 1];
            // 같은 사람이 1분 안에 이어 보낸 말은 이름·시각을 다시 붙이지 않는다
            const showHeader = !prev || prev.participantId !== message.participantId || message.sentAtMs - prev.sentAtMs > 60_000;
            return <Message key={message.id} message={message} showHeader={showHeader} />;
          })
        )}
      </ul>

      <form
        className="flex items-end gap-2 border-t border-white/[0.06] px-3 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          ref={inputRef}
          data-testid="chat-input"
          rows={1}
          value={draft}
          maxLength={MAX_CHAT_LENGTH}
          placeholder="메시지 보내기"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // 한글 조합 중 Enter는 글자 확정이라 보내지 않는다. Shift+Enter는 줄바꿈
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-32 min-h-9 flex-1 resize-none rounded-xl border border-white/[0.09] bg-white/[0.04] px-3 py-2 text-[13px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-white/[0.2] focus:outline-none [field-sizing:content]"
        />
        <button
          type="submit"
          data-testid="chat-send"
          aria-label="보내기"
          disabled={!draft.trim()}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-[#06150F] transition-colors hover:bg-emerald-400 disabled:bg-white/[0.06] disabled:text-zinc-500"
        >
          <SendHorizontal className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
