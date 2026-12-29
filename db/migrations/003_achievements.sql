-- Conquistas e progresso (issue #75): desbloqueios e contadores por jogador.
-- Idempotente: pode ser executado com segurança na inicialização do servidor.

ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS achievements_json JSONB NOT NULL DEFAULT '{"unlocked":{},"stats":{}}'::jsonb;
