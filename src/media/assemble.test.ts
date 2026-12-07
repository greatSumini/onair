import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runProcess } from './assemble';

describe('runProcess stall timeout · hard timeout · AbortSignal 제어', () => {
  it('정상 종료되는 자식 프로세스는 resolve한다', async () => {
    await runProcess(process.execPath, ['-e', 'process.stdout.write("ok\\n"); process.exit(0);'], {
      stallTimeoutMs: 2_000,
      hardTimeoutMs: 5_000,
    });
  });

  it('0이 아닌 코드로 종료하면 stderr와 함께 reject한다', async () => {
    await assert.rejects(
      () => runProcess(process.execPath, ['-e', 'console.error("boom"); process.exit(2);'], { stallTimeoutMs: 2_000 }),
      /종료 코드 2[\s\S]*boom/,
    );
  });

  it('stallTimeoutMs 동안 stdout 진행 출력이 없으면 걸린 자식 프로세스를 kill하고 reject한다', async () => {
    const started = Date.now();
    await assert.rejects(
      () =>
        runProcess(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], {
          stallTimeoutMs: 250,
          hardTimeoutMs: 10_000,
        }),
      /멈춰 중단/,
    );
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 4_000, `30초 대기 프로세스가 stallTimeoutMs로 신속히 종료되어야 한다 (elapsed=${elapsed}ms)`);
  });

  it('stdout 진행 출력이 계속 들어오면 stall 타이머가 리셋되어 정상 완료된다', async () => {
    const script = `
      let n = 0;
      const t = setInterval(() => {
        process.stdout.write('frame=' + (++n) + '\\n');
        if (n >= 5) { clearInterval(t); process.exit(0); }
      }, 80);
    `;
    await runProcess(process.execPath, ['-e', script], {
      stallTimeoutMs: 250,
      hardTimeoutMs: 5_000,
    });
  });

  it('stdout 출력이 계속 들어와도 hardTimeoutMs를 넘기면 자식 프로세스를 kill하고 reject한다', async () => {
    const script = `setInterval(() => process.stdout.write('tick\\n'), 40);`;
    const started = Date.now();
    await assert.rejects(
      () =>
        runProcess(process.execPath, ['-e', script], {
          stallTimeoutMs: 5_000,
          hardTimeoutMs: 300,
        }),
      /최대 제한 시간/,
    );
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 4_000, `hardTimeoutMs 초과 시 즉시 종료되어야 한다 (elapsed=${elapsed}ms)`);
  });

  it('AbortSignal이 abort되면 걸린 자식 프로세스를 kill하고 reject한다', async () => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error('SIGTERM')), 150);
    const started = Date.now();
    try {
      await assert.rejects(
        () =>
          runProcess(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], {
            signal: ac.signal,
            stallTimeoutMs: 10_000,
            hardTimeoutMs: 30_000,
          }),
        /SIGTERM/,
      );
    } finally {
      clearTimeout(timer);
    }
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 4_000, `AbortSignal 중단 시 신속히 종료되어야 한다 (elapsed=${elapsed}ms)`);
  });

  it('이미 aborted된 AbortSignal이면 프로세스를 띄우지 않고 즉시 reject한다', async () => {
    const ac = new AbortController();
    ac.abort(new Error('already-aborted'));
    await assert.rejects(
      () => runProcess(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { signal: ac.signal }),
      /already-aborted/,
    );
  });
});

describe('cameraBackgroundMode', () => {
  it('배경 처리를 켠 트랙이 없으면 null, 있으면 가장 늦게 시작한 트랙의 처리', async () => {
    const { cameraBackgroundMode } = await import('./background');
    assert.equal(cameraBackgroundMode([{ startedAtMs: 1 }, { startedAtMs: 2 }]), null);
    assert.equal(cameraBackgroundMode([{ startedAtMs: 1, background: 'blur' }, { startedAtMs: 2 }]), 'blur');
    assert.equal(
      cameraBackgroundMode([{ startedAtMs: 5, background: 'hide' }, { startedAtMs: 2, background: 'blur' }]),
      'hide',
    );
  });
});
