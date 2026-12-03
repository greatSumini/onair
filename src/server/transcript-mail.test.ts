import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TranscriptView } from '@/shared/transcript';
import { buildTranscriptReadyMail, summaryToHtml } from './transcript-mail';

const view = (over: Partial<TranscriptView> = {}): TranscriptView => ({
  episodeId: 'e1',
  takeId: 't01',
  state: 'ready',
  summary: '한 줄 요약\n## 주요 내용\n- **수민**: <script>',
  speakers: ['수민', '원혁'],
  segments: [{ participantId: 'p', speaker: '수민', startMs: 0, endMs: 900, text: '안녕 <b>' }],
  markdown: '',
  resultPageUrl: 'https://onair.so/e1/result',
  ...over,
});

test('요약 마크다운: 머리글·글머리표를 살리고 HTML은 이스케이프한다', () => {
  const html = summaryToHtml('첫 줄\n## 결정한 것\n- **A**: <x>');
  assert.match(html, /<p[^>]*>첫 줄<\/p>/);
  assert.match(html, /결정한 것<\/div>/);
  assert.match(html, /<li[^>]*><strong[^>]*>A<\/strong>: &lt;x&gt;<\/li>/);
  assert.doesNotMatch(html, /<x>/);
});

test('대본 준비 메일: 대본 글을 이스케이프하고 결과 페이지 링크를 넣는다', () => {
  const mail = buildTranscriptReadyMail('EP03', view(), null);
  assert.equal(mail.subject, '[OnAir] EP03 회의 요약과 대본이 준비됐어요');
  assert.match(mail.html, /안녕 &lt;b&gt;/);
  assert.doesNotMatch(mail.html, /<script>/);
  assert.match(mail.html, /href="https:\/\/onair\.so\/e1\/result"/);
  assert.doesNotMatch(mail.text, /남았어요/);
});

test('전사 시간이 20% 이하로 남았으면 같은 메일에 남은 분을 알린다', () => {
  const quota = { usedSec: 15_000, limitSec: 18_000, overflowEpisodeId: null, overflowUsedSec: 0, low: true };
  const mail = buildTranscriptReadyMail('EP03', view({ summary: null }), quota);
  assert.match(mail.text, /50분 남았어요/);
  assert.match(mail.text, /요약은 만들지 못했어요/);
});
