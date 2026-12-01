'use client';
// 디스크 여유 표시 — 조각을 올리기 전 탭 안 저장소에 잠깐 두므로 여유가 필요하다.
import { diskFreeBytes } from '@/client/devices';

/** "디스크 여유 약 NNN GB". 5GB 미만이면 경고 색과 "여유가 부족합니다" 문구. 알 수 없으면 "확인 불가" */
export function DiskSpace(): React.ReactNode {
  void diskFreeBytes;
  throw new Error('미구현');
}
