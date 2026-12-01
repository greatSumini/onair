'use client';
// 화면 5 — 회차 결과(진행자). 올라온 트랙 현황과 받기 명령을 보여 준다. 시안: mockups/5-result.html
import { api } from '@/client/api';
import { deriveTakeSummary } from '@/shared/summary';

export interface ResultScreenProps {
  episodeId: string;
  token: string;
}

/**
 * - api.episodeStatus를 5초마다 다시 불러 갱신한다(진행 중인 업로드가 보이게). role이 host가 아니면 "진행자 링크로 열어 주세요".
 * - take 고르기(여러 개면 탭, 기본은 마지막). 요약 줄: 길이 · 최대 어긋남 · 용량 (deriveTakeSummary).
 * - 사람×트랙 표: 행=참가자(표시 이름), 열=마이크·카메라·화면 공유. 칸에는 조각 수·용량과 상태
 *   (완료: meta.chunkCount와 올라온 조각 수가 같음 / 올리는 중 / 끊김: take가 멈췄는데 chunkCount가 null).
 * - 받기 명령을 코드 블록 + [복사]로: `pnpm cli pull {episodeId}` (take가 여러 개면 `--take {takeId}`).
 *   시안의 "결과 폴더 받기" 버튼 자리다 — 웹 다운로드는 없다.
 */
export function ResultScreen(props: ResultScreenProps): React.ReactNode {
  void [props, api, deriveTakeSummary];
  throw new Error('미구현');
}
