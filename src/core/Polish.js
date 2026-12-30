/**
 * Polimento compartilhável: texto de cordel da vitória, duração legível
 * e padrões de vibração. Lógica pura para cliente e testes.
 */

export const VIBRATION_PATTERNS = Object.freeze({
  lifeLost: Object.freeze([35]),
  victory: Object.freeze([45, 60, 90]),
});

function clampInt(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function formatDuration(durationSec) {
  const total = clampInt(durationSec, 0, 6 * 60 * 60);
  if (total <= 0) return '—';
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}min ${String(seconds).padStart(2, '0')}s`;
}

export function buildVictoryShareText({
  level = 1,
  stars = 0,
  kills = 0,
  bossKills = 0,
  livesRemaining = 0,
  maxLives = 0,
  creditsEarned = 0,
  durationSec = 0,
  dailyLabel = '',
  coopPlayers = 0,
  url = '',
} = {}) {
  const safeStars = clampInt(stars, 0, 3);
  const starText = `${'★'.repeat(safeStars)}${'☆'.repeat(3 - safeStars)}`;
  const title = dailyLabel
    ? `🌵 Desafio do Dia ${dailyLabel} vencido — Lampião Defense`
    : coopPlayers > 1
      ? `🌵 Vitória coop no nível ${clampInt(level, 1, 100)} — Lampião Defense`
      : `🌵 Vitória no nível ${clampInt(level, 1, 100)} — Lampião Defense`;
  const lines = [
    title,
    `No cordel do sertão eu conto: ${starText} e a vila de pé!`,
    `💀 ${clampInt(kills, 0, 100000).toLocaleString('pt-BR')} abates · 👑 ${clampInt(bossKills, 0, 1000)} chefes · ❤️ ${clampInt(livesRemaining, 0, 999)}/${clampInt(maxLives, 0, 999)} vidas`,
  ];
  if (durationSec > 0) lines.push(`⏱️ Tempo de peleja: ${formatDuration(durationSec)}`);
  if (creditsEarned > 0)
    lines.push(`🎖️ +${clampInt(creditsEarned, 0, 100000)} créditos para a Armaria`);
  if (coopPlayers > 1) lines.push(`👥 Bando de ${clampInt(coopPlayers, 2, 10)} defendendo junto.`);
  lines.push('O bando veio forte, mas a volante aguentou o rojão.', 'Encara essa horda também?');
  if (url) lines.push(url);
  return lines.join('\n');
}

export function vibrate(pattern, nav = globalThis.navigator) {
  try {
    return Boolean(nav?.vibrate?.([...pattern]));
  } catch {
    return false;
  }
}
