-- 사용자별 합치기 완료·실패 웹훅 설정 및 전송 기록.

CREATE TABLE IF NOT EXISTS user_webhooks (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  events_json TEXT NOT NULL DEFAULT '["assemble.succeeded"]',
  signing_secret TEXT NOT NULL,
  auth_header TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event TEXT NOT NULL CHECK (event IN ('assemble.succeeded', 'assemble.failed', 'webhook.test')),
  episode_id TEXT,
  take_id TEXT,
  job_id TEXT,
  url TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('succeeded', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 1,
  http_status INTEGER,
  error TEXT,
  response_snippet TEXT,
  created_at_ms INTEGER NOT NULL,
  finished_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_user ON webhook_deliveries(user_id, created_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_job ON webhook_deliveries(job_id, created_at_ms DESC);
