import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GUEST_ORIGIN_COOKIE, encodeGuestOrigin, guestOriginCookie, parseGuestOrigin } from './guest-origin';

const origin = { episodeId: '261202-1e92', participantId: 'g_a1b2c3d4e5f6', joinedAtMs: 1_796_201_818_654 };

describe('게스트 → 가입 연결 쿠키', () => {
  it('인코딩한 값을 그대로 되읽는다', () => {
    assert.deepEqual(parseGuestOrigin(encodeGuestOrigin(origin)), origin);
  });

  it('형식이 틀리거나 안전하지 않은 id면 null', () => {
    assert.equal(parseGuestOrigin(undefined), null);
    assert.equal(parseGuestOrigin('garbage'), null);
    assert.equal(parseGuestOrigin('../x.g_1.1796201818654'), null);
    assert.equal(parseGuestOrigin('261202-1e92.g_1.abc'), null);
  });

  it('첫 참여 기록이 이미 있으면 덮어쓰지 않는다', () => {
    const fresh = new Request('https://onair.so/api/episodes/x/join');
    assert.match(guestOriginCookie(fresh, origin) ?? '', new RegExp(`^${GUEST_ORIGIN_COOKIE}=`));
    const already = new Request('https://onair.so/api/episodes/x/join', {
      headers: { cookie: `${GUEST_ORIGIN_COOKIE}=${encodeURIComponent(encodeGuestOrigin(origin))}` },
    });
    assert.equal(guestOriginCookie(already, { ...origin, episodeId: '261203-aaaa' }), null);
  });
});
