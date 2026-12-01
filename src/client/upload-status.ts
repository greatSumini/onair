// 업로드 스냅숏을 "정상 / N초 밀림 / 끊김" 표시로 바꾸고, 다른 참가자가 보내 온 상태를 모아 둔다.
import type { UploadSnapshot, UploadState } from '@/shared/types';

export interface UploadStatusView {
  state: UploadState;
  /** 밀린 초(정수). ok면 0 */
  lagSec: number;
}

/** 이보다 오래 기다린 조각이 있으면 밀림으로 본다 */
const LAG_THRESHOLD_MS = 8_000;
/** 다른 참가자의 마지막 보고가 이보다 오래됐으면 끊김으로 본다 */
const PEER_STALE_MS = 10_000;

const OFFLINE: UploadStatusView = { state: 'offline', lagSec: 0 };

/**
 * online=false → offline. 가장 오래 기다린 조각이 8초 넘게 기다렸으면 lagging(lagSec = 올림한 초), 아니면 ok.
 * (조각 길이가 4초라 갓 나온 조각이 잠깐 기다리는 것은 정상이다)
 */
export function deriveUploadStatus(snapshot: UploadSnapshot): UploadStatusView {
  if (!snapshot.online) return { ...OFFLINE };
  if (snapshot.oldestPendingAgeMs > LAG_THRESHOLD_MS) {
    return { state: 'lagging', lagSec: Math.ceil(snapshot.oldestPendingAgeMs / 1000) };
  }
  return { state: 'ok', lagSec: 0 };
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
  const entries = new Map<string, { view: UploadStatusView; atMs: number; left: boolean }>();

  return {
    report(participantId, view) {
      // 나갔던 사람이 다시 보고하면 돌아온 것으로 본다
      entries.set(participantId, { view: { ...view }, atMs: now(), left: false });
    },
    markLeft(participantId) {
      // 보고가 한 번도 없던 사람은 get이 계속 null을 돌려주도록 기록을 만들지 않는다
      const entry = entries.get(participantId);
      if (entry) entry.left = true;
    },
    get(participantId) {
      const entry = entries.get(participantId);
      if (!entry) return null;
      if (entry.left || now() - entry.atMs > PEER_STALE_MS) return { ...OFFLINE };
      return { ...entry.view };
    },
  };
}

/** 화면 문구: '정상' | '8초 밀림' | '끊김' */
export function uploadStatusLabel(view: UploadStatusView): string {
  switch (view.state) {
    case 'ok':
      return '정상';
    case 'lagging':
      return `${view.lagSec}초 밀림`;
    case 'offline':
      return '끊김';
  }
}
