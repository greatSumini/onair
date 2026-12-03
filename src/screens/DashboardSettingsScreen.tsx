'use client';
// 연동 설정(/dashboard/settings) — Google 캘린더 연결 · 완료 웹훅 · API 키. 회차 목록 화면에서 분리했다.
import { pick, useEnglish } from '@/client/display-lang';
import { ApiKeysCard } from '@/components/dashboard/ApiKeysCard';
import { CalendarConnectionCard } from '@/components/dashboard/CalendarConnectionCard';
import { HostShell } from '@/components/dashboard/HostShell';
import { WebhookSettingsCard } from '@/components/dashboard/WebhookSettingsCard';

export function DashboardSettingsScreen(): React.ReactNode {
  const L = pick(useEnglish());
  return (
    <HostShell tab="settings">
      {() => (
        <main className="mx-auto w-full max-w-[820px] flex-1 px-6 pt-10 pb-16">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">{L('연동 설정', 'Integrations')}</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {L(
              'Google 캘린더, AI 에이전트 웹훅, API · MCP · CLI 키를 관리합니다.',
              'Manage Google Calendar, the completion webhook, and API · MCP · CLI keys.',
            )}
          </p>
          {/* Google 캘린더 연결 (심사 전에는 운영자만 보인다) */}
          <CalendarConnectionCard />
          <WebhookSettingsCard />
          <ApiKeysCard />
        </main>
      )}
    </HostShell>
  );
}
