'use client';
// 녹화 시작 버튼 아래 말풍선 — 진행자가 녹화를 켜지 않은 채 대화가 이어지면 "녹화를 시작해 주세요"라고 알린다.
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

/** 녹화 전 누군가 말한 시간이 이만큼 쌓이면 말풍선을 띄운다 (잠깐의 인사·마이크 테스트는 넘긴다) */
export const REMINDER_SPEECH_MS = 15_000;
const TICK_MS = 500;

/**
 * 녹화 중이 아닐 때 말소리가 쌓인 시간을 재서, 기준을 넘으면 true를 돌려준다.
 * 녹화를 시작하면 누적과 닫기 상태를 모두 초기화한다 — 다음 녹화 전 대화에서 다시 알린다.
 */
export function useRecordReminder(enabled: boolean, someoneSpeaking: boolean): { show: boolean; dismiss: () => void } {
  const [spokenMs, setSpokenMs] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const speakingRef = useRef(someoneSpeaking);
  useEffect(() => {
    speakingRef.current = someoneSpeaking;
  }, [someoneSpeaking]);

  useEffect(() => {
    if (!enabled) {
      setSpokenMs(0);
      setDismissed(false);
      return;
    }
    const timer = setInterval(() => {
      if (speakingRef.current) setSpokenMs((ms) => Math.min(ms + TICK_MS, REMINDER_SPEECH_MS));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [enabled]);

  return { show: enabled && !dismissed && spokenMs >= REMINDER_SPEECH_MS, dismiss: () => setDismissed(true) };
}

export function RecordReminderBubble({ onDismiss }: { onDismiss: () => void }): React.ReactNode {
  return (
    <div
      data-testid="record-reminder"
      role="status"
      className="animate-countdown-pop absolute top-full right-0 z-40 mt-2.5 flex w-max max-w-[260px] items-start gap-2 rounded-xl border border-red-500/40 bg-[#200D0F]/95 py-2.5 pr-2 pl-3.5 text-xs text-red-100 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <span aria-hidden="true" className="absolute -top-[6px] right-6 h-2.5 w-2.5 rotate-45 border-t border-l border-red-500/40 bg-[#200D0F]" />
      <span className="leading-relaxed">
        <span className="font-semibold">대화가 녹화되지 않고 있어요.</span>
        <br />
        녹화를 시작해 주세요.
      </span>
      <button type="button" data-testid="dismiss-record-reminder" aria-label="알림 닫기" onClick={onDismiss} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-red-300/80 transition-colors hover:bg-red-500/20 hover:text-red-100">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
