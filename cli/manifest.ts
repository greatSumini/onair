// 결과 폴더의 이름 규칙과 manifest.json 만들기.
import type { Episode, Manifest, ManifestFile, ManifestParticipant, ParticipantInfo } from '@/shared/types';
import type { AssembledFile } from './assemble';
import type { PulledTake } from './pull';

/** 파일 시스템에 쓸 수 있는 이름으로: / \ : * ? " < > | 와 제어 문자를 빼고, 공백 묶음은 '-'로, 앞뒤 점·공백 제거, 비면 'untitled'. 한글은 그대로 둔다 */
export function safeName(name: string): string {
  const cleaned = name
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  return cleaned || 'untitled';
}

/** 회차 폴더 이름: safeName(episode.name). take가 여러 개인 회차에서 마지막이 아닌 take를 받을 때는 뒤에 `-t01`을 붙인다 */
export function episodeFolderName(episode: Episode, takeId: string): string {
  const base = safeName(episode.name);
  const last = episode.takes.at(-1);
  if (episode.takes.length > 1 && last && last.id !== takeId) return `${base}-${safeName(takeId)}`;
  return base;
}

/** 참가자 id → 폴더 이름(safeName(displayName)). 같은 이름이 둘이면 들어온 순서대로 뒤에 -2, -3을 붙인다 */
export function participantFolders(participants: ParticipantInfo[]): Map<string, string> {
  const folders = new Map<string, string>();
  const used = new Set<string>();
  const ordered = [...participants].sort((a, b) => a.joinedAtMs - b.joinedAtMs);
  for (const p of ordered) {
    if (folders.has(p.id)) continue;
    const base = safeName(p.displayName);
    let name = base;
    // 대소문자만 다른 이름도 맥 파일 시스템에서는 같은 폴더라 소문자로 비교한다
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base}-${n}`;
    used.add(name.toLowerCase());
    folders.set(p.id, name);
  }
  return folders;
}

/**
 * durationMs = take가 멈췄으면 stoppedAtMs − startAtMs, 아니면 파일 중 가장 긴 (startOffsetMs + durationMs).
 * maxSkewMs = 마이크·카메라 파일의 |recordedSkewMs| 최댓값(없으면 0). 파일이 하나도 없는 참가자는 뺀다.
 */
export function buildManifest(pulled: PulledTake, files: AssembledFile[], folders: Map<string, string>): Manifest {
  const { take, episode } = pulled;
  const durationMs =
    take.stoppedAtMs !== null
      ? take.stoppedAtMs - take.startAtMs
      : files.reduce((max, f) => Math.max(max, f.startOffsetMs + f.durationMs), 0);
  const maxSkewMs = files
    .filter((f) => f.kind === 'mic' || f.kind === 'cam')
    .reduce((max, f) => Math.max(max, Math.abs(f.recordedSkewMs)), 0);

  const participants: ManifestParticipant[] = [];
  for (const p of pulled.participants) {
    const own = files.filter((f) => f.participantId === p.id);
    if (own.length === 0) continue;
    participants.push({
      id: p.id,
      displayName: p.displayName,
      role: p.role,
      folder: folders.get(p.id) ?? safeName(p.displayName),
      files: own.map(({ participantId: _drop, ...file }): ManifestFile => {
        void _drop;
        return file;
      }),
    });
  }

  return {
    version: 1,
    episode: { id: episode.id, name: episode.name },
    take,
    durationMs,
    maxSkewMs,
    participants,
    generatedAtMs: Date.now(),
  };
}
