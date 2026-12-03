import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LOOP_ERROR_STREAK, createLoopErrorReporter, scrubPaths } from './sentry';

describe('worker sentry', () => {
  it('오류 문구의 경로·저장소 키를 지워 참가자 이름이 나가지 않게 한다', () => {
    assert.equal(
      scrubPaths('ffmpeg 실패: /Users/x/.worker-tmp/j_1/최원혁/screen-02.mp4 (code 1)'),
      'ffmpeg 실패: <path> (code 1)',
    );
    assert.equal(scrubPaths('업로드 실패 "results/261202-1e92/t01/최원혁/mic.wav"'), '업로드 실패 "<path>"');
    assert.equal(scrubPaths('fetch failed'), 'fetch failed');
  });

  it('같은 루프 오류가 연달아 LOOP_ERROR_STREAK번 나야 한 번 보낸다', () => {
    const sent: number[] = [];
    const r = createLoopErrorReporter((_e, streak) => sent.push(streak));
    const err = () => new Error('fetch failed');
    for (let i = 0; i < LOOP_ERROR_STREAK - 1; i++) r.failure(err());
    assert.deepEqual(sent, []);
    r.success();
    for (let i = 0; i < LOOP_ERROR_STREAK * 2; i++) r.failure(err());
    assert.deepEqual(sent, [LOOP_ERROR_STREAK]);
    r.failure(new Error('other'));
    for (let i = 0; i < LOOP_ERROR_STREAK; i++) r.failure(err());
    assert.deepEqual(sent, [LOOP_ERROR_STREAK, LOOP_ERROR_STREAK]);
  });
});
