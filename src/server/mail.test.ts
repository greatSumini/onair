import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildApprovalEmail } from './mail';

const ctx = {
  appOrigin: 'https://podroom.now',
  monthlyEpisodeLimit: 10,
  maxParticipants: 4,
  resultRetentionDays: 14,
};

describe('buildApprovalEmail 승인 안내 메일', () => {
  it('이름·채널명을 HTML 이스케이프해 태그 주입을 막는다', () => {
    const { html } = buildApprovalEmail(
      { name: '<img src=x onerror=alert(1)>' },
      { channelName: '"채널"<script>alert(1)</script>' },
      ctx,
    );
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(html.includes('&lt;script&gt;'));
  });

  it('대시보드 링크와 베타 한도를 본문·텍스트판 모두에 싣는다', () => {
    const { html, text, subject } = buildApprovalEmail({ name: '김진행' }, { channelName: '테스트 팟캐스트' }, ctx);
    assert.ok(subject.includes('김진행'));
    for (const body of [html, text]) {
      assert.ok(body.includes('https://podroom.now/dashboard'));
      assert.ok(body.includes('월 10회'));
      assert.ok(body.includes('최대 4명'));
      assert.ok(body.includes('테스트 팟캐스트'));
    }
  });

  it('신청서가 없어도 만들어진다', () => {
    const { text } = buildApprovalEmail({ name: '' }, null, ctx);
    assert.ok(text.startsWith('진행자님'));
  });
});
