// 개인 API 키 발급·목록·폐기·검증. 원문은 발급 응답에서 한 번만 보이고 DB에는 SHA-256 해시만 남는다.
import { createHash, randomBytes } from 'node:crypto';
import type { ApiKeyInfo } from '@/shared/types';
import { getDb } from './db';

export const API_KEY_PREFIX = 'oak_';
/** 기존 PodRoom 시절 발급된 prk_ 키도 계속 인증을 허용한다 */
export const ACCEPTED_API_KEY_PREFIXES = [API_KEY_PREFIX, 'prk_'] as const;
export const MAX_ACTIVE_API_KEYS = 5;
/** 키 하나가 1분(고정 창) 동안 부를 수 있는 횟수 */
export const API_KEY_RATE_LIMIT_PER_MIN = 120;
const RATE_WINDOW_MS = 60_000;

interface ApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_hash: string;
  key_hint: string;
  created_at_ms: number;
  last_used_at_ms: number | null;
  revoked_at_ms: number | null;
  window_start_ms: number;
  window_count: number;
}

export class ApiKeyLimitError extends Error {}

function hashKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

function toInfo(row: ApiKeyRow): ApiKeyInfo {
  return {
    id: row.id,
    name: row.name,
    keyHint: row.key_hint,
    createdAtMs: Number(row.created_at_ms),
    lastUsedAtMs: row.last_used_at_ms === null ? null : Number(row.last_used_at_ms),
  };
}

/** 폐기되지 않은 키 목록(최신순) */
export async function listApiKeys(userId: string): Promise<ApiKeyInfo[]> {
  const { results } = await getDb().query<ApiKeyRow>(
    'SELECT * FROM api_keys WHERE user_id = ? AND revoked_at_ms IS NULL ORDER BY created_at_ms DESC',
    [userId],
  );
  return results.map(toInfo);
}

/** 새 키를 만든다. 원문(rawKey)은 이 반환값에서만 얻을 수 있다. 유저당 활성 키 상한을 넘으면 ApiKeyLimitError */
export async function createApiKey(
  userId: string,
  name: string,
  nowMs = Date.now(),
): Promise<{ key: ApiKeyInfo; rawKey: string }> {
  const active = await listApiKeys(userId);
  if (active.length >= MAX_ACTIVE_API_KEYS) {
    throw new ApiKeyLimitError(`API 키는 최대 ${MAX_ACTIVE_API_KEYS}개까지 만들 수 있습니다. 안 쓰는 키를 폐기해 주세요`);
  }
  const rawKey = `${API_KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
  const id = `key_${randomBytes(8).toString('hex')}`;
  const hint = `${rawKey.slice(0, 8)}…${rawKey.slice(-4)}`;
  const { results } = await getDb().query<ApiKeyRow>(
    `INSERT INTO api_keys (id, user_id, name, key_hash, key_hint, created_at_ms)
     VALUES (?, ?, ?, ?, ?, ?)
     RETURNING *`,
    [id, userId, name, hashKey(rawKey), hint, nowMs],
  );
  return { key: toInfo(results[0]), rawKey };
}

/** 내 키를 폐기한다(즉시 무효). 내 키가 아니거나 이미 폐기됐으면 false */
export async function revokeApiKey(userId: string, keyId: string, nowMs = Date.now()): Promise<boolean> {
  const changes = await getDb().execute(
    'UPDATE api_keys SET revoked_at_ms = ? WHERE id = ? AND user_id = ? AND revoked_at_ms IS NULL',
    [nowMs, keyId, userId],
  );
  return changes > 0;
}

export type ApiKeyAuthResult =
  | { ok: true; userId: string; keyId: string }
  | { ok: false; reason: 'invalid' | 'rate-limited' };

/**
 * 키 원문을 검증하면서 같은 UPDATE 한 번으로 마지막 사용 시각과 분당 호출 수를 갱신한다.
 * 형식이 다르거나 폐기된 키는 'invalid', 분당 상한을 넘으면 'rate-limited'.
 */
export async function authenticateApiKey(
  rawKey: string | null | undefined,
  nowMs = Date.now(),
): Promise<ApiKeyAuthResult> {
  if (!rawKey || !ACCEPTED_API_KEY_PREFIXES.some((prefix) => rawKey.startsWith(prefix)) || rawKey.length > 200) {
    return { ok: false, reason: 'invalid' };
  }
  const windowStart = Math.floor(nowMs / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const { results } = await getDb().query<ApiKeyRow>(
    `UPDATE api_keys
     SET window_count = CASE WHEN window_start_ms = ? THEN window_count + 1 ELSE 1 END,
         window_start_ms = ?,
         last_used_at_ms = ?
     WHERE key_hash = ? AND revoked_at_ms IS NULL
     RETURNING *`,
    [windowStart, windowStart, nowMs, hashKey(rawKey)],
  );
  const row = results[0];
  if (!row) return { ok: false, reason: 'invalid' };
  if (Number(row.window_count) > API_KEY_RATE_LIMIT_PER_MIN) return { ok: false, reason: 'rate-limited' };
  return { ok: true, userId: row.user_id, keyId: row.id };
}
