// 랜딩 우하단 문의 FAB — 누르면 오픈카톡방을 새 탭으로 연다. 링크가 비어 있으면 그리지 않는다.
import { MessageCircle } from 'lucide-react';

// TODO: 오픈카톡방 링크를 넣으면 버튼이 나타난다.
const OPEN_KAKAO_URL = '';

export function ContactFab() {
  if (!OPEN_KAKAO_URL) return null;
  return (
    <a
      href={OPEN_KAKAO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="오픈카톡으로 문의하기"
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 inline-flex h-12 items-center gap-2 rounded-full border border-white/[0.13] bg-[#131318]/90 pr-5 pl-4 text-sm font-medium text-zinc-100 shadow-[0_10px_30px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-[#1A1A21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:right-6 sm:bottom-6"
    >
      <MessageCircle className="h-[18px] w-[18px] text-zinc-300" aria-hidden="true" />
      <span>문의</span>
    </a>
  );
}
