// 업로드 스냅숏을 "정상 / N초 밀림 / 끊김" 표시로 바꾸고, 다른 참가자가 보내 온 상태를 모아 둔다.
import type { UploadSnapshot, UploadState } from '@/shared/types';

export interface UploadStatusView {
  state: UploadState;
  /** 밀린 초(정수). ok면 0 */
  lagSec: number;
}

/**
 * online=false → offline. 가장 오래 기다린 조각이 8초 넘게 기다렸으면 lagging(lagSec = 올림한 초), 아니면 ok.
 * (조각 길이가 4초라 갓 나온 조각이 잠깐 기다리는 것은 정상이다)
 */
export function deriveUploadStatus(snapshot: UploadSnapshot): UploadStatusView {
  void snapshot;
  throw new Error('미구현');
}

export interface PeerStatusBoard {
  /** 참가자가 보낸 upload-status 신호를 기록한다 */
  report(participantId: string, view: UploadStatusView): void;
  /** 참가자가 방을 나갔다 → offline으로 남긴다 */
  markLeft(participantId: string): void;
  /** 마지막 보고가 10초보다 오래됐으면 offline으로 본다. 보고가 한 번도 없으면 null */
  get(participantId: string): UploadStatusView | null;
}

export function createPeerStatusBoard(now: () => number = Date.now): PeerStatusBoard {
  void now;
  throw new Error('미구현');
}

/** 화면 문구: '정상' | '8초 밀림' | '끊김' */
export function uploadStatusLabel(view: UploadStatusView): string {
  void view;
  throw new Error('미구현');
}
