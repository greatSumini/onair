// "/dashboard" — 진행자 대시보드 및 베타 신청·대기 화면.
import type { Metadata } from 'next';
import { DashboardScreen } from '@/screens/DashboardScreen';

export const metadata: Metadata = {
  title: '진행자 대시보드 — podroom.now',
  description: '회차를 만들고 게스트 초대 링크를 발급하는 podroom.now 진행자 대시보드입니다.',
  robots: { index: false },
};

export default function Page() {
  return <DashboardScreen />;
}
