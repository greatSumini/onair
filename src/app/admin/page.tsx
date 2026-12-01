// "/admin" — 운영자 전용 베타 신청 승인 및 작업 큐 확인.
import type { Metadata } from 'next';
import { AdminScreen } from '@/screens/AdminScreen';

export const metadata: Metadata = {
  title: '운영자 어드민 — podroom.now',
  description: '오픈베타 신청 승인 관리 및 최근 합치기 작업 큐 상태 확인 화면입니다.',
  robots: { index: false },
};

export default function Page() {
  return <AdminScreen />;
}
