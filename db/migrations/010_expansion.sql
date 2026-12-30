-- Expansão: talentos/cosméticos e ranking semanal de salas coop.
ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS progression_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS coop_weekly_results (
  id BIGSERIAL PRIMARY KEY,
  week_key TEXT NOT NULL,
  room_code TEXT NOT NULL,
  host_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  host_username TEXT NOT NULL,
  players JSONB NOT NULL DEFAULT '[]'::jsonb,
  player_count INTEGER NOT NULL DEFAULT 1,
  level INTEGER NOT NULL,
  stars INTEGER NOT NULL DEFAULT 1,
  kills INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (week_key, room_code)
);
CREATE INDEX IF NOT EXISTS idx_coop_weekly_score
  ON coop_weekly_results (week_key, score DESC, created_at ASC);
