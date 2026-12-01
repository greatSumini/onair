'use client';
// podroom.now 오픈베타 랜딩페이지 — 서비스 소개 · 분리 녹화 강점 · Google 로그인 CTA · Chrome/보관기간 안내 · 약관 링크.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  AudioLines,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudUpload,
  FileJson,
  Folder,
  FolderDown,
  Link2,
  Loader2,
  Mail,
  Mic,
  Monitor,
  Shield,
  Terminal,
  Users,
  Video,
} from 'lucide-react';
import { api } from '@/client/api';
import { StudioMark } from '@/components/ui/StudioMark';
import type { MeResponse, UserStatus } from '@/shared/types';

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="currentColor"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="currentColor"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="currentColor"
        d="M3.96 10.71A5.41 5.41 0 0 1 3.68 9c0-.59.1-1.17.28-1.71V4.96H.96a9 9 0 0 0 0 8.08l3-2.33Z"
      />
      <path
        fill="currentColor"
        d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

const VALUE_CARDS = [
  {
    icon: Mic,
    spec: '48kHz WAV · 1080p MP4',
    title: '울림 없는 분리 녹화',
    description:
      '통화로 오가는 저화질 화면이나 섞인 소리를 저장하지 않습니다. 각자 브라우저가 자기 마이크와 카메라만 원본 화질로 분리 녹화해 화자별 트랙이 깨끗하게 남습니다.',
  },
  {
    icon: Link2,
    spec: '링크 1개 · Chrome 입장',
    title: '게스트 설치·로그인 0초',
    description:
      '매 회차 바뀌는 게스트에게 프로그램 설치나 회원가입을 부탁할 필요가 없습니다. 공유받은 초대 링크를 Chrome에서 열면 장치 점검 후 바로 녹화실에 들어옵니다.',
  },
  {
    icon: CloudUpload,
    spec: 'OPFS 임시 보관 · 자동 이어 올림',
    title: '4초 조각 안전 업로드',
    description:
      '녹화 중 데이터를 4초 단위 조각으로 잘라 브라우저 OPFS에 안전하게 기록하면서 동시에 올립니다. 네트워크가 잠시 끊겨도 연결이 복구되면 빠진 조각부터 이어 올립니다.',
  },
  {
    icon: FolderDown,
    spec: '0.000s 정렬 · 편집용 폴더',
    title: '자동 0초 싱크 맞춤',
    description:
      '녹화가 끝나면 서버에서 모든 참가자의 마이크·카메라 시작 시각을 0초에 맞춰 합칩니다. manifest.json과 사람별 폴더를 그대로 내려받아 편집 타임라인에 얹기만 하면 됩니다.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: '베타 승인 후 회차 만들기',
    description:
      'Google 계정으로 오픈베타를 신청하고 승인받으면 대시보드에서 회차를 생성합니다. 진행자 입장 경로와 게스트 전용 초대 링크가 즉시 발급됩니다.',
  },
  {
    step: '02',
    title: '게스트 링크 공유 & 분리 녹화',
    description:
      '초대 링크로 입장한 참가자와 마이크·카메라·화면 공유를 점검합니다. 진행자가 녹화를 시작하면 각자 로컬 원본이 4초 조각으로 자동 업로드됩니다.',
  },
  {
    step: '03',
    title: '자동 합치기 & 결과 폴더 저장',
    description:
      '녹화 종료 후 결과 화면에서 합치기를 실행하면 0초 싱크가 맞춰진 WAV·MP4 파일이 생성됩니다. 별도 압축 해제 없이 폴더 단위로 로컬에 바로 저장하세요.',
  },
] as const;

const BETA_ITEMS = [
  {
    icon: Monitor,
    label: '지원 환경',
    value: 'Chrome 데스크톱 전용',
    detail: '안정적인 로컬 인코딩과 폴더 단위 스트리밍 저장을 위해 데스크톱 Chrome(macOS · Windows)에 집중합니다.',
  },
  {
    icon: Users,
    label: '회차당 인원',
    value: '최대 4명 (진행자 포함)',
    detail: '오픈베타는 승인된 호스트 계정 기준으로 운영되며, 월간 회차 한도 내에서 안정적인 품질을 제공합니다.',
  },
  {
    icon: Clock,
    label: '파일 보관 기간',
    value: '원본 조각 7일 · 완성본 14일',
    detail: '보관 기간이 지나면 저장소에서 자동 영구 삭제됩니다. 합치기가 끝난 결과 폴더는 기한 내 로컬에 백업해 주세요.',
  },
  {
    icon: Mail,
    label: '베타 피드백 · 문의',
    value: 'support@podroom.now',
    detail: '녹화 중 겪은 문제, 기능 제안, 계정·데이터 관련 요청을 보내주시면 확인 후 답변드립니다.',
    href: 'mailto:support@podroom.now',
  },
] as const;

const STATUS_BADGE: Record<UserStatus, { label: string; tone: string }> = {
  approved: {
    label: '호스트 승인 완료',
    tone: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
  pending: {
    label: '베타 신청·검토 중',
    tone: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
  rejected: {
    label: '베타 승인 보류',
    tone: 'border-zinc-500/25 bg-zinc-500/10 text-zinc-300',
  },
};

export function LandingScreen(): ReactNode {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [devEmail, setDevEmail] = useState('dev@podroom.local');
  const [devSecret, setDevSecret] = useState('');
  const [devBusy, setDevBusy] = useState<'user' | 'admin' | null>(null);
  const [devError, setDevError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.me().then(
      (res) => {
        if (!cancelled) setMe(res);
      },
      () => {
        // 비로그인 또는 일시 오류 시 기본 랜딩(미인증) 상태를 유지한다.
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const user = me?.user ?? null;
  const devLoginEnabled = me?.devLoginEnabled === true;

  const runDevLogin = async (asAdmin: boolean) => {
    const email = devEmail.trim();
    if (!email || devBusy) return;
    setDevBusy(asAdmin ? 'admin' : 'user');
    setDevError(null);
    try {
      const name = asAdmin ? '운영자' : email.split('@')[0] || '개발 호스트';
      await api.devLogin(
        asAdmin ? { email, name, asAdmin: true, approved: true } : { email, name },
        devSecret.trim() || undefined,
      );
      window.location.assign(asAdmin ? '/admin' : '/dashboard');
    } catch (err) {
      setDevError(err instanceof Error ? err.message : '개발용 로그인에 실패했습니다.');
      setDevBusy(null);
    }
  };

  const handleDevSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runDevLogin(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F6]">
      {/* 상단 고정 헤더 */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-[1040px] items-center justify-between gap-4 px-5 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-w-0 items-center gap-2.5 rounded-lg transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            <StudioMark />
            <span className="text-[15px] font-semibold tracking-tight text-zinc-100">podroom.now</span>
            <span className="hidden rounded-md border border-white/[0.09] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-zinc-400 sm:inline-flex">
              OPEN BETA
            </span>
          </Link>

          <nav className="flex shrink-0 items-center gap-2" aria-label="주요 메뉴">
            {user ? (
              <>
                {user.isAdmin && (
                  <Link
                    href="/admin"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                  >
                    <Shield className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                    <span>어드민</span>
                  </Link>
                )}
                <Link
                  href="/dashboard"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  <span>대시보드</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <a
                href="/api/auth/google"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.22] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                <GoogleMark />
                <span>Google로 시작하기</span>
              </a>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero 섹션 */}
        <section className="relative overflow-hidden border-b border-white/[0.06]">
          {/* 스튜디오 은은한 상단 빛 번짐 */}
          <div
            className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-[780px] rounded-full bg-white/[0.035] blur-3xl"
            aria-hidden="true"
          />

          <div className="relative mx-auto w-full max-w-[1040px] px-5 pt-16 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
            <div className="max-w-[760px]">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#141418] px-3.5 py-1.5 text-xs font-medium text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-rec-pulse" aria-hidden="true" />
                <span>오픈베타 신청 접수 중 · Chrome 전용</span>
              </div>

              <h1 className="mt-6 text-3xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-5xl sm:leading-[1.16]">
                원격 팟캐스트, 울림 없이 각자 원본 화질로.
              </h1>

              <p className="mt-5 max-w-[650px] text-[15px] leading-relaxed text-zinc-400 break-keep sm:text-[17px] sm:leading-[1.7]">
                게스트는 설치나 로그인 없이 링크 하나로 들어옵니다. 각자 브라우저에서 48kHz 마이크·1080p 카메라·화면
                공유를 분리 녹화하고, 시각을 0초에 맞춰 편집용 폴더로 내려받으세요.
              </p>

              {/* 주요 CTA */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {user ? (
                  <Link
                    href="/dashboard"
                    data-testid="dashboard-cta"
                    className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#F4F4F6] px-6 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.25)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <span>대시보드로 이동</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <a
                    href="/api/auth/google"
                    data-testid="google-login-cta"
                    className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#F4F4F6] px-6 text-sm font-semibold text-[#09090B] shadow-[0_1px_0_rgba(255,255,255,0.25)] transition-all hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <GoogleMark />
                    <span>Google로 시작하고 베타 신청하기</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}

                <a
                  href="#how-it-works"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-white/[0.1] bg-[#141418] px-5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  작동 흐름 보기
                </a>
              </div>

              {user && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                  <span className="font-mono text-zinc-300">{user.email}</span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[user.status].tone}`}
                  >
                    {STATUS_BADGE[user.status].label}
                  </span>
                </div>
              )}

              {/* 로컬 개발 전용 로그인 — 프로덕션에서는 devLoginEnabled가 false라 아예 렌더링되지 않는다 */}
              {devLoginEnabled && (
                <div className="mt-6 max-w-[480px]">
                  <button
                    type="button"
                    data-testid="dev-login-toggle"
                    onClick={() => setDevOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-white/[0.14] bg-white/[0.02] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400 transition-colors hover:border-white/[0.25] hover:text-zinc-200"
                  >
                    <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>로컬 개발용 로그인</span>
                    {devOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>

                  {devOpen && (
                    <form
                      onSubmit={handleDevSubmit}
                      className="mt-2.5 rounded-2xl border border-dashed border-white/[0.14] bg-[#141418] p-4"
                    >
                      <p className="text-xs text-zinc-400">
                        로컬 개발 환경에서만 표시됩니다. Google OAuth 없이 세션 쿠키를 발급합니다.
                      </p>
                      <div className="mt-3 space-y-2.5">
                        <input
                          type="email"
                          required
                          data-testid="dev-login-email"
                          value={devEmail}
                          onChange={(e) => setDevEmail(e.target.value)}
                          placeholder="dev@podroom.local"
                          aria-label="개발용 이메일"
                          className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/30 focus:outline-none focus:ring-2 focus:ring-white/15"
                        />
                        <input
                          type="password"
                          autoComplete="off"
                          data-testid="dev-login-secret"
                          value={devSecret}
                          onChange={(e) => setDevSecret(e.target.value)}
                          placeholder="DEV_LOGIN_SECRET (설정한 경우만 입력)"
                          aria-label="개발용 로그인 시크릿"
                          className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#0B0B0E] px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/30 focus:outline-none focus:ring-2 focus:ring-white/15"
                        />
                      </div>

                      {devError && (
                        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{devError}</span>
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="submit"
                          data-testid="dev-login-submit"
                          disabled={!devEmail.trim() || devBusy !== null}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-zinc-200 px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {devBusy === 'user' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                          <span>개발용 로그인</span>
                        </button>
                        <button
                          type="button"
                          data-testid="dev-login-admin"
                          disabled={!devEmail.trim() || devBusy !== null}
                          onClick={() => void runDevLogin(true)}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {devBusy === 'admin' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                          <span>운영자로 로그인</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* 결과 폴더 프리뷰 — 모노크롬 스튜디오 장비 감성 */}
            <div className="mt-12 rounded-2xl border border-white/[0.08] bg-[#141418] shadow-[0_24px_64px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.05)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <Folder className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                  <span className="font-mono text-xs font-medium text-zinc-200">ep03-ai-커닝페이퍼/</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
                  <span className="rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-0.5 text-zinc-300">
                    SYNC 0.000s
                  </span>
                  <span className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                    최대 어긋남 ≤ 40ms
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-3 md:divide-x md:divide-y-0">
                <div className="p-4 sm:p-5">
                  <div className="flex items-center gap-2 font-mono text-xs text-zinc-300">
                    <FileJson className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                    <span>manifest.json</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    참가자 목록, 트랙별 시작 시각, 어긋남(ms), 화면 공유 구간을 JSON으로 함께 제공합니다.
                  </p>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-zinc-200">진행자/</span>
                    <span className="font-mono text-[11px] text-zinc-500">START 00:00.000</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-zinc-300">
                      <AudioLines className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                      mic.wav · 48kHz
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-zinc-300">
                      <Video className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                      cam.mp4 · 1080p
                    </span>
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-zinc-200">게스트/</span>
                    <span className="font-mono text-[11px] text-zinc-500">START 00:00.000</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-zinc-300">
                      <AudioLines className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                      mic.wav
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-zinc-300">
                      <Video className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                      cam.mp4
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-zinc-300">
                      <Monitor className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                      screen-01.mp4
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 핵심 가치 4카드 */}
        <section className="mx-auto w-full max-w-[1040px] px-5 py-16 sm:px-6 sm:py-20">
          <div className="max-w-[620px]">
            <p className="font-mono text-xs tracking-wider text-zinc-500">WHY PODROOM.NOW</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-100 break-keep sm:text-3xl">
              편집 전 단계의 번거로움을 줄이고, 원본 품질에만 집중했습니다.
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {VALUE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:border-white/[0.14]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-200">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-md border border-white/[0.07] bg-[#0B0B0E] px-2.5 py-1 font-mono text-[11px] text-zinc-400">
                      {card.spec}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-100">{card.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400 break-keep">{card.description}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 3단계 작동 흐름 */}
        <section id="how-it-works" className="border-t border-white/[0.06] bg-[#0B0B0E]/60">
          <div className="mx-auto w-full max-w-[1040px] px-5 py-16 sm:px-6 sm:py-20">
            <div className="max-w-[620px]">
              <p className="font-mono text-xs tracking-wider text-zinc-500">HOW IT WORKS</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-100 break-keep sm:text-3xl">
                회차 개설부터 결과 폴더 저장까지, 3단계
              </h2>
            </div>

            <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#141418] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                >
                  <span className="font-mono text-xs font-semibold tracking-widest text-zinc-500">STEP {item.step}</span>
                  <h3 className="mt-3 text-base font-semibold tracking-tight text-zinc-100 break-keep">{item.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">{item.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 오픈베타 안내 카드 */}
        <section id="beta-info" className="border-t border-white/[0.06]">
          <div className="mx-auto w-full max-w-[1040px] px-5 py-16 sm:px-6 sm:py-20">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6 shadow-[0_20px_56px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-xs tracking-wider text-zinc-500">OPEN BETA GUIDE</p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100 sm:text-2xl">
                    오픈베타 이용 안내
                  </h2>
                  <p className="mt-1.5 text-sm text-zinc-400 break-keep">
                    안정적인 녹화 품질과 저장소 운영을 위해 현재 승인제로 베타를 운영하고 있습니다.
                  </p>
                </div>
                {user ? (
                  <Link
                    href="/dashboard"
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-all hover:bg-white"
                  >
                    <span>대시보드로 이동</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <a
                    href="/api/auth/google"
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-4 text-xs font-semibold text-[#09090B] transition-all hover:bg-white"
                  >
                    <GoogleMark />
                    <span>Google로 베타 신청하기</span>
                  </a>
                )}
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {BETA_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                        <Icon className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                        <span>{item.label}</span>
                      </div>
                      <div className="mt-2 text-sm font-semibold text-zinc-100">
                        {'href' in item && item.href ? (
                          <a
                            href={item.href}
                            className="font-mono underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/60"
                          >
                            {item.value}
                          </a>
                        ) : (
                          item.value
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 break-keep">{item.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 푸터 */}
      <footer className="border-t border-white/[0.07] bg-[#09090B]">
        <div className="mx-auto flex w-full max-w-[1040px] flex-col items-start justify-between gap-4 px-5 py-8 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5">
            <StudioMark />
            <span className="font-medium text-zinc-300">podroom.now</span>
            <span className="text-zinc-700" aria-hidden="true">
              ·
            </span>
            <span>원격 팟캐스트 분리 녹화실</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy" className="text-zinc-400 transition-colors hover:text-zinc-100">
              개인정보처리방침
            </Link>
            <Link href="/terms" className="text-zinc-400 transition-colors hover:text-zinc-100">
              이용약관
            </Link>
            <a
              href="mailto:support@podroom.now"
              className="font-mono text-zinc-400 transition-colors hover:text-zinc-100"
            >
              support@podroom.now
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
