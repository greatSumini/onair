// "/dashboard/settings" — 진행자 연동 설정 (Google 캘린더 · 완료 웹훅 · API 키).
import type { Metadata } from 'next';
import { DashboardSettingsScreen } from '@/screens/DashboardSettingsScreen';

export const metadata: Metadata = {
  title: '연동 설정 — OnAir',
  description: 'Google 캘린더 연결, 완료 웹훅, API 키를 관리하는 OnAir 진행자 설정입니다.',
  robots: { index: false },
};

export default function Page() {
  return <DashboardSettingsScreen />;
}
