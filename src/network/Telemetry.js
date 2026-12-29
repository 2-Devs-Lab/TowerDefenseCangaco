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
