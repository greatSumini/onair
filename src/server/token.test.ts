import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sanitizeNextPath } from './auth';
import {
  PARTICIPANT_RECOVERY_GRACE_MS,
  guestInvitePath,
  safeEqual,
  signGuestInviteToken,
  signParticipantToken,
  verifyGuestInviteToken,
  verifyParticipantToken,
  verifyParticipantTokenForRecovery,
} from './token';

describe('token 서명·검증·복구 및 safeEqual / sanitizeNextPath', () => {
  it('게스트 초대 토큰은 유효 기간 내 검증되고 만료·변조 시 null을 반환한다', () => {
    const now = 1_700_000_000_000;
    const token = signGuestInviteToken({
      episodeId: 'ep-guest-1',
      inviteVersion: 2,
      expMs: now + 60_000,
    });

    const ok = verifyGuestInviteToken(token, now);
    assert.deepEqual(ok, {
      episodeId: 'ep-guest-1',
      role: 'guest',
      inviteVersion: 2,
      expMs: now + 60_000,
    });

    // 만료 경계(expMs <= nowMs)
    assert.equal(verifyGuestInviteToken(token, now + 60_000), null);
    assert.equal(verifyGuestInviteToken(token, now + 60_001), null);

    // 서명 변조
    const [body, mac] = token.split('.');
    const flippedMac = `${mac.slice(0, -1)}${mac.endsWith('A') ? 'B' : 'A'}`;
    assert.equal(verifyGuestInviteToken(`${body}.${flippedMac}`, now), null);

    // 페이로드 변조
    const fakeBody = Buffer.from(JSON.stringify({ e: 'ep-other', v: 2, x: now + 60_000 })).toString('base64url');
    assert.equal(verifyGuestInviteToken(`${fakeBody}.${mac}`, now), null);

    // guestInvitePath 경로 내 토큰도 검증 가능
    const path = guestInvitePath('ep-guest-1', 3, now + 10_000);
    const extracted = new URL(`http://localhost${path}`).searchParams.get('t');
    assert.equal(verifyGuestInviteToken(extracted, now)?.inviteVersion, 3);
  });

  it('참가자 토큰은 만료 전 verifyParticipantToken이 통과하고, 만료 후 7일 이내만 recovery가 허용된다', () => {
    const issuedAt = 1_700_000_000_000;
    const expMs = issuedAt + 6 * 3600_000;
    const token = signParticipantToken({
      episodeId: 'ep-rec-1',
      participantId: 'g_abc123def456',
      role: 'guest',
      expMs,
    });

    // 만료 전: 일반 검증·복구 모두 통과
    const live = verifyParticipantToken(token, issuedAt + 1000);
    assert.equal(live?.participantId, 'g_abc123def456');
    assert.equal(verifyParticipantTokenForRecovery(token, PARTICIPANT_RECOVERY_GRACE_MS, issuedAt + 1000)?.participantId, 'g_abc123def456');

    // 만료 3일 후: 일반 검증은 null, 7일 복구 검증은 기존 participantId 복구
    const after3Days = expMs + 3 * 24 * 3600_000;
    assert.equal(verifyParticipantToken(token, after3Days), null);
    const recovered = verifyParticipantTokenForRecovery(token, PARTICIPANT_RECOVERY_GRACE_MS, after3Days);
    assert.deepEqual(recovered, {
      episodeId: 'ep-rec-1',
      participantId: 'g_abc123def456',
      role: 'guest',
      expMs,
    });

    // 만료 정확히 7일 후: 허용, 7일 + 1ms 후: 거부
    const at7Days = expMs + PARTICIPANT_RECOVERY_GRACE_MS;
    assert.ok(verifyParticipantTokenForRecovery(token, PARTICIPANT_RECOVERY_GRACE_MS, at7Days));
    assert.equal(verifyParticipantTokenForRecovery(token, PARTICIPANT_RECOVERY_GRACE_MS, at7Days + 1), null);

    // 서명이 변조된 토큰은 유예 기간 내라도 무조건 거부
    const [body, mac] = token.split('.');
    const badToken = `${body}.${mac.slice(0, -1)}${mac.endsWith('0') ? '1' : '0'}`;
    assert.equal(verifyParticipantTokenForRecovery(badToken, PARTICIPANT_RECOVERY_GRACE_MS, after3Days), null);

    // 게스트 초대 토큰을 참가자 토큰 검증기에 넣어도 접두어 분리로 거부
    const guestTok = signGuestInviteToken({ episodeId: 'ep-rec-1', inviteVersion: 1, expMs });
    assert.equal(verifyParticipantToken(guestTok, issuedAt), null);
    assert.equal(verifyParticipantTokenForRecovery(guestTok, PARTICIPANT_RECOVERY_GRACE_MS, issuedAt), null);
  });

  it('safeEqual은 문자열 일치·불일치·길이 차이를 정확히 판별한다', () => {
    assert.equal(safeEqual('secret-token-123', 'secret-token-123'), true);
    assert.equal(safeEqual('한글-토큰', '한글-토큰'), true);
    assert.equal(safeEqual('', ''), true);
    assert.equal(safeEqual('secret-token-123', 'secret-token-124'), false);
    assert.equal(safeEqual('short', 'longer-string'), false);
    assert.equal(safeEqual('한글', 'ab'), false);
  });

  it('sanitizeNextPath는 내부 상대 경로만 허용하고 오픈 리다이렉트 시도를 /dashboard로 치환한다', () => {
    assert.equal(sanitizeNextPath('/dashboard'), '/dashboard');
    assert.equal(sanitizeNextPath('/261201-k3f9/result?take=t01'), '/261201-k3f9/result?take=t01');
    assert.equal(sanitizeNextPath('  /admin  '), '/admin');
    assert.equal(sanitizeNextPath(null), '/dashboard');
    assert.equal(sanitizeNextPath(undefined), '/dashboard');
    assert.equal(sanitizeNextPath(''), '/dashboard');
    assert.equal(sanitizeNextPath('//evil.example/steal'), '/dashboard');
    assert.equal(sanitizeNextPath('/\\evil.example'), '/dashboard');
    assert.equal(sanitizeNextPath('https://evil.example/phish'), '/dashboard');
    assert.equal(sanitizeNextPath('javascript:alert(1)'), '/dashboard');
    assert.equal(sanitizeNextPath(`/${'a'.repeat(300)}`).length, 200);
  });
});
