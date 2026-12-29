-- Telemetria agregada e anônima de playtest: só contadores por nível/evento.
-- Nenhum identificador de jogador, IP ou sessão é gravado.
-- Idempotente: pode ser executado com segurança na inicialização do servidor.

CREATE TABLE IF NOT EXISTS telemetry_level_counters (
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 100),
  event VARCHAR(24) NOT NULL CHECK (event IN ('level_start', 'level_complete', 'level_abandon')),
  event_count BIGINT NOT NULL DEFAULT 0 CHECK (event_count >= 0),
  total_duration_sec BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_sec >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (level, event)
);
