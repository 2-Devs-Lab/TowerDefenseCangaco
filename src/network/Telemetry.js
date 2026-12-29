/**
 * Telemetria agregada e anônima de playtest (abandono por nível).
 * Envia só evento + nível + duração; nenhum identificador do jogador.
 * Falha silenciosa: offline ou servidor fora nunca atrapalha o jogo.
 */
export function sendTelemetry(event, level, durationSec = 0) {
  try {
    if (typeof window === 'undefined' || !window.location?.protocol?.startsWith('http')) return;
    const payload = JSON.stringify({
      event,
      level,
      durationSec: Math.max(0, Math.round(durationSec)),
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/telemetry', blob)) return;
    }
    fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetria nunca pode quebrar o jogo.
  }
}

/**
 * Contadores agregados do Desafio Diário: envia só data, resultado,
 * ondas e duração. Falha silenciosa, igual à telemetria.
 */
export function sendDailyResult({ date, result, wavesCleared, stars = 0, durationSec = 0 }) {
  try {
    if (typeof window === 'undefined' || !window.location?.protocol?.startsWith('http')) return;
    const payload = JSON.stringify({
      date,
      result,
      wavesCleared,
      stars,
      durationSec: Math.max(0, Math.round(durationSec)),
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/daily-challenge/result', blob)) return;
    }
    fetch('/api/daily-challenge/result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Contador nunca pode quebrar o jogo.
  }
}

/** Resumo público dos contadores do desafio; null quando indisponível. */
export async function fetchDailySummary() {
  try {
    if (typeof window === 'undefined' || !window.location?.protocol?.startsWith('http')) {
      return null;
    }
    const res = await fetch('/api/daily-challenge/summary');
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.days) ? data.days : null;
  } catch {
    return null;
  }
}
