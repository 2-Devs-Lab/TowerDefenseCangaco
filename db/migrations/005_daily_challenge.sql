-- Contadores agregados e anônimos do Desafio Diário (issue #76):
-- só data do desafio, resultado, ondas e duração somados.
-- Nenhum identificador de jogador, IP ou sessão é gravado.
-- Idempotente: pode ser executado com segurança na inicialização do servidor.

CREATE TABLE IF NOT EXISTS daily_challenge_counters (
  challenge_date DATE NOT NULL,
  result VARCHAR(10) NOT NULL CHECK (result IN ('victory', 'defeat')),
  event_count BIGINT NOT NULL DEFAULT 0 CHECK (event_count >= 0),
  total_waves_cleared BIGINT NOT NULL DEFAULT 0 CHECK (total_waves_cleared >= 0),
  total_duration_sec BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_sec >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (challenge_date, result)
);
