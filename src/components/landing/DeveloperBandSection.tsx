'use client';
// 메인 랜딩의 개발자 띠 — API·MCP·CLI·완료 웹훅을 한 화면으로 소개하고 /docs로 보낸다.
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { MotionReveal } from './primitives/MotionReveal';

const SAMPLE = `$ onair create "EP03 · AI 커닝페이퍼"
회차를 만들었습니다: EP03 · AI 커닝페이퍼 (261201-k3f9)
진행자 입장 (로그인된 본인이 Chrome으로): https://onair.so/261201-k3f9
게스트 초대 링크 (7일 유효, 그대로 전달): https://onair.so/261201-k3f9?t=…

# … 녹화 …

$ onair assemble 261201-k3f9 --wait
$ onair download 261201-k3f9 --out ./ep03
결과 폴더: ./ep03`;

const ENTRIES = [
  ['MCP', 'Claude·Cursor에 주소 하나로 연결'],
  ['CLI', '설치 한 줄, Node.js 없이'],
  ['REST API', '같은 키 · 같은 한도'],
  ['완료 웹훅', 'n8n · Make · 자체 서버로 결과 전달'],
] as const;

export function DeveloperBandSection() {
  return (
    <section className="border-t border-white/[0.06] bg-[#0B0B0E]/75">
      <div className="mx-auto grid w-full max-w-[1080px] grid-cols-1 items-center gap-10 px-5 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1fr_1.1fr]">
        <MotionReveal>
          <p className="font-mono text-xs tracking-[0.14em] text-zinc-500">FOR DEVELOPERS · AGENTS</p>
          <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-50 break-keep sm:text-[36px] sm:leading-[1.16]">
            회차 만들기부터 결과 받기까지, 화면 없이.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 break-keep sm:text-base">
            에이전트와 스크립트가 방을 만들고, 녹화가 끝나면 사람별 폴더를 받아 갑니다. 녹화 시작·정지만은 참가자가 보는
            화면에서 합니다.
          </p>
          <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ENTRIES.map(([name, desc]) => (
              <li key={name} className="rounded-xl border border-white/[0.07] bg-[#101014] px-3.5 py-2.5">
                <div className="font-mono text-[11px] text-zinc-300">{name}</div>
                <div className="mt-0.5 text-xs text-zinc-500 break-keep">{desc}</div>
              </li>
            ))}
          </ul>
          <Link
            href="/docs"
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-[#131318] px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-zinc-100"
          >
            Developer Docs 보기
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </MotionReveal>

        <MotionReveal delay={0.06}>
          <pre className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#09090B] p-5 font-mono text-[12px] leading-relaxed text-zinc-300 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
            {SAMPLE}
          </pre>
        </MotionReveal>
      </div>
    </section>
  );
}
