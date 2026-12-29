-- Estoque de poderes consumíveis comprados com Créditos (issue #86).
-- JSONB validado no servidor por whitelist de ids e teto por poder.
-- Idempotente: pode ser executado com segurança na inicialização do servidor.

ALTER TABLE user_progress
  ADD COLUMN IF NOT EXISTS power_stock_json JSONB NOT NULL DEFAULT '{}'::jsonb;
