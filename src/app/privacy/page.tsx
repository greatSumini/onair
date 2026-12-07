// "/privacy" — 개인정보처리방침 (Google OAuth 프로덕션 게시 필수 고지 포함).
import type { Metadata } from 'next';
import { pageMetadata } from '@/content/site-pages';
import Link from 'next/link';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { TopBar } from '@/components/ui/TopBar';

export const metadata: Metadata = pageMetadata('/privacy');

const PROCESSORS = [
  {
    name: 'Google LLC (Google OAuth / OIDC · Google Calendar API)',
    purpose: '진행자 본인 인증 및 기본 프로필 확인, 진행자가 Google 캘린더를 연결한 경우 회차 일정 생성·수정과 게스트 초대 메일 발송',
    scope: 'Google OIDC ID Token 기본 클레임 (openid · email · profile), 연결한 경우 회차 일정 제목·시각·본문·게스트 이메일',
  },
  {
    name: 'Vercel Inc.',
    purpose: '웹 애플리케이션 및 API 서버 호스팅, HTTPS 요청 처리 및 운영 로그 관리',
    scope: '웹·API 요청 메타데이터, 세션 검증 요청',
  },
  {
    name: 'LiveKit, Inc. (LiveKit Cloud)',
    purpose: '녹화실 참가자 간 실시간 WebRTC 음성·영상·화면 공유 통화 중계 및 녹화 제어 신호 전달',
    scope: '회차별 참가자 식별자(participantId), 표시 이름, 실시간 통화 스트림(영구 저장 없음)',
  },
  {
    name: 'AssemblyAI, Inc. (실시간 음성 전사, 미국)',
    purpose: '녹화 중 각 참가자의 마이크 음성을 실시간 자막·대본으로 바꾸는 음성 인식 처리',
    scope: '녹화 중 참가자 본인 마이크 음성 스트림(전사 처리용, OnAir는 AssemblyAI에 음성 보관을 요청하지 않음)',
  },
  {
    name: 'Cloudflare, Inc. (Cloudflare R2 · D1)',
    purpose: '분리 녹화 원본 조각 및 완성 결과 파일 저장(R2), 계정·설문 응답·회차 권한·합치기 작업 상태 저장(D1)',
    scope: '계정 정보, 설문 응답, 회차 메타데이터, 녹화 원본 조각 및 완성 파일',
  },
  {
    name: 'Google LLC (Google Analytics 4)',
    purpose: '방문 경로·페이지 조회 통계 분석 (녹화실·결과 화면 제외)',
    scope: '쿠키 식별자, 방문 페이지·유입 경로, 브라우저·기기 정보, 대략적 지역, 로그인한 진행자의 내부 회원 번호',
  },
  {
    name: 'Microsoft Corporation (Microsoft Clarity)',
    purpose: '화면 사용성 개선을 위한 클릭·스크롤 히트맵과 세션 재생 (녹화실·결과 화면 제외, API 키·웹훅 설정 영역은 가림 처리)',
    scope: '쿠키 식별자, 클릭·스크롤·화면 이동 기록, 브라우저·기기 정보, 로그인한 진행자의 내부 회원 번호',
  },
  {
    name: 'PostHog, Inc. (PostHog Cloud US)',
    purpose: '기능 이용 흐름 분석(회차 생성·녹화·합치기·API 이용 등)과 서비스 개선',
    scope: '쿠키 식별자, 방문 페이지·클릭 이벤트, 로그인한 진행자의 내부 회원 번호와 기능 이용 기록·설문 응답(이메일·녹화 내용 제외)',
  },
  {
    name: 'Functional Software, Inc. (Sentry, 미국 리전)',
    purpose: '웹·API 오류 발생 시 원인 파악과 장애 대응 (녹화실 포함 전 화면, 오류가 날 때만 전송)',
    scope: '오류 메시지·발생 위치, 요청 경로와 헤더(인증값 제외), 브라우저·기기 정보 (IP·쿠키·요청 본문·녹화 내용 제외)',
  },
] as const;

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F6]">
      <TopBar
        title="OnAir"
        subtitle="개인정보처리방침"
        homeHref="/"
        right={
          <div className="flex items-center gap-2">
            <Link
              href="/terms"
              className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-zinc-100"
            >
              이용약관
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
            <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <span>v1.5 · 시행일 2026-12-03</span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            개인정보처리방침
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 break-keep">
            <strong className="font-medium text-zinc-200">OnAir</strong>(이하 &ldquo;서비스&rdquo;)는 원격 팟캐스트
            분리 녹화 오픈베타 서비스를 운영하며 이용자의 개인정보를 소중히 보호합니다. 본 방침은 서비스가 어떤
            정보를 수집·이용하고, 어떤 외부 인프라에 처리를 위탁하며, 언제 어떻게 파기하는지를 투명하게 안내합니다.
          </p>
        </header>

        <div className="mt-8 space-y-6">
          {/* 1. 문서 버전 및 적용 범위 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">1. 문서 버전 및 시행일</h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <dt className="text-xs text-zinc-500">문서 버전</dt>
                <dd className="mt-1 font-mono text-zinc-100">v1.5</dd>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <dt className="text-xs text-zinc-500">시행일</dt>
                <dd className="mt-1 font-mono text-zinc-100">2026-12-03</dd>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5">
                <dt className="text-xs text-zinc-500">적용 서비스</dt>
                <dd className="mt-1 font-mono text-zinc-100">https://onair.so</dd>
              </div>
            </dl>
          </section>

          {/* 2. 수집하는 개인정보 항목 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">2. 수집하는 개인정보 항목</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">
              서비스는 기능 제공에 꼭 필요한 최소한의 정보만 수집합니다. 게스트 참가자는 회원가입이나 Google 로그인 없이
              초대 링크만으로 녹화실에 입장할 수 있습니다.
            </p>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">Google OIDC 기본 프로필 (진행자 로그인 시)</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  Google 계정 고유 식별자(<code className="font-mono text-zinc-300">sub</code>), 이메일 주소, 이름,
                  프로필 사진 URL을 수집합니다. 기본 로그인 권한(
                  <code className="font-mono text-zinc-300">openid</code>,{' '}
                  <code className="font-mono text-zinc-300">email</code>,{' '}
                  <code className="font-mono text-zinc-300">profile</code>)만 받으며, Google Drive·Gmail 등 기타 Google
                  데이터에는 접근하지 않습니다. 캘린더는 아래 항목처럼 진행자가 직접 연결한 경우에만 다룹니다.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">Google 캘린더 일정 (진행자가 &apos;Google 캘린더 연결&apos;을 켠 경우에만)</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  권한 범위 <code className="font-mono text-zinc-300">calendar.events.owned</code>로 진행자 본인이 소유한
                  캘린더에 OnAir 회차 일정을 만들고 고칩니다. 저장하는 정보는 OnAir가 만든 일정의 Google 일정 식별자·링크와
                  시작·종료 시각, 초대한 게스트 수, 캘린더 접근용 갱신 토큰(암호화 저장)입니다. 일정 제목(회차 이름),
                  본문(입장 링크), 진행자가 입력한 게스트 이메일은 일정을 만들 때 Google에 전달만 하고 따로 보관하지
                  않습니다. 연결하지 않은 진행자의 캘린더에는 접근하지 않으며, OnAir가 만들지 않은 일정을 저장하지
                  않습니다.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">오픈베타 신청서 항목 (2026-12-03 이전 신청분만)</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  채널·팟캐스트 이름, 녹화 예정 인원 수, 녹화 주기, 이용 목적·문의 메모(선택 입력). 2026-12-03부터 신청
                  단계를 없애 새로 받지 않으며, 이미 받은 신청서는 아래 계정 정보와 같은 기준으로 보관·파기합니다.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">진행자 설문 응답 (선택)</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  가입 직후와 첫 결과를 받은 뒤 한 번씩 묻는 설문의 응답: 주로 녹화하는 용도, 녹화 후 하는 일, 회의
                  기록에 쓰는 도구, 이용 환경(혼자·팀·회사), 녹화 인원·빈도, 알게 된 경로, OnAir가 없을 때 아쉬운 정도와
                  대신 쓸 도구. 모든 문항은 건너뛸 수 있고, 건너뛰어도 이용에 제한이 없습니다.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">녹화실 참가자 표시 이름 및 식별자</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  진행자·게스트가 입장 전 점검 화면에서 직접 입력한 표시 이름(닉네임), 서버가 회차 단위로 발급하는
                  참가자 식별자(<code className="font-mono text-zinc-300">participantId</code>) 및 재입장 복구용 토큰.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">녹화 미디어 조각 및 완성 결과 파일</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  참가자 브라우저에서 분리 녹화된 4초 단위 음성(마이크)·영상(카메라)·화면 공유 원본 조각, 트랙
                  메타데이터(시작·종료 시각, 해상도, MIME 형식), 서버에서 0초 싱크로 합친 완성 파일(
                  <code className="font-mono text-zinc-300">mic.wav</code>,{' '}
                  <code className="font-mono text-zinc-300">cam.mp4</code>,{' '}
                  <code className="font-mono text-zinc-300">screen-*.mp4</code>,{' '}
                  <code className="font-mono text-zinc-300">manifest.json</code>), 녹화 중 배경 흐림·없애기를 켠 참가자의 카메라
                  영상에서 배경만 처리한 사본(<code className="font-mono text-zinc-300">cam-blur.mp4</code>,{' '}
                  <code className="font-mono text-zinc-300">cam-nobg.mp4</code>). 배경 처리는 외부로 보내지 않고 OnAir의 미디어 워커 안에서 합니다.
                </p>
              </li>
              <li id="transcription" className="scroll-mt-20 rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">실시간 전사 대본</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  실시간 자막을 켠 회차에서는 녹화 중 각 참가자의 브라우저가 자기 마이크 음성을 음성 인식 처리자(AssemblyAI)로
                  직접 보내고, 돌아온 문장(말한 사람, 녹화 기준 시각, 내용)을 서비스에 저장합니다. 녹화를 시작하기 전과
                  음소거 중에는 보내지 않습니다. 진행자의 월 전사 사용 시간을 세기 위해 전사 세션 발급 시각도 기록합니다.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">필수 인증 쿠키 및 보안 로그</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  로그인 세션 유지를 위한 <code className="font-mono text-zinc-300">HttpOnly</code> 세션 쿠키, OAuth
                  상태 검증 쿠키, 비정상 요청 차단 및 장애 대응을 위한 접속 IP·요청 시각·오류 로그.
                </p>
              </li>
              <li className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-medium text-zinc-100">이용 행태 정보 (분석 쿠키)</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  랜딩·대시보드·문서·약관 화면에서 방문 페이지, 유입 경로, 클릭·스크롤 기록, 브라우저·기기 정보를 분석
                  쿠키로 수집합니다. 로그인한 진행자는 이메일이 아닌 내부 회원 번호로만 구분합니다.{' '}
                  <span className="text-zinc-200">녹화실과 결과 화면에서는 수집하지 않으며</span>, 게스트 참가자의 이용
                  행태는 수집하지 않습니다. 브라우저 설정에서 쿠키를 차단하거나 추적 차단 기능을 켜면 수집을 거부할 수
                  있고, 거부해도 서비스 이용에는 제한이 없습니다.
                </p>
              </li>
            </ul>
          </section>

          {/* 3. 개인정보의 수집·이용 목적 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">3. 개인정보의 수집 및 이용 목적</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>Google OIDC 로그인을 통한 진행자 본인 식별, 세션 유지 및 계정 상태 관리</li>
              <li>회차 생성·소유권 검증, 월간 이용 한도 확인, 게스트 초대 링크 및 참가자 업로드 권한 검증</li>
              <li>녹화실 실시간 통화 연결, 참가자별 원본 조각 저장, 0초 싱크 합치기 처리 및 결과 폴더 전달</li>
              <li>녹화 중 실시간 자막 표시, 회의 대본 생성 및 진행자의 월 전사 사용 시간 관리</li>
              <li>무단 접근·악용 방지, 서비스 안정성 모니터링, 오류 대응 및 이용자 문의·삭제 요청 처리</li>
              <li>방문 경로·기능 이용 흐름 통계 분석을 통한 화면 사용성 및 서비스 개선 (광고 목적 사용 없음)</li>
              <li>설문 응답으로 이용자 유형을 나눠 유형별 이용 흐름을 분석하고 서비스 방향을 정하는 데 활용</li>
              <li>
                진행자가 요청한 회차 일정을 진행자 본인의 Google 캘린더에 만들고 고치며, 진행자가 원할 때 게스트에게
                Google 초대 메일을 보내기 위해 (Google 캘린더를 연결한 경우)
              </li>
            </ul>
            <p className="mt-4 rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5 text-xs leading-relaxed text-zinc-400 break-keep">
              서비스는 Google API(로그인 및 Google Calendar API)를 통해 수신한 사용자 정보를 위 목적에만 사용하며 광고,
              제3자 판매 또는 AI 모델 학습에 사용하지 않고, 보안 사고 조사·법령 준수·이용자 요청이 있는 경우를 제외하고
              사람이 열람하지 않습니다. 서비스는{' '}
              <span className="text-zinc-200">Google API Services User Data Policy(Limited Use 요건 포함)</span>를
              준수합니다.
            </p>
          </section>

          {/* 4. 제3자 제공 및 처리 위탁 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              4. 개인정보의 제3자 제공 및 처리 위탁
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">
              서비스는 이용자의 개인정보를 제3자에게 판매하거나 마케팅 목적으로 제공하지 않습니다. 다만 원활한 서비스
              운영을 위해 아래 외부 인프라 제공자에게 필요한 범위 내에서 데이터 처리를 위탁·연동합니다. 모든 구간은
              HTTPS/TLS 암호화 통신으로 전송됩니다.
            </p>

            <div className="mt-4 space-y-2.5">
              {PROCESSORS.map((p) => (
                <div key={p.name} className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                  <div className="text-sm font-medium text-zinc-100">{p.name}</div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300 break-keep">{p.purpose}</p>
                  <p className="mt-1 text-xs text-zinc-500 break-keep">처리 항목: {p.scope}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 5. 보관 기간 및 파기 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">5. 보관 기간 및 파기 절차</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-mono text-xs text-zinc-500">녹화 원본 조각 (takes/)</div>
                <div className="mt-1.5 text-sm font-semibold text-zinc-100">업로드 후 최대 7일 보관 후 자동 파기</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  합치기 처리와 일시적 재시도를 위해 최대 7일간 보관한 뒤 저장소에서 영구 삭제됩니다.
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
                <div className="font-mono text-xs text-zinc-500">합치기 완성본 (results/)</div>
                <div className="mt-1.5 text-sm font-semibold text-zinc-100">생성 후 최대 14일 보관 후 자동 파기</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400 break-keep">
                  진행자가 결과 폴더를 내려받을 수 있도록 최대 14일간 보관한 뒤 자동 영구 삭제됩니다.
                </p>
              </div>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300 break-keep">
              <li>
                <strong className="font-medium text-zinc-100">계정·회차 메타데이터(설문 응답·이전 베타 신청서 포함):</strong> 서비스 이용 기간
                동안 보관하며, 이용자가 계정 탈퇴 또는 삭제를 요청하는 경우 본인 확인 후 지체 없이(원칙적으로 요청 접수
                후 7일 이내) 데이터베이스 기록과 잔여 저장 파일을 영구 파기합니다.
              </li>
              <li>
                <strong className="font-medium text-zinc-100">Google 캘린더 연결 정보:</strong> 대시보드에서 &apos;연결
                끊기&apos;를 누르거나 Google 계정에서 OnAir 권한을 취소하면 저장한 갱신 토큰을 즉시 지우고, 연결 끊기 시
                Google에도 권한 취소를 요청합니다. 회차와 일정의 연결 기록은 계정·회차 메타데이터와 같은 기준으로
                파기하며, 이미 진행자 캘린더에 만든 일정은 진행자 본인의 Google 캘린더 데이터로 남습니다.
                </li>
                <li>
                <strong className="font-medium text-zinc-100">실시간 전사 대본:</strong> 녹화 결과와 같이 저장 후 최대
                14일 보관한 뒤 자동 영구 삭제합니다. 전사 세션 발급 기록(시각·회차·참가자 식별자, 음성·문장 제외)은 월
                사용 시간 계산을 위해 최대 90일 보관합니다.
              </li>
              <li>
                <strong className="font-medium text-zinc-100">파기 방법:</strong> 전자적 파일과 DB 레코드는 복구할 수
                없는 기술적 방법으로 영구 삭제합니다.
              </li>
            </ul>
          </section>

          {/* 6. 이용자 권리 및 삭제 요청 연락처 */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#141418] p-6">
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              6. 이용자 권리 및 삭제 요청·문의처
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-300 break-keep">
              이용자(진행자 및 게스트 참가자 포함)는 언제든지 본인의 개인정보에 대해 열람, 정정, 처리 정지, 계정 탈퇴
              및 녹화 파일 즉시 삭제를 요청할 수 있습니다. 또한 Google 계정 보안 설정에서 언제든지{' '}
              <span className="font-mono text-zinc-200">OnAir</span>의 Google 로그인·캘린더 연동을 해제할 수 있습니다.
            </p>
            <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-200">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs text-zinc-500">개인정보 보호 · 삭제 요청 연락처</div>
                  <a
                    href="mailto:support@onair.so"
                    className="font-mono text-sm font-medium text-zinc-100 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/60"
                  >
                    support@onair.so
                  </a>
                </div>
              </div>
              <p className="text-xs text-zinc-400 break-keep sm:max-w-[300px] sm:text-right">
                가입 Google 이메일 또는 삭제 대상 회차 정보를 함께 보내주시면 본인 확인 후 신속히 처리합니다.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-white/[0.07] bg-[#09090B]">
        <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-zinc-500 sm:px-6">
          <span className="font-mono text-zinc-400">OnAir · 개인정보처리방침 v1.5</span>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-zinc-400 transition-colors hover:text-zinc-100">
              홈
            </Link>
            <Link href="/terms" className="text-zinc-400 transition-colors hover:text-zinc-100">
              이용약관
            </Link>
            <a
              href="mailto:support@onair.so"
              className="font-mono text-zinc-400 transition-colors hover:text-zinc-100"
            >
              support@onair.so
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
