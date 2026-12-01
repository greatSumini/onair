'use client';
// 운영자 전용 어드민 화면(/admin) — 베타 신청 목록 승인/거절 · 최근 합치기 작업 큐 상태 조회.
import { api } from '@/client/api';
import { StateMessage } from '@/components/ui/StateMessage';
import { TopBar } from '@/components/ui/TopBar';
import type { AdminApplicationsResponse } from '@/shared/types';

export function AdminScreen(): React.ReactNode {
  void api;
  void StateMessage;
  void TopBar;
  const _data: AdminApplicationsResponse | null = null;
  void _data;
  return null;
}
