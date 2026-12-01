'use client';
// 화면 공유 시험 — 입장 전에 창 하나를 골라 보게 해서 맥의 화면 기록 권한을 미리 받는다.
import { pickScreen } from '@/client/screen-share';

/**
 * 버튼 [화면 공유 시험] → pickScreen() → 성공하면 작은 미리보기를 3초 보여 주고 stop, "화면 공유 가능" 표시.
 * null이면 "창이나 탭을 골라 주세요", throw면 그 메시지를 그대로 보여 준다. 선택 사항이라 실패해도 입장을 막지 않는다.
 */
export function ScreenShareTest(): React.ReactNode {
  void pickScreen;
  throw new Error('미구현');
}
