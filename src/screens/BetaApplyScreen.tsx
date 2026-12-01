'use client';
// 로그인 후 미승인(pending/rejected) 유저에게 보이는 오픈베타 신청서 · 승인 대기 화면.
import { api } from '@/client/api';
import { TopBar } from '@/components/ui/TopBar';
import type { BetaApplication, User } from '@/shared/types';

export interface BetaApplyScreenProps {
  user: User;
  application: BetaApplication | null;
  onSubmitted: (application: BetaApplication) => void;
  onLogout: () => Promise<void>;
}

export function BetaApplyScreen(_props: BetaApplyScreenProps): React.ReactNode {
  void api;
  void TopBar;
  return null;
}
