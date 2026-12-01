'use client';
// 화면 4 — 녹화 끝(모두). 업로드가 끝날 때까지 창을 닫지 말라고 알린다. 시안: mockups/4-uploading.html
import type { TrackProgress, UploadState } from '@/shared/types';

export interface DoneScreenProps {
  episodeName: string;
  tracks: TrackProgress[];
  /** 모든 트랙이 done */
  allDone: boolean;
  uploadState: UploadState;
  /** 진행자에게만 보이는 [회차 결과 보기] 경로. 게스트는 null */
  resultPath: string | null;
  /** [녹화실로 돌아가기] — 통화는 계속 이어져 있다 */
  onBack: () => void;
}

/**
 * - allDone 전: 큰 글씨 "업로드 중 — 창을 닫지 마세요" + 트랙별 진행률 막대(마이크 / 카메라 / 화면 공유 N, 올린 용량 / 전체 용량).
 *   uploadState가 offline이면 "인터넷 연결이 끊겼습니다. 다시 연결되면 이어서 올립니다".
 * - allDone 후: "업로드 완료 — 창을 닫아도 됩니다".
 * - allDone 전에는 beforeunload로 닫기 확인을 띄운다.
 * - 트랙 이름 표기: kind와 trackId 번호로 '마이크', '카메라', '화면 공유 1'. 같은 종류가 여러 개면(재입장) '마이크 2'.
 */
export function DoneScreen(props: DoneScreenProps): React.ReactNode {
  void props;
  throw new Error('미구현');
}
