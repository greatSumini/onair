-- 녹화 정지 직후 자동 합치기 대기열. 워커가 업로드 완료(또는 10분 경과)를 확인하면 합치기 작업을 넣고 줄을 지운다.
-- 적용은 파일 이름 순이다.

CREATE TABLE IF NOT EXISTS auto_assemble_pending (
  episode_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stopped_at_ms INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY (episode_id, take_id)
);
CREATE INDEX IF NOT EXISTS auto_assemble_pending_created ON auto_assemble_pending (created_at_ms);
