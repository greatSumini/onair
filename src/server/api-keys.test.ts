import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import {
  API_KEY_RATE_LIMIT_PER_MIN,
  ApiKeyLimitError,
  MAX_ACTIVE_API_KEYS,
  authenticateApiKey,
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from './api-keys';
import { getDb, resetDbForTest, upsertGoogleUser } from './db';

async function createOwner(suffix = '1') {
  return upsertGoogleUser({
    googleSub: `sub-key-${suffix}`,
    email: `key-${suffix}@example.com`,
    name: `Key Owner ${suffix}`,
    picture: null,
    forceApproved: true,
  });
}

describe('개인 API 키 발급 · 검증 · 폐기 · 호출 제한', () => {
  beforeEach(() => {
    process.env.DB = 'sqlite';
    process.env.LOCAL_DB_FILE = ':memory:';
    resetDbForTest();
  });

  it('발급한 원문으로 인증되고, DB에는 원문이 아니라 해시만 남는다', async () => {
    const owner = await createOwner();
    const { key, rawKey } = await createApiKey(owner.id, '내 맥북');
    assert.match(rawKey, /^oak_[A-Za-z0-9_-]{43}$/);
    assert.equal(key.lastUsedAtMs, null);
    assert.ok(!key.keyHint.includes(rawKey.slice(8, -4)), '힌트에 키 가운데 부분이 들어가면 안 된다');

    const { results } = await getDb().query<Record<string, unknown>>('SELECT * FROM api_keys');
    assert.equal(results.length, 1);
    assert.ok(!JSON.stringify(results[0]).includes(rawKey), 'DB 행에 키 원문이 있으면 안 된다');

    const auth = await authenticateApiKey(rawKey, 1_000_000);
    assert.deepEqual(auth, { ok: true, userId: owner.id, keyId: key.id });
    assert.equal((await listApiKeys(owner.id))[0].lastUsedAtMs, 1_000_000);
  });

  it('기존 prk_ 접두사로 발급된 레거시 API 키도 계속 인증된다', async () => {
    const owner = await createOwner('legacy');
    const legacyRawKey = `prk_${'A'.repeat(43)}`;
    const hash = createHash('sha256').update(legacyRawKey).digest('hex');
    await getDb().execute(
      `INSERT INTO api_keys (id, user_id, name, key_hash, key_hint, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ['key_legacy_1', owner.id, '레거시 키', hash, 'prk_AAAA…AAAA', 1_000_000],
    );

    const auth = await authenticateApiKey(legacyRawKey, 2_000_000);
    assert.deepEqual(auth, { ok: true, userId: owner.id, keyId: 'key_legacy_1' });
  });

  it('형식이 다르거나 없는 키는 invalid', async () => {
    await createOwner();
    for (const bad of [null, undefined, '', 'oak_', 'oak_nope', 'prk_', 'prk_nope', 'Bearer x', `oak_${'a'.repeat(300)}`]) {
      assert.deepEqual(await authenticateApiKey(bad), { ok: false, reason: 'invalid' });
    }
  });

  it('폐기한 키는 즉시 invalid가 되고, 남의 키는 폐기할 수 없다', async () => {
    const owner = await createOwner('a');
    const other = await createOwner('b');
    const { key, rawKey } = await createApiKey(owner.id, 'k');

    assert.equal(await revokeApiKey(other.id, key.id), false);
    assert.equal((await authenticateApiKey(rawKey)).ok, true);

    assert.equal(await revokeApiKey(owner.id, key.id), true);
    assert.deepEqual(await authenticateApiKey(rawKey), { ok: false, reason: 'invalid' });
    assert.equal(await revokeApiKey(owner.id, key.id), false);
    assert.deepEqual(await listApiKeys(owner.id), []);
  });

  it(`활성 키는 ${MAX_ACTIVE_API_KEYS}개까지이고, 폐기하면 다시 만들 수 있다`, async () => {
    const owner = await createOwner();
    const made = [];
    for (let i = 0; i < MAX_ACTIVE_API_KEYS; i++) made.push(await createApiKey(owner.id, `k${i}`));
    await assert.rejects(() => createApiKey(owner.id, 'over'), ApiKeyLimitError);
    await revokeApiKey(owner.id, made[0].key.id);
    await createApiKey(owner.id, 'again');
    assert.equal((await listApiKeys(owner.id)).length, MAX_ACTIVE_API_KEYS);
  });

  it(`같은 1분 창에서 ${API_KEY_RATE_LIMIT_PER_MIN}회를 넘으면 rate-limited, 다음 창에서 풀린다`, async () => {
    const owner = await createOwner();
    const { rawKey } = await createApiKey(owner.id, 'k');
    const t0 = 600_000;
    for (let i = 0; i < API_KEY_RATE_LIMIT_PER_MIN; i++) {
      assert.equal((await authenticateApiKey(rawKey, t0 + i)).ok, true, `${i + 1}번째 호출`);
    }
    assert.deepEqual(await authenticateApiKey(rawKey, t0 + 30_000), { ok: false, reason: 'rate-limited' });
    assert.equal((await authenticateApiKey(rawKey, t0 + 60_000)).ok, true);
  });
});
