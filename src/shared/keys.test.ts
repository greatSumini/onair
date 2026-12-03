import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isEpisodeId, isSafeId, isTrackId, parseTrackKey } from './keys';

describe('shared/keys ID 검증 및 경로 파싱', () => {
  it('isEpisodeId는 yyMMdd-16진수4자리 회차 id만 허용한다', () => {
    assert.equal(isEpisodeId('261201-a3f9'), true);

    assert.equal(isEpisodeId('robots.txt'), false);
    assert.equal(isEpisodeId('abcxyz-notexist'), false);
    assert.equal(isEpisodeId('261201-A3F9'), false);
    assert.equal(isEpisodeId('261201-a3f9x'), false);
    assert.equal(isEpisodeId(null), false);
  });

  it('isSafeId는 1~64자 ASCII 영숫자·하이픈·언더스코어만 허용한다', () => {
    assert.equal(isSafeId('261201-k3f9'), true);
    assert.equal(isSafeId('h_abc123_DEF'), true);
    assert.equal(isSafeId('a'.repeat(64)), true);

    assert.equal(isSafeId(''), false);
    assert.equal(isSafeId('a'.repeat(65)), false);
    assert.equal(isSafeId('../etc'), false);
    assert.equal(isSafeId('a/b'), false);
    assert.equal(isSafeId('has space'), false);
    assert.equal(isSafeId('한글'), false);
    assert.equal(isSafeId(null), false);
    assert.equal(isSafeId(123), false);
  });

  it('isTrackId는 mic/cam/screen-01~99 형식만 허용하고 00·100·경로 조작 문자열을 거부한다', () => {
    assert.equal(isTrackId('mic-01'), true);
    assert.equal(isTrackId('mic-09'), true);
    assert.equal(isTrackId('cam-10'), true);
    assert.equal(isTrackId('screen-99'), true);

    assert.equal(isTrackId('mic-00'), false);
    assert.equal(isTrackId('cam-00'), false);
    assert.equal(isTrackId('screen-00'), false);
    assert.equal(isTrackId('screen-100'), false);
    assert.equal(isTrackId('mic-1'), false);
    assert.equal(isTrackId('mic-001'), false);
    assert.equal(isTrackId('audio-01'), false);
    assert.equal(isTrackId('../x'), false);
    assert.equal(isTrackId('mic-01/../x'), false);
    assert.equal(isTrackId(''), false);
    assert.equal(isTrackId(undefined), false);
  });

  it('parseTrackKey는 정상 조각·meta 키를 분해하고 다른 경로는 null을 반환한다', () => {
    assert.deepEqual(parseTrackKey('episodes/261201-k3f9/takes/t01/g_abc/mic-01/000042.bin'), {
      takeId: 't01',
      participantId: 'g_abc',
      trackId: 'mic-01',
      item: 42,
    });

    assert.deepEqual(parseTrackKey('episodes/261201-k3f9/takes/t02/h_xyz/screen-03/meta.json'), {
      takeId: 't02',
      participantId: 'h_xyz',
      trackId: 'screen-03',
      item: 'meta',
    });

    assert.equal(parseTrackKey('episodes/261201-k3f9/episode.json'), null);
    assert.equal(parseTrackKey('results/261201-k3f9/t01/j_1/manifest.json'), null);
    assert.equal(parseTrackKey('episodes/261201-k3f9/takes/t01/g_abc/mic-01/42.bin'), null);
    assert.equal(parseTrackKey('episodes/261201-k3f9/takes/t01/g_abc/mic-01/other.json'), null);
  });
});
