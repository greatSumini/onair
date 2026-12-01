import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { loadEnv } from './env';

const PROD_ENV: Record<string, string> = {
  NODE_ENV: 'production',
  LINK_SECRET: 'prod-link-secret',
  SESSION_SECRET: 'prod-session-secret-at-least-32-bytes',
  LIVEKIT_URL: 'wss://example.livekit.cloud',
  LIVEKIT_API_KEY: 'lk-key',
  LIVEKIT_API_SECRET: 'lk-secret',
  STORAGE: 'r2',
  R2_ACCOUNT_ID: 'acc-id',
  R2_ACCESS_KEY_ID: 'r2-key',
  R2_SECRET_ACCESS_KEY: 'r2-sec',
  R2_BUCKET: 'podroom-bucket',
  DB: 'd1-gateway',
  D1_GATEWAY_URL: 'https://d1.example.workers.dev/',
  D1_GATEWAY_TOKEN: 'd1-token',
};

describe('loadEnv 환경 설정 · fail-closed 검증', () => {
  let savedEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    savedEnv = { ...process.env };
    for (const key of Object.keys(process.env)) {
      if (
        key === 'NODE_ENV' ||
        key === 'VERCEL' ||
        key === 'ALLOW_DEV_DEFAULTS' ||
        key === 'DEV_LOGIN_ENABLED' ||
        key === 'DEV_LOGIN_SECRET' ||
        key === 'APP_ORIGIN' ||
        key === 'LINK_SECRET' ||
        key === 'SESSION_SECRET' ||
        key === 'ADMIN_KEY' ||
        key.startsWith('LIVEKIT_') ||
        key === 'STORAGE' ||
        key === 'LOCAL_STORAGE_DIR' ||
        key.startsWith('R2_') ||
        key === 'DB' ||
        key === 'LOCAL_DB_FILE' ||
        key.startsWith('D1_') ||
        key.startsWith('BETA_') ||
        key === 'RESULT_RETENTION_DAYS'
      ) {
        delete process.env[key];
      }
    }
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key];
    }
    Object.assign(process.env, savedEnv);
  });

  it('개발 모드에서는 필수 환경값이 없어도 local/sqlite 기본값과 devLogin 활성화로 로드된다', () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    const env = loadEnv();
    assert.equal(env.storage.kind, 'local');
    assert.equal(env.db.kind, 'sqlite');
    assert.equal(env.appOrigin, 'http://localhost:3210');
    assert.equal(env.devLogin.enabled, true);
    assert.equal(env.beta.monthlyEpisodeLimit, 10);
    assert.equal(env.beta.maxParticipants, 4);
    assert.equal('adminKey' in env, false);
  });

  it('VERCEL=1이면 개발 모드여도 devLogin은 비활성(fail-closed)이다', () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    process.env.VERCEL = '1';
    const env = loadEnv();
    assert.equal(env.devLogin.enabled, false);
  });

  it('프로덕션에서 STORAGE=local이면 즉시 실패한다', () => {
    Object.assign(process.env, PROD_ENV, { STORAGE: 'local' });
    assert.throws(() => loadEnv(), /STORAGE=r2/);
  });

  it('프로덕션에서 DB=sqlite이면 즉시 실패한다', () => {
    Object.assign(process.env, PROD_ENV, { DB: 'sqlite' });
    assert.throws(() => loadEnv(), /DB=d1-gateway/);
  });

  it('프로덕션에서 필수 비밀값이 하나라도 누락되면 throw한다', () => {
    const requiredKeys = [
      'LINK_SECRET',
      'SESSION_SECRET',
      'LIVEKIT_URL',
      'LIVEKIT_API_KEY',
      'LIVEKIT_API_SECRET',
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET',
      'D1_GATEWAY_URL',
      'D1_GATEWAY_TOKEN',
    ];
    for (const missingKey of requiredKeys) {
      Object.assign(process.env, PROD_ENV);
      delete process.env[missingKey];
      assert.throws(() => loadEnv(), new RegExp(missingKey), `${missingKey} 누락 시 실패해야 한다`);
    }
  });

  it('프로덕션에서 ALLOW_DEV_DEFAULTS·DEV_LOGIN_ENABLED를 설정해도 fail-closed 및 devLogin 비활성을 유지한다', () => {
    Object.assign(process.env, PROD_ENV, {
      ALLOW_DEV_DEFAULTS: '1',
      DEV_LOGIN_ENABLED: 'true',
    });
    const env = loadEnv();
    assert.equal(env.storage.kind, 'r2');
    assert.equal(env.db.kind, 'd1-gateway');
    assert.equal(env.db.url, 'https://d1.example.workers.dev');
    assert.equal(env.devLogin.enabled, false);

    // ALLOW_DEV_DEFAULTS가 있어도 프로덕션 필수값 누락 시 그대로 throw
    delete process.env.LINK_SECRET;
    assert.throws(() => loadEnv(), /LINK_SECRET/);
  });
});
