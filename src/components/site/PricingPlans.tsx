'use client';
// /pricing 플랜 카드 — 오픈베타(무료) 한 장 + 한도보다 많이 쓸 때 문의 한 장. 정식 요금은 아직 없어 숫자를 약속하지 않는다.
import Link from 'next/link';
import { ArrowRight, Check, Mail } from 'lucide-react';
import { useMe } from '@/client/me-context';
import { GoogleMark } from '@/components/landing/GoogleMark';
import { StudioCard } from '@/components/landing/primitives/StudioCard';

const BETA_INCLUDES = [
  '한 달에 회차 10개',
  '회차당 최대 4명 (진행자 포함)',
  '사람별 48kHz WAV · 웹캠 최대 1080p · 화면 공유 원본',
  '게스트 무설치 · 무로그인 초대 링크 (7일 유효)',
  '결과 폴더 14일 · 원본 7일 보관',
  'API · MCP · CLI · 완료 웹훅',
] as const;

const MORE_INCLUDES = ['회차 수 · 인원 · 보관 기간 조정', '팀 단위 녹화 운영', '도입 · 자동화 연결 상담'] as const;

function Feature({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-2.5 text-sm text-zinc-300 break-keep">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export function PricingPlans() {
  const user = useMe()?.user ?? null;
  const primary =
    'studio-shimmer-btn relative inline-flex h-11 w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-[#F4F4F6] px-5 text-sm font-semibold text-[#09090B] transition-[background-color,transform] hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <StudioCard className="h-full" innerClassName="flex h-full flex-col bg-[#121217] p-7" glowVariant="studio">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-50">Open Beta</h2>
          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            지금 이용 가능
          </span>
        </div>
        <p className="mt-1 text-sm text-zinc-500 break-keep">팟캐스트를 정기적으로 녹화하는 진행자</p>
        <div className="mt-6 flex items-baseline gap-1.5">
          <span className="text-4xl font-semibold tracking-tight text-zinc-50">무료</span>
          <span className="text-sm text-zinc-500">오픈베타 기간</span>
        </div>
        <ul className="mt-6 flex-1 space-y-3">
          {BETA_INCLUDES.map((item) => (
            <Feature key={item}>{item}</Feature>
          ))}
        </ul>
        <div className="mt-8">
          {user ? (
            <Link href="/dashboard" className={primary}>
              <span>대시보드로 이동</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <a href="/api/auth/google" className={primary}>
              <GoogleMark />
              <span>Google로 바로 시작하기</span>
            </a>
          )}
        </div>
      </StudioCard>

      <StudioCard className="h-full" innerClassName="flex h-full flex-col p-7">
        <h2 className="text-lg font-semibold text-zinc-50">더 많이 써야 한다면</h2>
        <p className="mt-1 text-sm text-zinc-500 break-keep">한도보다 자주 녹화하거나 여러 진행자가 함께 쓰는 팀</p>
        <div className="mt-6 flex items-baseline gap-1.5">
          <span className="text-4xl font-semibold tracking-tight text-zinc-50">문의</span>
        </div>
        <ul className="mt-6 flex-1 space-y-3">
          {MORE_INCLUDES.map((item) => (
            <Feature key={item}>{item}</Feature>
          ))}
        </ul>
        <div className="mt-8">
          <a
            href="mailto:support@onair.so?subject=OnAir%20%ED%95%9C%EB%8F%84%20%EB%AC%B8%EC%9D%98"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-5 text-sm font-medium text-zinc-100 transition-colors hover:border-white/[0.24] hover:bg-white/[0.1]"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>support@onair.so</span>
          </a>
        </div>
      </StudioCard>
    </div>
  );
}
