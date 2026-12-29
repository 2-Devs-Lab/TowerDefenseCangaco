-- Recorde do modo sem limites (issue #87): ondas sobrevividas após a vitória.
-- JSONB validado no servidor com tetos plausíveis por campo.
-- Idempotente: pode ser executado com segurança na inicialização do servidor.

ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS endless_record_json JSONB NOT NULL DEFAULT '{}'::jsonb;
