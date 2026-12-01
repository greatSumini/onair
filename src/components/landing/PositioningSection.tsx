'use client';
// 경량 원본 특화 vs 화상회의 vs 올인원 웹 스튜디오 — 초간결 키워드 비교표 + NLE 호환 배지.
import { Check, Minus, X } from 'lucide-react';
import { MotionReveal } from './primitives/MotionReveal';
import { StudioCard } from './primitives/StudioCard';

const COMPARISON_ROWS = [
  {
    feature: '목적',
    call: '회의용 통화 화면 녹화',
    allInOne: 'AI 편집·클립·호스팅 올인원',
    podroom: '편집용 원본 소스 녹화 전용',
  },
  {
    feature: '게스트 입장',
    call: '앱 설치·로그인 필요',
    allInOne: '브라우저 입장 (기능 많아 무거움)',
    podroom: '링크 하나로 가볍게 바로 입장',
  },
  {
    feature: '편집 방식',
    call: '한 트랙 뭉침 · 수동 컷/자막',
    allInOne: '자체 웹 에디터 중심',
    podroom: '쓰던 편집 툴에 그대로 올려 편집',
  },
  {
    feature: '파일 받기',
    call: '저화질 단일 파일',
    allInOne: '파일 개별 다운 · 수 GB ZIP 해제',
    podroom: '압축 해제 없이 사람별 폴더째 저장',
  },
  {
    feature: '끊김 대응',
    call: '와이파이 불안정 시 구간 깨짐',
    allInOne: '업로드 멈춤 시 재시도 번거로움',
    podroom: '4초 실시간 백업 · 재접속 이어올림',
  },
  {
    feature: '자동화',
    call: '수동 다운로드',
    allInOne: '자체 AI 기능 한정',
    podroom: '완료 웹훅 · AI 에이전트 연동',
  },
] as const;

const NLE_TOOLS = [
  'Premiere Pro',
  'DaVinci Resolve',
  'Final Cut Pro',
  'CapCut',
  'Vrew',
  'Audition',
  'Logic Pro',
] as const;

const AUTOMATION_TOOLS = ['AI Agents', 'n8n · Make', 'Webhook'] as const;

export function PositioningSection() {
  return (
    <section id="positioning" className="scroll-mt-14 border-t border-white/[0.06] bg-[#0B0B0E]/75">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-20 sm:px-6 sm:py-24">
        <MotionReveal>
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">FOCUSED BY DESIGN</p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
                편집은 쓰던 툴로.
                <br />
                원본 소스만 완벽하게.
              </h2>
            </div>
            <p className="max-w-[340px] text-sm text-zinc-400 break-keep">
              안 쓰는 AI 편집 기능까지 묶인 무거운 올인원 툴 대신, 쓰던 타임라인에 바로 얹으세요.
            </p>
          </div>
        </MotionReveal>

        {/* 모바일 전용 스택 비교 */}
        <MotionReveal delay={0.06} className="mt-8 space-y-2.5 md:hidden">
          {COMPARISON_ROWS.map((row) => (
            <div key={row.feature} className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-zinc-400">{row.feature}</span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  <span>{row.podroom}</span>
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-500">
                <span>화상회의: {row.call}</span>
                <span>올인원: {row.allInOne}</span>
              </div>
            </div>
          ))}
        </MotionReveal>

        {/* 데스크톱·태블릿 4열 비교표 */}
        <MotionReveal delay={0.06} className="hidden md:block">
          <StudioCard className="mt-9" innerClassName="bg-[#111115]" glowVariant="studio" spread={44}>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono text-[11px] text-zinc-500">
                  <th className="w-[18%] px-5 py-3.5 font-medium">항목</th>
                  <th className="w-[26%] px-5 py-3.5 font-medium">화상회의 · OBS</th>
                  <th className="w-[26%] px-5 py-3.5 font-medium">올인원 웹 스튜디오</th>
                  <th className="w-[30%] bg-white/[0.04] px-5 py-3.5 font-semibold text-zinc-100">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                      <span>PodRoom</span>
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <th className="px-5 py-3.5 text-xs font-semibold text-zinc-300">{row.feature}</th>
                    <td className="px-5 py-3.5 text-xs text-zinc-500">
                      <span className="inline-flex items-center gap-2">
                        <X className="h-3.5 w-3.5 shrink-0 text-zinc-600" aria-hidden="true" />
                        <span>{row.call}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-2">
                        <Minus className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                        <span>{row.allInOne}</span>
                      </span>
                    </td>
                    <td className="bg-white/[0.04] px-5 py-3.5 text-xs font-medium text-zinc-100">
                      <span className="inline-flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                        <span>{row.podroom}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </StudioCard>
        </MotionReveal>

        {/* NLE · 자동화 호환 배지 */}
        <MotionReveal delay={0.1}>
          <p className="mt-6 text-center text-xs text-zinc-500 break-keep">
            지금 쓰시는 편집 툴·자동화 도구에 그대로 이어 쓰세요
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {NLE_TOOLS.map((tool) => (
              <span
                key={tool}
                className="rounded-lg border border-white/[0.08] bg-[#101014] px-3 py-1.5 font-mono text-[11px] text-zinc-300"
              >
                {tool}
              </span>
            ))}
            {AUTOMATION_TOOLS.map((tool) => (
              <a
                key={tool}
                href="#webhook"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-1.5 font-mono text-[11px] text-emerald-200 transition-colors hover:border-emerald-400/40 hover:bg-emerald-500/12"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                <span>{tool}</span>
              </a>
            ))}
          </div>
        </MotionReveal>
      </div>
    </section>
  );
}
