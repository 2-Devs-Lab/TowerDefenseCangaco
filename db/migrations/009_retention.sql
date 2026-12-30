-- Retenção: recompensa diária, missões semanais e ranking semanal.
ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS retention_json JSONB NOT NULL DEFAULT '{}'::jsonb;
