import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BetaApplication, User } from '@/shared/types';
import { buildBetaApplicationPayload } from './discord';

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'u_discord_1',
    googleSub: 'sub_1',
    email: 'host@example.com',
    name: '진행자',
    picture: null,
    status: 'pending',
    isAdmin: false,
    createdAtMs: 1_700_000_000_000,
    approvedAtMs: null,
    ...overrides,
  };
}

function makeApplication(overrides: Partial<BetaApplication> = {}): BetaApplication {
  return {
    userId: 'u_discord_1',
    channelName: '테스트 팟캐스트',
    peopleCount: 3,
    frequency: '주 1회',
    note: '',
    createdAtMs: 1_700_000_000_000,
    ...overrides,
  };
}

describe('buildBetaApplicationPayload Discord 멘션 방어', () => {
  it('allowed_mentions.parse를 빈 배열로 고정하고 @everyone / @here / 역할 멘션을 무해화한다', () => {
    const payload = buildBetaApplicationPayload(
      makeUser({ name: '@everyone 공격자', email: 'attacker@here.example' }),
      makeApplication({
        channelName: '@here 채널\n- 위조된 줄',
        frequency: '주 1회 @everyone',
        note: '안녕하세요 <@&123456789> @everyone @here 테스트',
      }),
    );

    assert.deepEqual(payload.allowed_mentions, { parse: [] });
    assert.equal(payload.content.includes('@everyone'), false);
    assert.equal(payload.content.includes('@here'), false);
    assert.equal(payload.content.includes('<@&123456789>'), false);
    assert.ok(payload.content.includes('@\u200beveryone'));
    assert.ok(payload.content.includes('@\u200bhere'));
    assert.equal(payload.content.includes('\n- 위조된 줄'), false);
    assert.ok(payload.content.length <= 1900);
  });

  it('메모가 비어 있으면 메모 줄을 생략하고, 있으면 포함한다', () => {
    const withoutNote = buildBetaApplicationPayload(makeUser(), makeApplication({ note: '   ' }));
    assert.equal(withoutNote.content.includes('- 메모:'), false);

    const withNote = buildBetaApplicationPayload(makeUser(), makeApplication({ note: '주간 녹화 예정' }));
    assert.ok(withNote.content.includes('- 메모: 주간 녹화 예정'));
  });
});
