-- 게스트로 먼저 참여했다가 가입한 진행자 기록(OKR O2: 회의 참여자 → 가입).
-- 게스트 입장(/join) 때 브라우저에 남긴 첫 참여 쿠키를, 그 브라우저로 새로 가입할 때 한 번만 옮겨 적는다.
-- participant_id는 R2 episodes/{episode_id}/participants/{participant_id}.json과 같다.

CREATE TABLE IF NOT EXISTS user_guest_origins (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  episode_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  joined_at_ms INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL
);
