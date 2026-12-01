'use client';
// 화면 1 — 회차 만들기(진행자). 시안: mockups/1-new.html
import { api } from '@/client/api';

/**
 * - 관리 키: 주소의 `?key=`로 처음 한 번 받고 localStorage('podcast-room:admin-key')에 둔 뒤 주소에서 지운다. 없으면 키 입력칸만 보여 준다.
 * - 회차 이름 입력 → [만들기] → api.createEpisode → 진행자 링크·게스트 링크(location.origin + path)를 각각 [복사] 버튼과 함께 보여 준다.
 *   진행자 링크에는 "녹화 시작·정지 권한" 설명을 붙인다.
 * - 아래에 지난 회차 목록(api.listEpisodes): 이름, 만든 날짜, take 수, [진행자로 입장] [게스트 링크 복사] [결과 보기 → /{id}/result?t=…(진행자 토큰)].
 * - 401이면 저장한 키를 지우고 키 입력칸으로 돌아간다.
 */
export function HomeScreen(): React.ReactNode {
  void api;
  throw new Error('미구현');
}
