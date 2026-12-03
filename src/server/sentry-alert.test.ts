import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { toDiscordMessage, verifySentrySignature } from './sentry-alert';

describe('sentry-alert', () => {
  it('서명이 맞을 때만 통과한다', () => {
    const body = '{"action":"created"}';
    const sig = createHmac('sha256', 's3cret').update(body).digest('hex');
    assert.equal(verifySentrySignature(body, sig, 's3cret'), true);
    assert.equal(verifySentrySignature(body, sig, 'other'), false);
    assert.equal(verifySentrySignature(body + ' ', sig, 's3cret'), false);
    assert.equal(verifySentrySignature(body, null, 's3cret'), false);
  });

  it('새 이슈·다시 열린 이슈만 Discord 메시지로 바꾼다', () => {
    const issue = { id: '1', shortId: 'ONAIR-WEB-1', title: 'TypeError: x', culprit: 'app/page', level: 'error', web_url: 'https://s/1', project: { slug: 'onair-web' } };
    const m = toDiscordMessage('issue', { action: 'created', data: { issue } }) as { embeds: { title: string; url: string }[] };
    assert.equal(m.embeds[0].title, '[새 오류] TypeError: x');
    assert.equal(m.embeds[0].url, 'https://s/1');
    assert.ok(toDiscordMessage('issue', { action: 'unresolved', data: { issue } }));
    assert.equal(toDiscordMessage('issue', { action: 'resolved', data: { issue } }), null);
    assert.equal(toDiscordMessage('installation', { action: 'created', data: {} }), null);
  });
});
