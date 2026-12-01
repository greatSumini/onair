'use client';
// 화면 2 — 입장 전 점검(모두). 시안: mockups/2-check.html
import { isDesktopChrome, listDevices, onDeviceChange, openCam, openMic } from '@/client/devices';
import { DiskSpace } from '@/components/check/DiskSpace';
import { LevelMeter } from '@/components/check/LevelMeter';
import { MicTest } from '@/components/check/MicTest';
import { ScreenShareTest } from '@/components/check/ScreenShareTest';
import type { Role } from '@/shared/types';

export interface CheckResult {
  displayName: string;
  /** 열려 있는 트랙. 녹화실이 그대로 이어 쓴다(다시 열지 않는다) */
  mic: MediaStreamTrack;
  cam: MediaStreamTrack;
}

export interface CheckScreenProps {
  episodeName: string;
  role: Role;
  onReady: (result: CheckResult) => void;
}

/**
 * - Chrome이 아니면 "Chrome에서 열어 주세요" 안내만 보여 주고 입장 버튼을 막는다.
 * - 표시 이름(닉네임): localStorage('podcast-room:name')에서 불러오고 저장한다. 1~40자.
 * - 마이크·카메라 선택(select) + 카메라 미리보기 + LevelMeter. 장치를 바꾸면 이전 트랙을 stop 하고 새로 연다.
 *   고른 장치 id는 localStorage에 두고 다음에 먼저 고른다. 장치가 꽂히거나 빠지면 목록을 다시 읽는다.
 * - MicTest, ScreenShareTest, DiskSpace.
 * - [입장] — 이름과 두 트랙이 있어야 눌린다. 누르면 onReady. 이 화면이 사라질 때 트랙을 stop 하지 않는다(onReady로 넘긴 뒤에는 녹화실 소유).
 *   onReady 없이 언마운트되면 stop 한다.
 * - 권한 거부 등 오류는 화면에 한국어로 보여 주고 [다시 시도].
 */
export function CheckScreen(props: CheckScreenProps): React.ReactNode {
  void [props, isDesktopChrome, listDevices, onDeviceChange, openCam, openMic, DiskSpace, LevelMeter, MicTest, ScreenShareTest];
  throw new Error('미구현');
}
