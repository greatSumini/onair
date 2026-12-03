// "/pricing" — 오픈베타 한도와 자주 묻는 질문. 결제는 아직 없어(docs/PLAN.md 범위 밖) 가격 숫자를 싣지 않는다.
import type { Metadata } from 'next';
import { PageIntro } from '@/components/site/PageIntro';
import { PricingPlans } from '@/components/site/PricingPlans';
import { SiteShell } from '@/components/site/SiteShell';

export const metadata: Metadata = {
  title: 'Pricing — OnAir',
  description: 'OnAir는 오픈베타 동안 무료입니다. 한 달 회차 10개, 회차당 최대 4명, 결과 폴더 14일 보관.',
};

const FAQ = [
  {
    q: '한도를 넘으면 어떻게 되나요?',
    a: '그 달에는 새 회차를 만들 수 없습니다. 이미 만든 회차와 결과물은 그대로 씁니다. 회차 수는 한국 시간 매월 1일 0시에 다시 셉니다.',
  },
  {
    q: '녹화 파일은 언제 지워지나요?',
    a: '합쳐진 결과 폴더는 14일, 업로드된 원본 조각은 7일 동안 보관합니다. 기간 안에 내려받거나 완료 웹훅으로 내 저장소에 옮겨 두세요.',
  },
  {
    q: '게스트도 계정이 있어야 하나요?',
    a: '아니요. 진행자만 Google로 로그인하고, 게스트는 초대 링크를 Chrome으로 열면 바로 들어옵니다. 월 한도는 진행자가 만든 회차 수만 셉니다.',
  },
  {
    q: '왜 Chrome 데스크톱만 되나요?',
    a: '브라우저마다 녹화 형식과 안정성이 달라, 한 시간 넘는 녹화를 확실히 지키려고 Chrome 데스크톱으로 맞췄습니다.',
  },
  {
    q: '오픈베타가 끝나면 유료가 되나요?',
    a: '정식 요금은 아직 정하지 않았습니다. 정해지면 이 페이지에 먼저 올립니다.',
  },
] as const;

export default function PricingPage() {
  return (
    <SiteShell>
      <PageIntro eyebrow="PRICING" title="오픈베타 동안 무료로 씁니다.">
        가입하면 바로 회차를 만들 수 있습니다. 한도보다 많이 써야 하면 알려 주세요.
      </PageIntro>

      <section className="mx-auto w-full max-w-[880px] px-5 py-16 sm:px-6">
        <PricingPlans />
      </section>

      <section className="mx-auto w-full max-w-[880px] px-5 pb-24 sm:px-6">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">자주 묻는 질문</h2>
        <dl className="mt-6 divide-y divide-white/[0.07] border-y border-white/[0.07]">
          {FAQ.map((item) => (
            <div key={item.q} className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[260px_1fr] sm:gap-6">
              <dt className="text-sm font-medium text-zinc-100 break-keep">{item.q}</dt>
              <dd className="text-sm leading-relaxed text-zinc-400 break-keep">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </SiteShell>
  );
}
