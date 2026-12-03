-- 진행자 설문 응답(가입 직후 온보딩 · 첫 결과 후 가치 설문). 종류마다 한 번만 받는다.
-- answers_json이 NULL이고 skipped=1이면 건너뛴 것. version은 문항 판(src/shared/schemas/survey.ts의 SURVEY_VERSION).

CREATE TABLE IF NOT EXISTS user_surveys (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('onboarding', 'value')),
  version INTEGER NOT NULL,
  answers_json TEXT,
  skipped INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind)
);
