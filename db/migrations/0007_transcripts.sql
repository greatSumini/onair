-- 실시간 전사(STT). 세션 발급 기록으로 월 사용 시간을 세고, 확정된 문장을 회차·take·참가자별로 둔다.
-- 적용은 파일 이름 순이다.

CREATE TABLE IF NOT EXISTS stt_sessions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL,
  granted_sec INTEGER NOT NULL,
  overflow INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS stt_sessions_owner_started ON stt_sessions (owner_id, started_at_ms);

CREATE TABLE IF NOT EXISTS transcript_segments (
  episode_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY (episode_id, take_id, participant_id, start_ms)
);
CREATE INDEX IF NOT EXISTS transcript_segments_take ON transcript_segments (episode_id, take_id, start_ms);
