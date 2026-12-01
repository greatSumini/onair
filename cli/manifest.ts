// 결과 폴더의 이름 규칙과 manifest.json 만들기.
import type { Episode, Manifest, ParticipantInfo } from '@/shared/types';
import type { AssembledFile } from './assemble';
import type { PulledTake } from './pull';

/** 파일 시스템에 쓸 수 있는 이름으로: / \ : * ? " < > | 와 제어 문자를 빼고, 공백 묶음은 '-'로, 앞뒤 점·공백 제거, 비면 'untitled'. 한글은 그대로 둔다 */
export function safeName(name: string): string {
  void name;
  throw new Error('미구현');
}

/** 회차 폴더 이름: safeName(episode.name). take가 여러 개인 회차에서 마지막이 아닌 take를 받을 때는 뒤에 `-t01`을 붙인다 */
export function episodeFolderName(episode: Episode, takeId: string): string {
  void [episode, takeId];
  throw new Error('미구현');
}

/** 참가자 id → 폴더 이름(safeName(displayName)). 같은 이름이 둘이면 들어온 순서대로 뒤에 -2, -3을 붙인다 */
export function participantFolders(participants: ParticipantInfo[]): Map<string, string> {
  void participants;
  throw new Error('미구현');
}

/**
 * durationMs = take가 멈췄으면 stoppedAtMs − startAtMs, 아니면 파일 중 가장 긴 (startOffsetMs + durationMs).
 * maxSkewMs = 마이크·카메라 파일의 |recordedSkewMs| 최댓값(없으면 0). 파일이 하나도 없는 참가자는 뺀다.
 */
export function buildManifest(pulled: PulledTake, files: AssembledFile[], folders: Map<string, string>): Manifest {
  void [pulled, files, folders];
  throw new Error('미구현');
}
