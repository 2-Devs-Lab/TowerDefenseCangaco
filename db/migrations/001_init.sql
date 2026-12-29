-- Schema PostgreSQL — Volante do Sertão (EPIC-11 / TASK-11.1)
-- Idempotente: pode ser executado com segurança na inicialização do servidor.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_progress (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  unlocked_level INTEGER NOT NULL DEFAULT 1 CHECK (unlocked_level BETWEEN 1 AND 100),
  current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 100),
  credits INTEGER NOT NULL DEFAULT 0 CHECK (credits >= 0),
  total_stars INTEGER NOT NULL DEFAULT 0 CHECK (total_stars BETWEEN 0 AND 300),
  total_kills INTEGER NOT NULL DEFAULT 0 CHECK (total_kills >= 0),
  total_bosses INTEGER NOT NULL DEFAULT 0 CHECK (total_bosses >= 0),
  levels_completed INTEGER NOT NULL DEFAULT 0 CHECK (levels_completed >= 0),
  stars_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  shop_unlocks_json JSONB NOT NULL DEFAULT '{"towers":{},"village":{"village_hp":0,"starting_reis":0,"sell_refund":0}}'::jsonb,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS match_history (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 100),
  result VARCHAR(16) NOT NULL CHECK (result IN ('victory', 'defeat')),
  waves_cleared INTEGER NOT NULL DEFAULT 0 CHECK (waves_cleared BETWEEN 0 AND 10),
  stars INTEGER NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),
  kills INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
  boss_kills INTEGER NOT NULL DEFAULT 0 CHECK (boss_kills >= 0),
  credits_earned INTEGER NOT NULL DEFAULT 0 CHECK (credits_earned >= 0),
  lives_remaining INTEGER NOT NULL DEFAULT 0 CHECK (lives_remaining >= 0),
  duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_progress_ranking
  ON user_progress (unlocked_level DESC, total_stars DESC, total_kills DESC, updated_at ASC);

CREATE INDEX IF NOT EXISTS idx_match_history_user_played
  ON match_history (user_id, played_at DESC);
