'use client';
// 회차 링크로 들어온 사람의 흐름: 입장 전 점검 → 녹화실 → 녹화 끝. 장치·녹화 상태를 잃지 않게 한 페이지 안에서 화면만 바꾼다.
import { api } from '@/client/api';
import { startSession } from '@/client/session';
import { CheckScreen } from './CheckScreen';
import { DoneScreen } from './DoneScreen';
import { RoomScreen } from './RoomScreen';

export interface EpisodeFlowProps {
  episodeId: string;
  token: string;
}

export function EpisodeFlow(props: EpisodeFlowProps): React.ReactNode {
  void [props, api, startSession, CheckScreen, DoneScreen, RoomScreen];
  throw new Error('미구현');
}
