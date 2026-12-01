// "/terms" — 이용약관 (오픈베타 조건 · 녹화 동의 · 보관 기간 · 책임 범위).
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Mail, Scale } from 'lucide-react';
import { TopBar } from '@/components/ui/TopBar';

export const metadata: Metadata = {
  title: '이용약관 — podroom.now',
  description:
    'podroom.now 오픈베타 서비스 이용약관 — 승인제 이용 한도, 참가자 녹화 동의 의무, 금지 행위, 보관 만료 및 백업 책임 안내.',
};

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F6]">
      <TopBar
        title="podroom.now"
        subtitle="이용약관"
        homeHref="/"
        right={
          <div className="flex items-center gap-2">
            <Link
              href="/privacy"
              className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100"
            >
              개인정보처리방침
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>홈</span>
            </Link>
          </div>
        }
      />

      <main className="mx-auto w-full max-w-[820px] flex-1 px-5 py-12 sm:px-6 sm:py-16">
        {/* 문서 헤더 */}
        <header className="border-b border-white/[0.08] pb-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#141418] px-3 py-1 font-mono text-[11px] text-zinc-300">
            <Scale className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <span>v1.0 · 시행일 2026-12-01</span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">이용약관</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 break-keep">
            본 약관은 <strong className="font-medium text-zinc-200">podroom.now</strong>(이하 &ldquo;서비스&rdquo;)가
            제공하는 원격 팟캐스트 분리 녹화 오픈베타 서비스의 이용 조건, 진행자 및 참가자의 의무, 파일 보관 기간 및
            책임 범위를 규정합니다. 서비스에 로그인하거나 녹화실에 입장하여 이용하는 경우 본 약관에 동의한 것으로
            봅니다.
          </p>
        </header>

        <div className="mt-8 space-y-6">
          {/* 1. 문서 버전 및 시행일 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">1. 문서 버전 및 시행일</h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <dt className="text-xs text-zinc-500">문서 버전</dt>
                <dd className="mt-1 font-mono text-zinc-100">v1.0</dd>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <dt className="text-xs text-zinc-500">시행일</dt>
                <dd className="mt-1 font-mono text-zinc-100">2026-12-01</dd>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <dt className="text-xs text-zinc-500">운영 형태</dt>
                <dd className="mt-1 text-zinc-100">승인제 오픈베타</dd>
              </div>
            </dl>
          </section>

          {/* 2. 오픈베타 성격 및 승인제 이용 한도 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              2. 오픈베타 성격 및 승인제 이용 한도
            </h2>
            <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>
                <strong className="font-medium text-zinc-100">승인제 운영:</strong> 서비스는 오픈베타 기간 동안 신청서를
                제출하고 운영자 승인을 받은 Google 계정에 한해 진행자(호스트) 권한을 부여합니다. 운영 정책에 따라
                신청이 보류되거나 승인이 취소될 수 있습니다.
              </li>
              <li>
                <strong className="font-medium text-zinc-100">이용 한도:</strong> 승인된 진행자는 월간 회차 생성 한도(기본
                월 10회, 베타 운영 상황에 따라 조정 가능) 및 <strong className="font-medium text-zinc-100">회차당 최대 4명</strong>
                (진행자 포함) 한도 내에서 회차를 운영할 수 있습니다.
              </li>
              <li>
                <strong className="font-medium text-zinc-100">지원 환경 및 자동 보관 만료:</strong> 서비스는 Chrome
                데스크톱 브라우저를 기준으로 제공되며, 업로드된 원본 조각(최대 7일)과 완성본(최대 14일)은 보관 기간이
                지나면 자동으로 영구 삭제됩니다.
              </li>
              <li>
                <strong className="font-medium text-zinc-100">베타 변경·점검:</strong> 오픈베타 특성상 기능, 화면,
                이용 한도 및 저장 정책은 개선을 위해 변경될 수 있으며, 시스템 점검이나 인프라 장애 시 서비스가 일시
                중단될 수 있습니다.
              </li>
            </ul>
          </section>

          {/* 3. 참가자 녹화 동의 의무 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">3. 참가자 녹화 동의 의무</h2>
            <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4 text-sm leading-relaxed text-zinc-200 break-keep">
              진행자는 녹화를 시작하기 전에 모든 게스트 및 참가자에게 음성·영상·화면 공유가 각자의 기기에서 분리
              녹화되어 서버에 업로드된다는 사실을 명확히 고지하고, 전원으로부터 사전 동의를 받아야 합니다.
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>
                녹화 콘텐츠의 초상권, 음성권, 저작권 처리 및 통신비밀보호법·개인정보 보호법 등 관련 법령 준수 책임은
                회차를 개설한 진행자와 해당 참가자에게 있습니다.
              </li>
              <li>
                진행자는 발급된 게스트 초대 링크가 의도하지 않은 제3자에게 유출되지 않도록 안전하게 관리해야 하며,
                초대 링크를 통해 입장한 게스트의 이용 행위에 대해 일차적 관리 책임을 부담합니다.
              </li>
            </ul>
          </section>

          {/* 4. 금지 행위 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">4. 금지 행위</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">
              이용자는 서비스를 이용하면서 아래 행위를 해서는 안 됩니다. 위반이 확인되는 경우 운영자는 사전 통지 없이
              승인 취소, 이용 제한, 회차 차단 또는 관련 파일 삭제 조치를 취할 수 있습니다.
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>참가자의 사전 동의 없는 무단·불법 녹화, 도청 또는 사생활 침해 행위</li>
              <li>타인의 저작권·초상권·명예·개인정보 등 권리를 침해하거나 불법·유해 콘텐츠를 제작·전송하는 행위</li>
              <li>타인의 계정·세션·초대 링크·참가자 토큰을 도용하거나 허용되지 않은 저장소 경로에 접근하려는 시도</li>
              <li>
                자동화 스크립트, 의도적인 대용량 반복 업로드, 과도한 API 호출 등 비정상 대량 트래픽을 유발하거나
                오픈베타 이용 한도 및 보안 장치를 우회하는 행위
              </li>
              <li>서비스를 팟캐스트·인터뷰 녹화 목적 외의 범용 파일 호스팅·배포 저장소로 악용하는 행위</li>
            </ul>
          </section>

          {/* 5. 보관 기간 만료 및 데이터 백업 책임 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              5. 보관 기간 만료 및 데이터 백업 책임
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>
                녹화 원본 조각(<code className="font-mono text-zinc-200">takes/</code>)은 업로드 후{' '}
                <strong className="font-medium text-zinc-100">최대 7일</strong>, 합치기가 끝난 완성 파일(
                <code className="font-mono text-zinc-200">results/</code>)은 생성 후{' '}
                <strong className="font-medium text-zinc-100">최대 14일</strong> 보관 후 시스템에서 자동 영구 삭제됩니다.
              </li>
              <li>
                보관 기간이 만료되어 삭제된 파일은 어떠한 경우에도 복구할 수 없습니다. 진행자는 합치기 완료 즉시 결과
                폴더를 자신의 로컬 저장소에 내려받아 안전하게 백업할 책임이 있습니다.
              </li>
              <li>
                서비스는 영구 클라우드 스토리지나 장기 아카이브 용도로 제공되지 않습니다.
              </li>
            </ul>
          </section>

          {/* 6. 면책 및 문의처 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">6. 면책 및 문의처</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>
                오픈베타 서비스는 현재 상태 그대로(&ldquo;As-Is&rdquo;) 제공되며, 특정 목적 적합성이나 무중단 가용성을
                보증하지 않습니다.
              </li>
              <li>
                이용자의 네트워크 불안정, 기기·마이크·카메라 설정 오류, 브라우저 강제 종료, 로컬 디스크 여유 공간 부족,
                지원되지 않는 브라우저 사용, 외부 인프라 장애 또는 보관 기간 만료로 인한 데이터 손실·녹화 지연·간접
                손해에 대해 운영자는 고의 또는 중과실이 없는 한 책임을 지지 않습니다.
              </li>
              <li>
                중요한 방송이나 상업적 녹화의 경우 사전에 시험 녹화를 진행하고 필요 시 별도의 보조 녹음 수단을 병행할
                것을 권장합니다.
              </li>
            </ul>

            <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-200">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs text-zinc-500">서비스 문의 · 권리 침해 신고</div>
                  <a
                    href="mailto:support@podroom.now"
                    className="font-mono text-sm font-medium text-zinc-100 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/60"
                  >
                    support@podroom.now
                  </a>
                </div>
              </div>
              <p className="text-xs text-zinc-400 break-keep sm:max-w-[290px] sm:text-right">
                개인정보 처리 기준은{' '}
                <Link href="/privacy" className="text-zinc-200 underline underline-offset-4 hover:text-white">
                  개인정보처리방침
                </Link>
                에서 확인할 수 있습니다.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-white/[0.07] bg-[#09090B]">
        <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-zinc-500 sm:px-6">
          <span className="font-mono text-zinc-400">podroom.now · 이용약관 v1.0</span>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-zinc-400 transition-colors hover:text-zinc-100">
              홈
            </Link>
            <Link href="/privacy" className="text-zinc-400 transition-colors hover:text-zinc-100">
              개인정보처리방침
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
