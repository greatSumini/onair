-- 녹화가 끝난 take의 대본 마무리 상태와 회의 후 요약. 같은 take를 두 번 마무리하지 않게 하는 표시도 겸한다.
CREATE TABLE IF NOT EXISTS transcript_takes (
  episode_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  -- processing: 마무리 중 · ready: 요약·알림까지 끝 · empty: 남은 문장이 없음
  state TEXT NOT NULL,
  summary TEXT,
  segment_count INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  ready_at_ms INTEGER,
  PRIMARY KEY (episode_id, take_id)
);
