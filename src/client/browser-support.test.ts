import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyUserAgent } from './browser-support';

const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

describe('classifyUserAgent', () => {
  it('컴퓨터의 Chrome·Edge·웨일·Safari·Firefox는 지원한다', () => {
    const cases: [string, string][] = [
      [MAC_CHROME, 'Chrome'],
      [`${MAC_CHROME} Edg/143.0.0.0`, 'Edge'],
      [MAC_CHROME.replace('Safari/537.36', 'Whale/4.35.351.12 Safari/537.36'), 'Whale'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15', 'Safari'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', 'Firefox'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'Chrome'],
    ];
    for (const [ua, browser] of cases) assert.deepEqual(classifyUserAgent(ua), { kind: 'supported', browser }, ua);
  });

  it('휴대폰은 앱 안 브라우저까지 PC로 넘긴다', () => {
    assert.deepEqual(
      classifyUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 26.1.0'),
      { kind: 'mobile', os: 'ios', inApp: '카카오톡' },
    );
    assert.deepEqual(
      classifyUserAgent('Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'),
      { kind: 'mobile', os: 'android', inApp: null },
    );
    assert.deepEqual(
      classifyUserAgent('Mozilla/5.0 (Linux; Android 15; SM-S928N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 400.0'),
      { kind: 'mobile', os: 'android', inApp: '인스타그램' },
    );
  });

  it('Mac UA를 쓰는 iPad는 터치 지점으로 가려 PC로 넘긴다', () => {
    const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
    assert.deepEqual(classifyUserAgent(ipad, 5), { kind: 'mobile', os: 'ios', inApp: null });
  });

  it('컴퓨터의 앱 안 브라우저는 기본 브라우저로 넘긴다', () => {
    assert.deepEqual(classifyUserAgent(`${MAC_CHROME} KAKAOTALK 4.0.0`), { kind: 'in-app', inApp: '카카오톡' });
  });

  it('삼성 인터넷·Opera 등은 지원하지 않는다', () => {
    assert.equal(classifyUserAgent(`${MAC_CHROME} OPR/120.0.0.0`).kind, 'unsupported');
    assert.equal(classifyUserAgent('Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1)').kind, 'unsupported');
  });
});
