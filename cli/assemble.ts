// 받은 조각을 ffmpeg로 편집용 파일로 만든다: 사람별 mic.wav · cam.mp4 · screen-NN.mp4. 마이크·카메라는 take 0초에 맞춘다.
import type { ManifestFile } from '@/shared/types';
import type { PulledTake } from './pull';

export interface AssembledFile extends ManifestFile {
  participantId: string;
}

export interface AssembleOptions {
  /** 결과 폴더(회차 폴더). 그 아래 {사람 폴더}/mic.wav … */
  outDir: string;
  /** 참가자 id → 폴더 이름 (manifest.ts의 participantFolders) */
  folders: Map<string, string>;
  /** 조각을 이어 붙인 중간 파일을 둘 폴더 */
  workDir: string;
  onLog?: (line: string) => void;
}

/**
 * 트랙마다: 조각 파일을 번호 순으로 바이트 그대로 이어 붙여 workDir에 원본 파일 하나를 만든 뒤 ffmpeg로 바꾼다.
 * docs/research/notes.md에 실측한 명령줄이 있다 — 그대로 따른다.
 *
 * mic → {folder}/mic.wav (48kHz, 16bit, mono)
 *   - 한 사람의 mic 트랙이 여러 개면(재입장) 각 트랙을 (startedAtMs − take.startAtMs) 만큼 늦춰 한 파일로 합친다(사이 구간은 무음).
 *   - 길이는 take 길이(stoppedAtMs − startAtMs)에 맞춘다: 모자라면 무음으로 채우고 넘치면 자른다. take가 안 멈췄으면 있는 만큼.
 *   - 트랙이 0초보다 먼저 시작했으면(음수) 그만큼 앞을 잘라낸다.
 * cam → {folder}/cam.mp4 (H.264, 고정 30fps, 소리 없음, h264_videotoolbox · 품질은 원본 비트레이트의 약 1.5배)
 *   - mic과 같은 규칙으로 0초 맞춤. 앞·사이·뒤 빈 구간은 검은 화면. 여러 트랙이면 순서대로 이어 한 파일로.
 * screen → {folder}/screen-NN.mp4 (H.264, 고정 30fps, 소리가 있으면 AAC로 포함) — 트랙마다 파일 하나, 0초 맞춤 없이 공유 구간만.
 *   - startOffsetMs = startedAtMs − take.startAtMs. NN은 그 사람의 화면 공유를 시작 시각 순으로 01부터.
 *
 * 각 결과 파일을 ffprobe로 재서 durationMs를 채운다. recordedSkewMs는 그 사람 첫 트랙의 startedAtMs − take.startAtMs.
 * 빠진 조각이 있거나 complete=false인 트랙은 warnings에 사람이 읽을 문장으로 적는다(있는 데까지만 쓴다).
 * 조각이 하나도 없는 트랙은 건너뛰고 onLog로 알린다. ffmpeg가 실패하면 stderr 끝부분을 넣어 throw.
 */
export async function assembleTake(pulled: PulledTake, options: AssembleOptions): Promise<AssembledFile[]> {
  void [pulled, options];
  throw new Error('미구현');
}

/** ffmpeg·ffprobe가 PATH에 있는지. 없으면 설치 안내 문장을 넣어 throw */
export async function ensureFfmpeg(): Promise<void> {
  throw new Error('미구현');
}
