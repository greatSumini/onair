import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { maskEmail, toOpsMessage } from './ops-alert';

const user = { id: 'u_1', name: '수민', email: 'sumin@example.com' };

describe('ops-alert', () => {
  it('이메일 앞부분을 가린다', () => {
    assert.equal(maskEmail('sumin@example.com'), 'su***@example.com');
    assert.equal(maskEmail('a@b.co'), 'a***@b.co');
    assert.equal(maskEmail('broken'), '***');
  });

  it('네 가지 알림을 Discord 메시지로 만든다', () => {
    type Msg = { username: string; embeds: { title: string; description: string; fields?: { value: string }[] }[] };
    const signup = toOpsMessage({ kind: 'signed_up', user }) as Msg;
    assert.equal(signup.username, 'OnAir');
    assert.equal(signup.embeds[0].title, '🆕 신규 가입');
    assert.equal(signup.embeds[0].description, '수민 (su***@example.com)');
    assert.ok(!JSON.stringify(signup).includes('sumin@'));

    const ep = toOpsMessage({ kind: 'episode_created', user, episodeId: 'e1', episodeName: 'EP1', usedThisMonth: 3 }) as Msg;
    assert.equal(ep.embeds[0].title, '📁 새 회차: EP1');
    const start = toOpsMessage({ kind: 'recording_started', user, episodeId: 'e1', episodeName: 'EP1', takeId: 't1' }) as Msg;
    assert.equal(start.embeds[0].title, '🔴 녹화 시작: EP1');
    const stop = toOpsMessage({ kind: 'recording_stopped', user, episodeId: 'e1', episodeName: 'EP1', takeId: 't1', durationMs: 3_725_000 }) as Msg;
    assert.equal(stop.embeds[0].fields?.[2].value, '1시간 2분 5초');
  });
});
