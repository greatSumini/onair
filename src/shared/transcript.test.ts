import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeTranscriptUsage,
  decideSttGrant,
  parseSegmentInputs,
  transcriptToSrt,
  type SttSessionRecord,
} from './transcript';

const min = 60_000;
const s = (episodeId: string, startMin: number, sec = 300): SttSessionRecord => ({
  episodeId,
  startedAtMs: startMin * min,
  grantedSec: sec,
});

test('같은 회차에서 여러 사람이 동시에 전사하면 회의 시간으로 한 번만 센다', () => {
  const usage = computeTranscriptUsage([s('e1', 0), s('e1', 0), s('e1', 0), s('e1', 5)]);
  assert.equal(usage.usedSec, 600);
});

test('세션을 갱신하며 겹친 구간은 한 번만 센다', () => {
  const usage = computeTranscriptUsage([s('e1', 0), s('e1', 4.75)]);
  assert.equal(usage.usedSec, 585);
});

test('다른 회차는 따로 더한다', () => {
  const usage = computeTranscriptUsage([s('e1', 0), s('e2', 0)]);
  assert.equal(usage.usedSec, 600);
});

test('한도를 넘긴 회차와 넘긴 뒤 쓴 시간을 기록한다', () => {
  const usage = computeTranscriptUsage([s('e1', 0), s('e2', 10), s('e2', 15)], 400);
  assert.equal(usage.overflowEpisodeId, 'e2');
  assert.equal(usage.overflowUsedSec, 500);
});

test('한도 안이면 허용', () => {
  assert.deepEqual(decideSttGrant(computeTranscriptUsage([s('e1', 0)], 600), 'e2'), { allow: true, overflow: false });
});

test('한도를 넘긴 그 회차는 2시간까지 더 허용하고 다른 회차는 거절', () => {
  const usage = computeTranscriptUsage([s('e1', 0), s('e1', 5)], 300);
  assert.deepEqual(decideSttGrant(usage, 'e1'), { allow: true, overflow: true });
  assert.deepEqual(decideSttGrant(usage, 'e2'), { allow: false, reason: 'quota_exceeded' });
});

test('한도에 딱 닿은 뒤 새로 시작하는 회차가 첫 초과 회차가 된다', () => {
  const usage = computeTranscriptUsage([s('e1', 0)], 300);
  assert.equal(usage.overflowEpisodeId, null);
  assert.deepEqual(decideSttGrant(usage, 'e2'), { allow: true, overflow: true });
});

test('초과 허용 2시간을 다 쓰면 그 회차도 거절', () => {
  const sessions = [s('e1', 0)];
  for (let i = 0; i < 25; i++) sessions.push(s('e1', 5 + i * 5));
  const usage = computeTranscriptUsage(sessions, 300);
  assert.equal(usage.overflowUsedSec, 7500);
  assert.deepEqual(decideSttGrant(usage, 'e1'), { allow: false, reason: 'quota_exceeded' });
});

test('문장 검증: 빈 글·역순 시각·초과 개수를 거절한다', () => {
  assert.deepEqual(parseSegmentInputs([{ startMs: 0, endMs: 10, text: ' 안녕 ' }]), [{ startMs: 0, endMs: 10, text: '안녕' }]);
  assert.equal(parseSegmentInputs([{ startMs: 0, endMs: 10, text: '  ' }]), null);
  assert.equal(parseSegmentInputs([{ startMs: 10, endMs: 0, text: 'a' }]), null);
  assert.equal(parseSegmentInputs([]), null);
});

test('SRT 시각 형식', () => {
  const srt = transcriptToSrt([{ participantId: 'p', speaker: '수민', startMs: 3_723_004, endMs: 3_724_000, text: '네' }]);
  assert.equal(srt, '1\n01:02:03,004 --> 01:02:04,000\n수민: 네\n');
});
