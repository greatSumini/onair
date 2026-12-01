// D1 Gateway(Cloudflare Worker)와 로컬 node:sqlite를 같은 SQL 인터페이스로 감싼 DB 계층.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type {
  BetaApplication,
  EpisodeAccess,
  User,
  UserStatus,
  WebhookConfigPublic,
  WebhookDelivery,
  WebhookDeliveryState,
  WebhookEvent,
  WebhookSubscribableEvent,
} from '@/shared/types';
import { loadEnv, type Env } from './env';

export interface DbQueryResult<T = Record<string, unknown>> {
  results: T[];
  changes: number;
}

export interface Db {
  readonly kind: 'sqlite' | 'd1-gateway';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<DbQueryResult<T>>;
  execute(sql: string, params?: unknown[]): Promise<number>;
  batch(statements: { sql: string; params?: unknown[] }[]): Promise<DbQueryResult[]>;
}

const RETURNS_ROWS = /(?:^\s*(?:SELECT|WITH|PRAGMA)\b|\bRETURNING\b)/i;

function bindValues(params: unknown[]): SQLInputValue[] {
  return params.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') return v;
    if (ArrayBuffer.isView(v)) return v as NodeJS.ArrayBufferView;
    return JSON.stringify(v);
  });
}

function loadAllMigrationSql(): string[] {
  const dir = resolve(process.cwd(), 'db/migrations');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
  return files.map((file) => readFileSync(join(dir, file), 'utf8'));
}

function sqliteDb(file: string): Db {
  const fullPath = file === ':memory:' ? file : resolve(file);
  if (fullPath !== ':memory:') mkdirSync(dirname(fullPath), { recursive: true });
  const conn = new DatabaseSync(fullPath);
  conn.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  for (const sql of loadAllMigrationSql()) {
    conn.exec(sql);
  }

  const runOne = <T = Record<string, unknown>>(sql: string, params: unknown[] = []): DbQueryResult<T> => {
    const stmt = conn.prepare(sql);
    const bound = bindValues(params);
    if (RETURNS_ROWS.test(sql)) {
      const results = stmt.all(...bound) as T[];
      return { results, changes: results.length };
    }
    const info = stmt.run(...bound);
    return { results: [], changes: Number(info.changes ?? 0) };
  };

  return {
    kind: 'sqlite',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return runOne<T>(sql, params);
    },
    async execute(sql: string, params: unknown[] = []) {
      return runOne(sql, params).changes;
    },
    async batch(statements) {
      conn.exec('BEGIN');
      try {
        const out = statements.map((s) => runOne(s.sql, s.params ?? []));
        conn.exec('COMMIT');
        return out;
      } catch (error) {
        conn.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function d1GatewayDb(config: Extract<Env['db'], { kind: 'd1-gateway' }>): Db {
  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${config.url}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`D1 Gateway 오류 (${res.status}): ${text}`);
    }
    return (await res.json()) as T;
  }

  return {
    kind: 'd1-gateway',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return post<DbQueryResult<T>>('/query', { sql, params: params.map((v) => (v === undefined ? null : v)) });
    },
    async execute(sql: string, params: unknown[] = []) {
      const res = await post<DbQueryResult>('/query', { sql, params: params.map((v) => (v === undefined ? null : v)) });
      return res.changes ?? 0;
    },
    async batch(statements) {
      const res = await post<{ results: DbQueryResult[] }>('/batch', {
        statements: statements.map((s) => ({
          sql: s.sql,
          params: (s.params ?? []).map((v) => (v === undefined ? null : v)),
        })),
      });
      return res.results;
    },
  };
}

let cached: Db | null = null;

export function getDb(): Db {
  if (cached) return cached;
  const env = loadEnv();
  cached = env.db.kind === 'd1-gateway' ? d1GatewayDb(env.db) : sqliteDb(env.db.file);
  return cached;
}

export function resetDbForTest(): void {
  cached = null;
}

// ── 행 매핑 ─────────────────────────────────────────────────

interface UserRow {
  id: string;
  google_sub: string;
  email: string;
  name: string;
  picture: string | null;
  status: UserStatus;
  is_admin: number;
  created_at_ms: number;
  approved_at_ms: number | null;
}

interface BetaApplicationRow {
  user_id: string;
  channel_name: string;
  people_count: number;
  frequency: string;
  note: string;
  created_at_ms: number;
}

interface EpisodeAccessRow {
  episode_id: string;
  owner_id: string;
  invite_version: number;
  max_participants: number;
  created_at_ms: number;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    googleSub: row.google_sub,
    email: row.email,
    name: row.name,
    picture: row.picture ?? null,
    status: row.status,
    isAdmin: Boolean(row.is_admin),
    createdAtMs: Number(row.created_at_ms),
    approvedAtMs: row.approved_at_ms === null ? null : Number(row.approved_at_ms),
  };
}

function toApplication(row: BetaApplicationRow): BetaApplication {
  return {
    userId: row.user_id,
    channelName: row.channel_name,
    peopleCount: Number(row.people_count),
    frequency: row.frequency,
    note: row.note ?? '',
    createdAtMs: Number(row.created_at_ms),
  };
}

function toEpisodeAccess(row: EpisodeAccessRow): EpisodeAccess {
  return {
    episodeId: row.episode_id,
    ownerId: row.owner_id,
    inviteVersion: Number(row.invite_version),
    maxParticipants: Number(row.max_participants),
    createdAtMs: Number(row.created_at_ms),
  };
}

// ── 유저 · 베타 신청 · 회차 접근 CRUD ─────────────────────────

export async function findUserById(id: string): Promise<User | null> {
  const { results } = await getDb().query<UserRow>('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
  return results[0] ? toUser(results[0]) : null;
}

export async function findUserByGoogleSub(googleSub: string): Promise<User | null> {
  const { results } = await getDb().query<UserRow>('SELECT * FROM users WHERE google_sub = ? LIMIT 1', [googleSub]);
  return results[0] ? toUser(results[0]) : null;
}

export async function upsertGoogleUser(input: {
  googleSub: string;
  email: string;
  name: string;
  picture: string | null;
  forceAdmin?: boolean;
  forceApproved?: boolean;
}): Promise<User> {
  const env = loadEnv();
  const emailLower = input.email.trim().toLowerCase();
  const isAdminByEnv =
    env.adminGoogleSubs.includes(input.googleSub) || env.adminEmails.includes(emailLower);
  const existing = await findUserByGoogleSub(input.googleSub);
  const now = Date.now();

  if (existing) {
    const nextAdmin = existing.isAdmin || Boolean(input.forceAdmin) || isAdminByEnv ? 1 : 0;
    const nextStatus: UserStatus =
      nextAdmin || input.forceApproved ? 'approved' : existing.status;
    const nextApprovedAt =
      nextStatus === 'approved' ? (existing.approvedAtMs ?? now) : existing.approvedAtMs;
    const { results } = await getDb().query<UserRow>(
      `UPDATE users
       SET email = ?, name = ?, picture = ?, is_admin = ?, status = ?, approved_at_ms = ?
       WHERE id = ?
       RETURNING *`,
      [emailLower, input.name.trim() || emailLower, input.picture, nextAdmin, nextStatus, nextApprovedAt, existing.id],
    );
    return toUser(results[0]);
  }

  const id = `u_${randomBytes(8).toString('hex')}`;
  const isAdmin = Boolean(input.forceAdmin) || isAdminByEnv ? 1 : 0;
  const status: UserStatus = isAdmin || input.forceApproved ? 'approved' : 'pending';
  const approvedAt = status === 'approved' ? now : null;
  const { results } = await getDb().query<UserRow>(
    `INSERT INTO users (id, google_sub, email, name, picture, status, is_admin, created_at_ms, approved_at_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING *`,
    [id, input.googleSub, emailLower, input.name.trim() || emailLower, input.picture, status, isAdmin, now, approvedAt],
  );
  return toUser(results[0]);
}

export async function updateUserStatus(userId: string, status: UserStatus): Promise<User | null> {
  const approvedAt = status === 'approved' ? Date.now() : null;
  const { results } = await getDb().query<UserRow>(
    `UPDATE users SET status = ?, approved_at_ms = ? WHERE id = ? RETURNING *`,
    [status, approvedAt, userId],
  );
  return results[0] ? toUser(results[0]) : null;
}

export async function getBetaApplication(userId: string): Promise<BetaApplication | null> {
  const { results } = await getDb().query<BetaApplicationRow>(
    'SELECT * FROM beta_applications WHERE user_id = ? LIMIT 1',
    [userId],
  );
  return results[0] ? toApplication(results[0]) : null;
}

/** 유저당 1회 멱등 저장: 이미 제출했으면 기존 신청서를 반환한다 */
export async function saveBetaApplication(
  input: Omit<BetaApplication, 'createdAtMs'>,
): Promise<{ application: BetaApplication; created: boolean }> {
  const existing = await getBetaApplication(input.userId);
  if (existing) return { application: existing, created: false };

  const now = Date.now();
  await getDb().execute(
    `INSERT OR IGNORE INTO beta_applications (user_id, channel_name, people_count, frequency, note, created_at_ms)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.userId, input.channelName, input.peopleCount, input.frequency, input.note, now],
  );
  const saved = await getBetaApplication(input.userId);
  if (!saved) throw new Error('베타 신청서를 저장하지 못했습니다');
  return { application: saved, created: saved.createdAtMs === now };
}

export async function listUsersWithApplications(): Promise<{ user: User; application: BetaApplication | null }[]> {
  interface JoinedRow extends UserRow {
    app_user_id: string | null;
    channel_name: string | null;
    people_count: number | null;
    frequency: string | null;
    note: string | null;
    app_created_at_ms: number | null;
  }
  const { results } = await getDb().query<JoinedRow>(
    `SELECT u.*,
            a.user_id AS app_user_id,
            a.channel_name,
            a.people_count,
            a.frequency,
            a.note,
            a.created_at_ms AS app_created_at_ms
     FROM users u
     LEFT JOIN beta_applications a ON a.user_id = u.id
     ORDER BY CASE u.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
              COALESCE(a.created_at_ms, u.created_at_ms) DESC`,
  );
  return results.map((row) => ({
    user: toUser(row),
    application: row.app_user_id
      ? {
          userId: row.app_user_id,
          channelName: row.channel_name ?? '',
          peopleCount: Number(row.people_count ?? 2),
          frequency: row.frequency ?? '',
          note: row.note ?? '',
          createdAtMs: Number(row.app_created_at_ms ?? row.created_at_ms),
        }
      : null,
  }));
}

export async function createEpisodeAccess(input: {
  episodeId: string;
  ownerId: string;
  maxParticipants: number;
}): Promise<EpisodeAccess> {
  const now = Date.now();
  const { results } = await getDb().query<EpisodeAccessRow>(
    `INSERT INTO episode_access (episode_id, owner_id, invite_version, max_participants, created_at_ms)
     VALUES (?, ?, 1, ?, ?)
     RETURNING *`,
    [input.episodeId, input.ownerId, input.maxParticipants, now],
  );
  return toEpisodeAccess(results[0]);
}

export async function getEpisodeAccess(episodeId: string): Promise<EpisodeAccess | null> {
  const { results } = await getDb().query<EpisodeAccessRow>(
    'SELECT * FROM episode_access WHERE episode_id = ? LIMIT 1',
    [episodeId],
  );
  return results[0] ? toEpisodeAccess(results[0]) : null;
}

export async function listOwnerEpisodeAccess(ownerId: string): Promise<EpisodeAccess[]> {
  const { results } = await getDb().query<EpisodeAccessRow>(
    'SELECT * FROM episode_access WHERE owner_id = ? ORDER BY created_at_ms DESC',
    [ownerId],
  );
  return results.map(toEpisodeAccess);
}

export async function countOwnerEpisodesSince(ownerId: string, sinceMs: number): Promise<number> {
  const { results } = await getDb().query<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM episode_access WHERE owner_id = ? AND created_at_ms >= ?',
    [ownerId, sinceMs],
  );
  return Number(results[0]?.cnt ?? 0);
}

export async function bumpEpisodeInviteVersion(episodeId: string, ownerId: string): Promise<EpisodeAccess | null> {
  const { results } = await getDb().query<EpisodeAccessRow>(
    `UPDATE episode_access SET invite_version = invite_version + 1
     WHERE episode_id = ? AND owner_id = ?
     RETURNING *`,
    [episodeId, ownerId],
  );
  return results[0] ? toEpisodeAccess(results[0]) : null;
}

// ── 사용자 웹훅 설정 · 전송 기록 CRUD ─────────────────────────

export interface UserWebhookRecord {
  userId: string;
  url: string;
  enabled: boolean;
  events: WebhookSubscribableEvent[];
  signingSecret: string;
  authHeader: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

interface UserWebhookRow {
  user_id: string;
  url: string;
  enabled: number;
  events_json: string;
  signing_secret: string;
  auth_header: string | null;
  created_at_ms: number;
  updated_at_ms: number;
}

interface WebhookDeliveryRow {
  id: string;
  user_id: string;
  event: WebhookEvent;
  episode_id: string | null;
  take_id: string | null;
  job_id: string | null;
  url: string;
  state: WebhookDeliveryState;
  attempts: number;
  http_status: number | null;
  error: string | null;
  response_snippet: string | null;
  created_at_ms: number;
  finished_at_ms: number | null;
}

const ALLOWED_SUBSCRIBABLE_EVENTS: ReadonlySet<string> = new Set<WebhookSubscribableEvent>([
  'assemble.succeeded',
  'assemble.failed',
]);

function parseWebhookEvents(raw: string): WebhookSubscribableEvent[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return ['assemble.succeeded'];
    const valid = parsed.filter(
      (item): item is WebhookSubscribableEvent => typeof item === 'string' && ALLOWED_SUBSCRIBABLE_EVENTS.has(item),
    );
    return valid.length > 0 ? [...new Set(valid)] : ['assemble.succeeded'];
  } catch {
    return ['assemble.succeeded'];
  }
}

function toUserWebhook(row: UserWebhookRow): UserWebhookRecord {
  return {
    userId: row.user_id,
    url: row.url,
    enabled: Boolean(row.enabled),
    events: parseWebhookEvents(row.events_json),
    signingSecret: row.signing_secret,
    authHeader: row.auth_header ?? null,
    createdAtMs: Number(row.created_at_ms),
    updatedAtMs: Number(row.updated_at_ms),
  };
}

function toWebhookDelivery(row: WebhookDeliveryRow): WebhookDelivery {
  return {
    id: row.id,
    userId: row.user_id,
    event: row.event,
    episodeId: row.episode_id ?? null,
    takeId: row.take_id ?? null,
    jobId: row.job_id ?? null,
    url: row.url,
    state: row.state,
    attempts: Number(row.attempts),
    httpStatus: row.http_status === null ? null : Number(row.http_status),
    error: row.error ?? null,
    responseSnippet: row.response_snippet ?? null,
    createdAtMs: Number(row.created_at_ms),
    finishedAtMs: row.finished_at_ms === null ? null : Number(row.finished_at_ms),
  };
}

function maskAuthHeader(header: string | null): string | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  const spaceIdx = trimmed.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 20) {
    const scheme = trimmed.slice(0, spaceIdx);
    const credential = trimmed.slice(spaceIdx + 1).trim();
    const tail = credential.length >= 8 ? credential.slice(-4) : '';
    return tail ? `${scheme} ••••${tail}` : `${scheme} ••••`;
  }
  const tail = trimmed.length >= 8 ? trimmed.slice(-4) : '';
  return tail ? `••••${tail}` : '••••';
}

export function toPublicWebhookConfig(record: UserWebhookRecord): WebhookConfigPublic {
  return {
    url: record.url,
    enabled: record.enabled,
    events: record.events,
    signingSecret: record.signingSecret,
    hasAuthHeader: Boolean(record.authHeader),
    authHeaderHint: maskAuthHeader(record.authHeader),
    createdAtMs: record.createdAtMs,
    updatedAtMs: record.updatedAtMs,
  };
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

export async function getUserWebhook(userId: string): Promise<UserWebhookRecord | null> {
  const { results } = await getDb().query<UserWebhookRow>(
    'SELECT * FROM user_webhooks WHERE user_id = ? LIMIT 1',
    [userId],
  );
  return results[0] ? toUserWebhook(results[0]) : null;
}

export async function upsertUserWebhook(input: {
  userId: string;
  url: string;
  enabled: boolean;
  events: WebhookSubscribableEvent[];
  /** undefined면 기존 값 유지, null이면 제거, 문자열이면 교체 */
  authHeader?: string | null;
  rotateSecret?: boolean;
}): Promise<UserWebhookRecord> {
  const existing = await getUserWebhook(input.userId);
  const now = Date.now();
  const eventsJson = JSON.stringify([...new Set(input.events)]);

  if (existing) {
    const nextSecret = input.rotateSecret ? generateWebhookSecret() : existing.signingSecret;
    const nextAuthHeader = input.authHeader === undefined ? existing.authHeader : input.authHeader;
    const { results } = await getDb().query<UserWebhookRow>(
      `UPDATE user_webhooks
       SET url = ?, enabled = ?, events_json = ?, signing_secret = ?, auth_header = ?, updated_at_ms = ?
       WHERE user_id = ?
       RETURNING *`,
      [input.url, input.enabled ? 1 : 0, eventsJson, nextSecret, nextAuthHeader, now, input.userId],
    );
    return toUserWebhook(results[0]);
  }

  const signingSecret = generateWebhookSecret();
  const authHeader = input.authHeader ?? null;
  const { results } = await getDb().query<UserWebhookRow>(
    `INSERT INTO user_webhooks (
       user_id, url, enabled, events_json, signing_secret, auth_header, created_at_ms, updated_at_ms
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING *`,
    [input.userId, input.url, input.enabled ? 1 : 0, eventsJson, signingSecret, authHeader, now, now],
  );
  return toUserWebhook(results[0]);
}

export async function deleteUserWebhook(userId: string): Promise<boolean> {
  const changes = await getDb().execute('DELETE FROM user_webhooks WHERE user_id = ?', [userId]);
  return changes > 0;
}

export async function recordWebhookDelivery(input: {
  id: string;
  userId: string;
  event: WebhookEvent;
  episodeId: string | null;
  takeId: string | null;
  jobId: string | null;
  url: string;
  state: WebhookDeliveryState;
  attempts: number;
  httpStatus: number | null;
  error: string | null;
  responseSnippet: string | null;
  createdAtMs: number;
  finishedAtMs: number;
}): Promise<WebhookDelivery> {
  const { results } = await getDb().query<WebhookDeliveryRow>(
    `INSERT INTO webhook_deliveries (
       id, user_id, event, episode_id, take_id, job_id, url, state,
       attempts, http_status, error, response_snippet, created_at_ms, finished_at_ms
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING *`,
    [
      input.id,
      input.userId,
      input.event,
      input.episodeId,
      input.takeId,
      input.jobId,
      input.url,
      input.state,
      input.attempts,
      input.httpStatus,
      input.error ? input.error.slice(0, 500) : null,
      input.responseSnippet ? input.responseSnippet.slice(0, 500) : null,
      input.createdAtMs,
      input.finishedAtMs,
    ],
  );
  return toWebhookDelivery(results[0]);
}

export async function listUserWebhookDeliveries(userId: string, limit = 10): Promise<WebhookDelivery[]> {
  const { results } = await getDb().query<WebhookDeliveryRow>(
    'SELECT * FROM webhook_deliveries WHERE user_id = ? ORDER BY created_at_ms DESC LIMIT ?',
    [userId, limit],
  );
  return results.map(toWebhookDelivery);
}

export async function listJobWebhookDeliveries(jobId: string, limit = 5): Promise<WebhookDelivery[]> {
  const { results } = await getDb().query<WebhookDeliveryRow>(
    'SELECT * FROM webhook_deliveries WHERE job_id = ? ORDER BY created_at_ms DESC LIMIT ?',
    [jobId, limit],
  );
  return results.map(toWebhookDelivery);
}
