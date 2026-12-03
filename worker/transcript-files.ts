// 결과 폴더에 실시간 전사 대본을 넣는다(transcript.md · transcript.srt · transcript.json). 대본이 없으면 아무것도 만들지 않는다.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { listTranscript } from '@/server/transcripts';
import { transcriptToMarkdown, transcriptToSrt } from '@/shared/transcript';

export async function writeTranscriptFiles(
  outDir: string,
  episodeId: string,
  takeId: string,
  title: string,
  log: (line: string) => void,
): Promise<void> {
  try {
    const segments = await listTranscript(episodeId, takeId);
    if (segments.length === 0) return;
    await writeFile(join(outDir, 'transcript.md'), transcriptToMarkdown(title, segments));
    await writeFile(join(outDir, 'transcript.srt'), transcriptToSrt(segments));
    await writeFile(join(outDir, 'transcript.json'), JSON.stringify({ version: 1, segments }, null, 2));
    log(`대본 ${segments.length}문장을 결과 폴더에 넣었습니다`);
  } catch (error) {
    // 대본은 덤이다. 실패해도 녹화 결과는 그대로 낸다
    log(`대본을 만들지 못했습니다: ${error instanceof Error ? error.message : String(error)}`);
  }
}
