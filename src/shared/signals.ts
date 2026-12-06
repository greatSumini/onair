// 통화방 안에서 참가자끼리 주고받는 신호 규약(LiveKit 데이터 메시지). 녹화 시작·정지의 원본은 서버의 episode.json이고, 신호는 빠른 전달용이다.
import type { Take, UploadState } from './types';

export const SIGNAL_TOPIC = 'podcast-room';

export type Signal =
  /** 진행자가 녹화를 시작했다. 받은 사람은 take.startAtMs에 녹화기를 켠다 */
  | { type: 'take-start'; take: Take }
  /** 진행자가 녹화를 멈췄다 */
  | { type: 'take-stop'; take: Take }
  /** 내 업로드 상태. 2초마다 보낸다 */
  | { type: 'upload-status'; state: UploadState; lagSec: number }
  /** 내 실시간 전사 한 줄. final=false는 말하는 중인 임시 문장(같은 사람의 이전 임시 문장을 덮어쓴다). 시각은 녹화 0초 기준 ms */
  | { type: 'caption'; text: string; startMs: number; final: boolean }
  /** 채팅 한 줄. 회의 중에만 보이고 저장하지 않는다(늦게 들어온 사람은 이전 대화를 못 본다). 시각은 서버 시계 기준 ms */
  | { type: 'chat'; id: string; text: string; sentAtMs: number };

/** 채팅 한 줄 최대 글자 수 */
export const MAX_CHAT_LENGTH = 1000;

export function encodeSignal(signal: Signal): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(signal));
}

export function decodeSignal(payload: Uint8Array): Signal | null {
  try {
    const value = JSON.parse(new TextDecoder().decode(payload)) as Signal;
    return value && typeof value.type === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** 진행자가 누른 뒤 모두가 녹화기를 켤 때까지의 준비 시간 */
export const TAKE_START_LEAD_MS = 1500;
/** 녹화기 조각 길이 */
export const TIMESLICE_MS = 4000;
