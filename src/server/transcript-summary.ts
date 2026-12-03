// 회의가 끝난 take의 대본을 Claude로 요약한다. 키가 없거나 실패하면 null(대본·알림은 요약 없이 나간다).
import Anthropic from '@anthropic-ai/sdk';
import { transcriptToMarkdown, type TranscriptSegment } from '@/shared/transcript';
import { loadEnv } from './env';

const SYSTEM = `너는 회의 기록을 정리하는 비서다. 실시간 음성 인식으로 받아 적은 회의 대본을 읽고 한국어 마크다운으로 요약한다.
대본에는 인식 오류(비슷한 소리의 엉뚱한 낱말, 군말)가 섞여 있다. 앞뒤 맥락으로 뜻을 바로잡아 읽되, 대본에 없는 내용을 지어내지 않는다.
형식:
- 첫 줄은 회의 전체를 한 문장으로 쓴다(제목·머리글 없이).
- 이어서 "## 주요 내용" 아래 3~7개 글머리표. 누가 무슨 말을 했는지 이름을 붙인다.
- 정한 것이 있으면 "## 결정한 것", 누가 하기로 한 일이 있으면 "## 할 일"(담당자: 할 일) 섹션을 더한다. 없으면 그 섹션은 뺀다.
- 대본이 너무 짧거나 내용이 없으면 한 줄로 그렇다고만 쓴다.
인사말이나 "요약:" 같은 머리말은 쓰지 않는다.`;

export async function summarizeTranscript(title: string, segments: TranscriptSegment[]): Promise<string | null> {
  const env = loadEnv().transcript;
  if (!env.anthropicKey || segments.length === 0) return null;
  const client = new Anthropic({ apiKey: env.anthropicKey, timeout: 90_000, maxRetries: 1 });
  try {
    const response = await client.messages.create({
      model: env.summaryModel,
      max_tokens: 4000,
      output_config: { effort: 'low' },
      system: SYSTEM,
      messages: [{ role: 'user', content: transcriptToMarkdown(title, segments) }],
    });
    if (response.stop_reason === 'refusal') {
      console.error('[summary] 요약 거절', response.stop_details?.category ?? null);
      return null;
    }
    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n')
      .trim();
    return text || null;
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error('[summary] Claude API 오류', error.status, error.message);
    else console.error('[summary] 요약 실패', error);
    return null;
  }
}
