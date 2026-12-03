'use client';
// 랜딩 시안(/lab/landing/*)에서 쓰는 제품 화면 목업 — 회의 중 화면 · 회의 후 정리 · 에이전트 대화 · Zoom 녹화와의 비교.
// 숫자·후기는 지어내지 않는다. 예시 회의 내용만 진짜처럼 쓴다.
import { Bot, Check, FileAudio, FileVideo, Folder, MonitorUp, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';

const TRANSCRIPT = [
  { who: '지은', time: '12:04', text: '이번 달 가입은 늘었는데, 첫 회의까지 가는 비율이 40%밖에 안 돼요.' },
  { who: '민호', time: '12:21', text: '온보딩 설문이 다섯 단계라 길어서 그런 거 아닐까요?' },
  { who: '나', time: '12:37', text: '설문은 건너뛰기가 있어서, 원인이 다른 데 있을 수도 있어요.' },
] as const;

function Tile({ name, tone, speaking, img }: { name: string; tone: string; speaking?: boolean; img?: string }) {
  return (
    <div
      className={cn(
        'relative aspect-video overflow-hidden rounded-lg',
        tone,
        speaking && 'ring-2 ring-emerald-400/80 ring-offset-2 ring-offset-[#0d0d10]',
      )}
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-10 w-10 rounded-full bg-white/15" />
        </div>
      )}
      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">{name}</span>
    </div>
  );
}

/** 회의 중 화면: 왼쪽 영상, 오른쪽 실시간 자막 + AI 추천 멘트 + 봇에게 질문 */
export function LiveMeetingMock({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d10] text-left text-zinc-200 shadow-[0_30px_80px_rgba(0,0,0,0.5)]',
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5 text-xs">
        <span className="font-medium text-zinc-100">주간 그로스 회의</span>
        <span className="inline-flex items-center gap-1.5 text-red-300">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> 녹화 중 · 24:12
        </span>
      </div>
      <div className="grid gap-0 md:grid-cols-[1.25fr_1fr]">
        <div className="grid grid-cols-2 content-start gap-2 p-3">
          <Tile name="지은" tone="bg-zinc-800" img="/landing/studio-guest.jpg" />
          <Tile name="민호" tone="bg-zinc-800" img="/landing/studio-host.jpg" speaking />
          <Tile name="나" tone="bg-gradient-to-br from-emerald-900 to-zinc-800" />
          <div className="relative aspect-video overflow-hidden rounded-lg bg-zinc-900 p-2">
            <div className="flex items-center gap-1 text-[10px] text-zinc-400">
              <MonitorUp className="h-3 w-3" /> 지은의 화면
            </div>
            <div className="mt-2 flex h-[60%] items-end gap-1">
              {[40, 55, 48, 70, 62, 85, 78].map((h, i) => (
                <div key={i} className="flex-1 rounded-sm bg-sky-400/60" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 border-t border-white/[0.07] p-3 md:border-t-0 md:border-l">
          <p className="text-[10px] font-medium tracking-wide text-zinc-500">실시간 자막</p>
          {TRANSCRIPT.map((line) => (
            <div key={line.time} className="text-[12px] leading-snug">
              <span className="mr-1.5 font-semibold text-zinc-100">{line.who}</span>
              <span className="text-zinc-500">{line.time}</span>
              <p className="text-zinc-300">{line.text}</p>
            </div>
          ))}
          <div className="rounded-lg border border-violet-400/25 bg-violet-500/10 p-2.5 text-[12px]">
            <p className="flex items-center gap-1 text-[10px] font-medium text-violet-200">
              <Sparkles className="h-3 w-3" /> 이렇게 말해 보세요
            </p>
            <p className="mt-1 text-zinc-100">“설문을 건너뛴 사람과 끝낸 사람의 첫 회의 비율을 나눠서 보면 어떨까요?”</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[12px]">
            <p className="text-zinc-400">
              <span className="text-zinc-200">나 → AI</span> 지난주에 이 숫자 얼마였지?
            </p>
            <p className="mt-1 flex gap-1.5 text-zinc-100">
              <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-300" />
              지난주 회의(11/26)에서 지은 님이 34%라고 했어요.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 회의 후 화면: 결정 사항 · 할 일 · 사람별 원본 파일 */
export function MeetingNotesMock({ className, light }: { className?: string; light?: boolean }) {
  const card = light ? 'border-black/10 bg-white text-zinc-800' : 'border-white/10 bg-[#0d0d10] text-zinc-200';
  const sub = light ? 'text-zinc-500' : 'text-zinc-500';
  const strong = light ? 'text-zinc-950' : 'text-zinc-50';
  return (
    <div className={cn('grid gap-3 rounded-2xl border p-4 text-left text-[13px] md:grid-cols-2', card, className)}>
      <div>
        <p className={cn('text-xs font-semibold', strong)}>주간 그로스 회의 · 41분</p>
        <p className={cn('mt-3 text-[11px] font-medium', sub)}>정한 것</p>
        <ul className="mt-1 space-y-1">
          <li className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />설문 완료/건너뛰기별 첫 회의 비율을 따로 본다</li>
          <li className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />다음 주까지 온보딩 문구는 그대로 둔다</li>
        </ul>
        <p className={cn('mt-3 text-[11px] font-medium', sub)}>할 일</p>
        <ul className="mt-1 space-y-1">
          <li>민호 — 세그먼트별 대시보드 (금)</li>
          <li>나 — 건너뛴 사람 5명 인터뷰 잡기</li>
        </ul>
      </div>
      <div>
        <p className={cn('text-[11px] font-medium', sub)}>사람별 원본</p>
        <ul className="mt-1 space-y-1.5 font-mono text-[12px]">
          {['지은', '민호', '나'].map((name) => (
            <li key={name}>
              <span className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5 text-amber-500" />{name}/</span>
              <span className={cn('ml-5 flex gap-3', sub)}>
                <span className="inline-flex items-center gap-1"><FileAudio className="h-3 w-3" />mic.wav</span>
                <span className="inline-flex items-center gap-1"><FileVideo className="h-3 w-3" />cam.mp4</span>
              </span>
            </li>
          ))}
          <li className="flex items-center gap-1.5"><FileVideo className="h-3.5 w-3.5 text-sky-500" />지은-화면공유.mp4</li>
          <li className="flex items-center gap-1.5">transcript.md</li>
        </ul>
      </div>
    </div>
  );
}

/** Claude 같은 에이전트가 MCP로 회의 기록을 꺼내 답하는 장면 */
export function AgentChatMock({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-white/10 bg-[#141413] text-left text-[13px] text-zinc-200 shadow-[0_30px_80px_rgba(0,0,0,0.5)]',
        className,
      )}
    >
      <div className="border-b border-white/[0.07] px-4 py-2.5 text-xs text-zinc-400">Claude · OnAir MCP 연결됨</div>
      <div className="space-y-3 p-4">
        <div className="ml-auto w-fit max-w-[85%] rounded-xl bg-white/[0.08] px-3 py-2 text-zinc-100">
          이번 주 회의들에서 내가 맡은 일만 모아서, 마감 빠른 순으로 정리해 줘.
        </div>
        <div className="space-y-1 font-mono text-[11px] text-zinc-500">
          <p>⏺ onair · list_meetings (since: 월요일) → 4개</p>
          <p>⏺ onair · get_transcript × 4</p>
        </div>
        <div className="space-y-1.5 text-zinc-200">
          <p>이번 주 회의 4개에서 맡으신 일은 세 가지예요.</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>건너뛴 사람 5명 인터뷰 잡기 — <span className="text-zinc-400">그로스 회의, 금요일까지</span></li>
            <li>가격 페이지 FAQ 초안 — <span className="text-zinc-400">기획 회의, 다음 주 화요일</span></li>
            <li>EP03 게스트에게 녹화 링크 보내기 — <span className="text-zinc-400">팟캐스트 준비, 날짜 미정</span></li>
          </ol>
          <p className="text-zinc-400">1번은 민호 님 대시보드가 나와야 시작할 수 있다고 했어요.</p>
        </div>
      </div>
    </div>
  );
}

/** Zoom 녹화 파일 한 개 vs OnAir 사람별 폴더 */
export function ZoomVsOnAirMock({ className }: { className?: string }) {
  return (
    <div className={cn('grid gap-3 text-left text-[13px] sm:grid-cols-2', className)}>
      <div className="rounded-2xl border border-black/10 bg-zinc-100 p-4 text-zinc-700">
        <p className="text-xs font-semibold text-zinc-500">Zoom 녹화</p>
        <p className="mt-3 font-mono text-[12px]">GMT20261126-zoom_0.mp4</p>
        <ul className="mt-3 space-y-1.5 text-[13px]">
          <li>✕ 모두의 목소리가 파일 하나에 섞임</li>
          <li>✕ 상대 목소리가 내 마이크로 다시 들어가 울림</li>
          <li>✕ 상대 얼굴은 작은 썸네일 화질</li>
          <li>✕ 누가 언제 말했는지 표시 없음</li>
        </ul>
      </div>
      <div className="rounded-2xl border border-black/10 bg-white p-4 text-zinc-800 shadow-[0_10px_30px_rgba(0,0,0,0.08)]">
        <p className="text-xs font-semibold text-emerald-700">OnAir 녹화</p>
        <p className="mt-3 font-mono text-[12px]">ep03/ 지은/ 민호/ 나/ transcript.md</p>
        <ul className="mt-3 space-y-1.5 text-[13px]">
          <li>✓ 사람마다 마이크 원본 따로 (48kHz)</li>
          <li>✓ 각자 브라우저가 자기 소리만 녹음해 울림 없음</li>
          <li>✓ 각자 카메라 1080p 원본</li>
          <li>✓ 시간이 맞춰져 있어 편집 툴에 그대로 올림</li>
        </ul>
      </div>
    </div>
  );
}
