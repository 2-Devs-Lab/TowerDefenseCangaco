-- Ranking global com conquistas: contagem derivada no servidor a partir dos
-- ids desbloqueados já validados pela whitelist (nunca de número do cliente).
ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS achievements_count INTEGER NOT NULL DEFAULT 0;

-- Backfill a partir do JSON já persistido/sanitizado.
UPDATE user_progress
SET achievements_count = COALESCE(
  (SELECT COUNT(*) FROM jsonb_object_keys(COALESCE(achievements_json -> 'unlocked', '{}'::jsonb))),
  0
)
WHERE achievements_count = 0;

CREATE INDEX IF NOT EXISTS idx_user_progress_ranking_score
  ON user_progress (
    (unlocked_level * 40 + total_stars * 10 + achievements_count * 30 + levels_completed * 5) DESC,
    total_kills DESC,
    updated_at ASC
  );
