'use client';
// 화면 3 — 녹화실(모두). 시안: mockups/3-room.html
import type { Session } from '@/client/session';
import { uploadStatusLabel } from '@/client/upload-status';
import { formatDuration } from '@/shared/summary';

export interface RoomScreenProps {
  session: Session;
  onLeave: () => void;
}

export function RoomScreen(props: RoomScreenProps): React.ReactNode {
  void [props, uploadStatusLabel, formatDuration];
  throw new Error('미구현');
}
