-- podroom.now SaaS 오픈베타 + Mac mini Media Worker D1/SQLite 스키마.
-- 녹화 메타(episode.json · participants · takes)는 기존 R2 JSON을 단일 원본으로 유지하고,
-- D1은 유저 · 베타 신청 · 회차 접근/소유권 · 합치기 작업 큐만 담당한다.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  picture TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  approved_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_users_status ON users(status, created_at_ms DESC);

CREATE TABLE IF NOT EXISTS beta_applications (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  channel_name TEXT NOT NULL,
  people_count INTEGER NOT NULL,
  frequency TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS episode_access (
  episode_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  invite_version INTEGER NOT NULL DEFAULT 1,
  max_participants INTEGER NOT NULL DEFAULT 4,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_episode_access_owner ON episode_access(owner_id, created_at_ms DESC);

CREATE TABLE IF NOT EXISTS assemble_jobs (
  id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id),
  generation INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'running', 'succeeded', 'failed')),
  attempt INTEGER NOT NULL DEFAULT 0,
  lease_owner TEXT,
  lease_expires_at_ms INTEGER,
  heartbeat_at_ms INTEGER,
  progress_text TEXT NOT NULL DEFAULT '',
  result_prefix TEXT,
  files_json TEXT,
  error TEXT,
  created_at_ms INTEGER NOT NULL,
  started_at_ms INTEGER,
  finished_at_ms INTEGER,
  UNIQUE(episode_id, take_id, generation)
);

CREATE INDEX IF NOT EXISTS idx_assemble_jobs_state ON assemble_jobs(state, created_at_ms ASC);
CREATE INDEX IF NOT EXISTS idx_assemble_jobs_ep_take ON assemble_jobs(episode_id, take_id, generation DESC);
CREATE INDEX IF NOT EXISTS idx_assemble_jobs_owner_state ON assemble_jobs(owner_id, state);
