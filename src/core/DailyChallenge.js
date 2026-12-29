import { PRNG } from '../utils/PRNG.js';

/**
 * Desafio Diário compartilhado (issue #76): lógica pura, sem DOM/Three.
 *
 * A data do desafio é sempre a data civil em America/Sao_Paulo e a seed
 * deriva só dessa data: todo mundo que abre o desafio no mesmo dia joga
 * exatamente o mesmo mapa, modificador e ondas. O mesmo módulo é usado
 * pelo cliente, pelos testes e pela validação do servidor.
 */

export const DAILY_TIME_ZONE = 'America/Sao_Paulo';
export const DAILY_MODIFIER_IDS = Object.freeze([
  'dust_storm',
  'bifurcated_path',
  'mud_gravel',
  'ballistic_resist',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Data civil (AAAA-MM-DD) em America/Sao_Paulo para um instante dado. */
export function getDailyDateString(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DAILY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

/** Verdadeiro só para AAAA-MM-DD que existe no calendário. */
export function isValidDailyDateString(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 2020 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Soma dias a uma data AAAA-MM-DD (aritmética civil, sem fuso). */
export function addDailyDays(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Interpreta o parâmetro ?desafio=AAAA-MM-DD.
 * Retorna null quando ausente, malformado, inexistente ou futuro
 * (histórico é permitido, amanhã não).
 */
export function parseDailyChallengeParam(search, now = new Date()) {
  let raw;
  try {
    raw = new URLSearchParams(search || '').get('desafio');
  } catch {
    return null;
  }
  if (!raw || !isValidDailyDateString(raw)) return null;
  const today = getDailyDateString(now);
  if (raw > today) return null;
  return { date: raw, isToday: raw === today };
}

/** Seed determinística da data (FNV-1a + mistura final). */
export function dailySeed(dateStr) {
  let hash = 0x811c9dc5;
  const text = `volante-desafio-diario:${dateStr}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0 || 1;
}

/**
 * Parâmetros do desafio de uma data: nível equivalente da campanha
 * (dificuldade alta, mas jogável), modificador do dia e ajustes finos
 * de densidade/intervalo das ondas. Tudo derivado da seed da data.
 */
export function getDailyChallenge(dateStr) {
  if (!isValidDailyDateString(dateStr)) return null;
  const seed = dailySeed(dateStr);
  const prng = new PRNG(seed);
  const equivalentLevel = prng.int(20, 70);
  const modifierId = prng.pick(DAILY_MODIFIER_IDS);
  const densityMultiplier = Number(prng.range(0.95, 1.16).toFixed(3));
  const intervalMultiplier = Number(prng.range(0.9, 1.0).toFixed(3));
  return {
    date: dateStr,
    seed,
    equivalentLevel,
    modifierId,
    densityMultiplier,
    intervalMultiplier,
    totalWaves: 10,
  };
}

/** Milissegundos até a próxima meia-noite em America/Sao_Paulo. */
export function msUntilNextDaily(now = new Date()) {
  const today = getDailyDateString(now);
  // Instante UTC da meia-noite de SP do dia seguinte: SP é UTC-3 o ano
  // todo desde 2019 (sem horário de verão), mas calculamos o offset real
  // via Intl para não depender dessa premissa.
  const nextDate = addDailyDays(today, 1);
  const [year, month, day] = nextDate.split('-').map(Number);
  const guessUtc = Date.UTC(year, month - 1, day, 3, 0, 0);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DAILY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(guessUtc));
  const byType = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  const shownAsUtc = Date.UTC(
    byType.year,
    byType.month - 1,
    byType.day,
    byType.hour,
    byType.minute,
    byType.second
  );
  const offsetMs = shownAsUtc - guessUtc;
  const midnightUtc = Date.UTC(year, month - 1, day) - offsetMs;
  return Math.max(0, midnightUtc - now.getTime());
}

export function formatDailyCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

export function formatDailyDateLabel(dateStr) {
  if (!isValidDailyDateString(dateStr)) return dateStr;
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

function clampInt(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** Normaliza um resultado de desafio guardado no save. */
export function normalizeDailyResult(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!isValidDailyDateString(raw.date)) return null;
  const result = raw.result === 'victory' ? 'victory' : raw.result === 'defeat' ? 'defeat' : null;
  if (!result) return null;
  return {
    date: raw.date,
    result,
    wavesCleared: clampInt(raw.wavesCleared, 0, 10),
    stars: result === 'victory' ? clampInt(raw.stars, 1, 3) : 0,
    livesRemaining: clampInt(raw.livesRemaining, 0, 999),
    kills: clampInt(raw.kills, 0, 100_000),
    durationSec: clampInt(raw.durationSec, 0, 6 * 60 * 60),
    attempts: clampInt(raw.attempts, 1, 100_000),
    playedAt: typeof raw.playedAt === 'string' ? raw.playedAt : null,
  };
}

/** Normaliza o mapa data -> melhor resultado guardado no save. */
export function normalizeDailyResults(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [date, raw] of Object.entries(input)) {
    const normalized = normalizeDailyResult({ ...raw, date });
    if (normalized) out[date] = normalized;
  }
  return out;
}

/** Compara dois resultados do mesmo dia: vitória > ondas > estrelas > vidas. */
export function isBetterDailyResult(candidate, current) {
  if (!current) return true;
  const score = (r) =>
    (r.result === 'victory' ? 1000 : 0) + r.wavesCleared * 10 + r.stars * 3 + r.livesRemaining;
  return score(candidate) > score(current);
}

/**
 * Maior sequência de dias consecutivos com desafio concluído
 * (vitória ou derrota contam como participação).
 */
export function computeDailyStreak(results) {
  const dates = Object.keys(normalizeDailyResults(results)).sort();
  let best = 0;
  let current = 0;
  let previous = null;
  for (const date of dates) {
    current = previous && addDailyDays(previous, 1) === date ? current + 1 : 1;
    best = Math.max(best, current);
    previous = date;
  }
  return best;
}

/** Texto de compartilhamento em versos de cordel, com o link do desafio. */
export function buildDailyShareText({ date, result, wavesCleared = 0, stars = 0, url = '' }) {
  const label = formatDailyDateLabel(date);
  const lines =
    result === 'victory'
      ? [
          `🌵 Desafio do Dia ${label} — Volante do Sertão`,
          `Defendi a vila e o poço: vitória com ${'★'.repeat(Math.max(1, Math.min(3, stars)))}${'☆'.repeat(3 - Math.max(1, Math.min(3, stars)))}!`,
          'O bando veio forte, mas a volante aguentou o rojão.',
          'Encara o mesmo desafio que eu?',
        ]
      : [
          `🌵 Desafio do Dia ${label} — Volante do Sertão`,
          `Caí na onda ${Math.max(1, Math.min(10, wavesCleared + 1))} de 10, mas o sertão não se entrega.`,
          'Amanhã tem revanche, com o mesmo bando pra todo mundo.',
          'Encara o mesmo desafio que eu?',
        ];
  if (url) lines.push(url);
  return lines.join('\n');
}

export function dailyChallengeUrl(origin, dateStr) {
  const base = String(origin || '').replace(/\/+$/, '');
  return `${base}/?desafio=${dateStr}`;
}
