-- Abates consumidos liberando personagens (saldo = total_kills - kills_spent).
ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS kills_spent INTEGER NOT NULL DEFAULT 0;
