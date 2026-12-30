/**
 * Defesas do servidor sem dependências externas:
 * - rate limit em memória para autenticação;
 * - sanitização anti-cheat básica do progresso/partidas enviados pelo cliente.
 *
 * Isto não substitui validação de gameplay no servidor, mas impede os abusos
 * triviais (valores absurdos, estruturas arbitrárias e força bruta simples)
 * sem quebrar saves legítimos do cliente atual.
 */

import { normalizeAchievementState } from '../src/core/Achievements.js';
import { getDailyDateString, isValidDailyDateString } from '../src/core/DailyChallenge.js';
import { normalizePowerStock } from '../src/core/Powers.js';
import { normalizeEndlessRecord } from '../src/core/EndlessMode.js';
import { normalizeRetentionState } from '../src/core/Retention.js';
import {
  mergePurchasedCharacters,
  normalizeKillsSpent,
  normalizePurchasedCharacters,
} from '../src/core/CharacterUnlocks.js';
import { normalizeProgressionState } from '../src/core/Expansion.js';

export const LIMITS = Object.freeze({
  credits: 50_000,
  totalKills: 5_000_000,
  totalBosses: 100_000,
  levelsCompleted: 100_000,
  matchKills: 5_000,
  matchBossKills: 20,
  matchCreditsEarned: 500,
  matchLivesRemaining: 50,
  matchDurationSec: 6 * 60 * 60,
});

const TOWER_IDS = [
  'volante',
  'bacamarte',
  'lacador',
  'canhao',
  'luneta',
  'cisterna',
  'arrependido',
  'sanfoneiro',
  'curandeira',
  'lampiao',
];
const TOWER_TIERS = ['lvl3', 'spec', 'overcharge'];
const VILLAGE_RANK_CAPS = { village_hp: 3, starting_reis: 3, sell_refund: 2 };

function clampInt(value, min, max, fallback = min) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeStarsByLevel(input) {
  const out = {};
  if (!isPlainObject(input)) return out;
  for (const [key, value] of Object.entries(input)) {
    const lvl = Number(key);
    if (!Number.isInteger(lvl) || lvl < 1 || lvl > 120) continue;
    const stars = clampInt(value, 0, 3, 0);
    if (stars > 0) out[key] = stars;
  }
  return out;
}

export function sanitizeShopUnlocks(input) {
  const towers = {};
  const rawTowers = isPlainObject(input?.towers) ? input.towers : {};
  for (const towerId of TOWER_IDS) {
    for (const tier of TOWER_TIERS) {
      const key = `tower:${towerId}:${tier}`;
      if (rawTowers[key] === true) towers[key] = true;
    }
  }

  const village = {};
  const rawVillage = isPlainObject(input?.village) ? input.village : {};
  for (const [itemId, cap] of Object.entries(VILLAGE_RANK_CAPS)) {
    village[itemId] = clampInt(rawVillage[itemId], 0, cap, 0);
  }

  return {
    towers,
    // Compra antecipada: só ids compráveis, só `true` (whitelist anti-cheat).
    characters: normalizePurchasedCharacters(input?.characters),
    village,
  };
}

/** Desbloqueios permanentes nunca regridem ao sincronizar a nuvem. */
export function mergeShopUnlocks(a, b) {
  const left = sanitizeShopUnlocks(a);
  const right = sanitizeShopUnlocks(b);
  const village = {};
  for (const itemId of Object.keys(VILLAGE_RANK_CAPS)) {
    village[itemId] = Math.max(left.village[itemId], right.village[itemId]);
  }
  return {
    towers: { ...left.towers, ...right.towers },
    characters: mergePurchasedCharacters(left.characters, right.characters),
    village,
  };
}

/** Estoque de poderes: só ids do catálogo, teto por poder (issue #86). */
export function sanitizePowerStock(input) {
  return normalizePowerStock(input);
}

/** Recorde sem limites: tetos plausíveis por campo (issue #87). */
export function sanitizeEndlessRecord(input) {
  return normalizeEndlessRecord(input);
}

export function sanitizeSettings(input) {
  const raw = isPlainObject(input) ? input : {};
  const speed = [1, 2, 4].includes(Number(raw.defaultSpeed)) ? Number(raw.defaultSpeed) : 1;
  return {
    autoCall: raw.autoCall === true,
    defaultSpeed: speed,
    muted: raw.muted === true,
    music: raw.music !== false,
    menusHidden: raw.menusHidden === true,
    dailyCardMinimized: raw.dailyCardMinimized === true,
    // Modo Livre é recurso local de teste: nunca vira progresso na nuvem.
    freePlayUnlocked: false,
  };
}

/**
 * Conquistas: só ids do catálogo, datas válidas e contadores com teto.
 * Valores absurdos são cortados, nunca confiados como estão.
 */
/** Retenção: datas sem futuro, semana atual, tetos de score/métricas. */
export function sanitizeProgression(input, achievements) {
  return normalizeProgressionState(input, achievements?.unlocked || null);
}
export function sanitizeRetention(input) {
  return normalizeRetentionState(input);
}

export function sanitizeAchievements(input) {
  return normalizeAchievementState(input);
}

export function sanitizeProgressInput(body = {}) {
  const raw = isPlainObject(body) ? body : {};
  const starsByLevel = sanitizeStarsByLevel(raw.starsByLevel);
  const starredLevels = Object.keys(starsByLevel).map(Number);
  const maxStarredLevel = starredLevels.length ? Math.max(...starredLevels) : 0;
  const totalStars = Object.values(starsByLevel).reduce((acc, s) => acc + s, 0);

  // Consistência mínima: só dá para ter desbloqueado até um nível além do
  // maior nível com estrela (ou o nível 1, no começo do jogo).
  const maxUnlocked = Math.min(120, maxStarredLevel + 1);
  const unlockedLevel = Math.min(clampInt(raw.unlockedLevel, 1, 120, 1), maxUnlocked);
  const currentLevel = Math.min(clampInt(raw.currentLevel, 1, 120, 1), unlockedLevel);

  const achievements = sanitizeAchievements(raw.achievements);
  return {
    unlockedLevel,
    currentLevel,
    credits: clampInt(raw.credits, 0, LIMITS.credits, 0),
    totalStars: Math.min(360, totalStars),
    totalKills: clampInt(raw.stats?.totalKills, 0, LIMITS.totalKills, 0),
    // Abates gastos liberando personagens: nunca acima do total histórico,
    // senão o saldo gastável ficaria negativo/inventado.
    killsSpent: normalizeKillsSpent(
      raw.stats?.killsSpent,
      clampInt(raw.stats?.totalKills, 0, LIMITS.totalKills, 0)
    ),
    totalBosses: clampInt(raw.stats?.totalBossesDefeated, 0, LIMITS.totalBosses, 0),
    levelsCompleted: clampInt(raw.stats?.levelsCompleted, 0, LIMITS.levelsCompleted, 0),
    starsByLevel,
    shopUnlocks: sanitizeShopUnlocks(raw.shopUnlocks),
    settings: sanitizeSettings(raw.settings),
    achievements,
    progression: normalizeProgressionState(raw.progression, achievements.unlocked),
    powerStock: sanitizePowerStock(raw.powerStock),
    endlessRecord: sanitizeEndlessRecord(raw.endlessRecord),
    retention: sanitizeRetention(raw.retention),
  };
}

export function sanitizeMatchInput(body = {}) {
  const raw = isPlainObject(body) ? body : {};
  const result = raw.result === 'victory' ? 'victory' : 'defeat';
  const wavesCleared = result === 'victory' ? 10 : clampInt(raw.wavesCleared, 0, 9, 0);
  return {
    level: clampInt(raw.level, 1, 120, 1),
    result,
    wavesCleared,
    stars: result === 'victory' ? clampInt(raw.stars, 1, 3, 1) : 0,
    kills: clampInt(raw.kills, 0, LIMITS.matchKills, 0),
    bossKills: clampInt(raw.bossKills, 0, LIMITS.matchBossKills, 0),
    creditsEarned:
      result === 'victory' ? clampInt(raw.creditsEarned, 0, LIMITS.matchCreditsEarned, 0) : 0,
    livesRemaining:
      result === 'victory' ? clampInt(raw.livesRemaining, 0, LIMITS.matchLivesRemaining, 0) : 0,
    durationSec: clampInt(raw.durationSec, 0, LIMITS.matchDurationSec, 0),
  };
}

/**
 * Rate limiter simples de janela fixa, em memória.
 * Adequado para uma instância; atrás de múltiplas instâncias, migrar para
 * Redis/banco. `now` é injetável para testes determinísticos.
 */
export class RateLimiter {
  constructor({ windowMs = 15 * 60 * 1000, max = 10, now = () => Date.now() } = {}) {
    this.windowMs = windowMs;
    this.max = max;
    this.now = now;
    this.buckets = new Map();
  }

  _prune(nowMs) {
    if (this.buckets.size < 1000) return;
    for (const [key, bucket] of this.buckets) {
      if (nowMs - bucket.startedAt >= this.windowMs) this.buckets.delete(key);
    }
  }

  check(key) {
    const nowMs = this.now();
    this._prune(nowMs);
    const bucket = this.buckets.get(key);
    if (!bucket || nowMs - bucket.startedAt >= this.windowMs) {
      this.buckets.set(key, { startedAt: nowMs, count: 1 });
      return { allowed: true, remaining: this.max - 1, retryAfterSec: 0 };
    }
    if (bucket.count >= this.max) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((bucket.startedAt + this.windowMs - nowMs) / 1000)),
      };
    }
    bucket.count += 1;
    return { allowed: true, remaining: this.max - bucket.count, retryAfterSec: 0 };
  }

  reset(key) {
    this.buckets.delete(key);
  }
}

export function getClientIp(req) {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = String(req.headers?.['x-forwarded-for'] || '')
      .split(',')[0]
      .trim();
    if (forwarded) return forwarded;
  }
  return req.socket?.remoteAddress || 'unknown';
}

export const TELEMETRY_EVENTS = Object.freeze(['level_start', 'level_complete', 'level_abandon']);

/**
 * Valida evento de telemetria agregada. Retorna null para entrada inválida
 * (evento fora da whitelist ou nível fora de 1–100); duração é limitada.
 * Nenhum campo identificador é aceito ou repassado.
 */
export function sanitizeTelemetryInput(body = {}) {
  const raw = isPlainObject(body) ? body : {};
  if (!TELEMETRY_EVENTS.includes(raw.event)) return null;
  const level = Number(raw.level);
  if (!Number.isInteger(level) || level < 1 || level > 120) return null;
  return {
    event: raw.event,
    level,
    durationSec: clampInt(raw.durationSec, 0, LIMITS.matchDurationSec, 0),
  };
}

/** Transforma linhas (level, event, event_count, total_duration_sec) em resumo por nível. */
export function summarizeTelemetryRows(rows = []) {
  const byLevel = new Map();
  for (const row of rows) {
    const level = Number(row.level);
    if (!Number.isInteger(level) || level < 1 || level > 100) continue;
    if (!byLevel.has(level)) {
      byLevel.set(level, {
        level,
        starts: 0,
        completes: 0,
        abandons: 0,
        abandonRate: 0,
        avgCompleteDurationSec: 0,
        _completeDuration: 0,
      });
    }
    const entry = byLevel.get(level);
    const count = Math.max(0, Number(row.event_count) || 0);
    if (row.event === 'level_start') entry.starts += count;
    else if (row.event === 'level_complete') {
      entry.completes += count;
      entry._completeDuration += Math.max(0, Number(row.total_duration_sec) || 0);
    } else if (row.event === 'level_abandon') entry.abandons += count;
  }
  return [...byLevel.values()]
    .sort((a, b) => a.level - b.level)
    .map(({ _completeDuration, ...entry }) => ({
      ...entry,
      abandonRate: entry.starts > 0 ? Number((entry.abandons / entry.starts).toFixed(4)) : 0,
      avgCompleteDurationSec:
        entry.completes > 0 ? Math.round(_completeDuration / entry.completes) : 0,
    }));
}

/**
 * Contadores agregados do Desafio Diário (issue #76): só data, resultado,
 * ondas e duração. Data futura (fuso America/Sao_Paulo) é rejeitada e
 * nenhum identificador do jogador é aceito ou gravado.
 */
export function sanitizeDailyCounterInput(body = {}, now = new Date()) {
  const raw = isPlainObject(body) ? body : {};
  if (!isValidDailyDateString(raw.date)) return null;
  if (raw.date > getDailyDateString(now)) return null;
  if (raw.result !== 'victory' && raw.result !== 'defeat') return null;
  const wavesCleared = clampInt(raw.wavesCleared, 0, 10, -1);
  if (wavesCleared < 0) return null;
  if (raw.result === 'victory' && wavesCleared !== 10) return null;
  if (raw.result === 'defeat' && wavesCleared >= 10) return null;
  return {
    date: raw.date,
    result: raw.result,
    wavesCleared,
    stars: raw.result === 'victory' ? clampInt(raw.stars, 1, 3, 1) : 0,
    durationSec: clampInt(raw.durationSec, 0, LIMITS.matchDurationSec, 0),
  };
}

/** Transforma linhas de contadores diários em resumo público por data. */
export function summarizeDailyCounterRows(rows = []) {
  const byDate = new Map();
  for (const row of rows) {
    const date =
      row.challenge_date instanceof Date
        ? row.challenge_date.toISOString().slice(0, 10)
        : String(row.challenge_date || '').slice(0, 10);
    if (!isValidDailyDateString(date)) continue;
    if (!byDate.has(date)) {
      byDate.set(date, {
        date,
        attempts: 0,
        victories: 0,
        defeats: 0,
        winRate: 0,
        avgWavesCleared: 0,
        avgDurationSec: 0,
        _waves: 0,
        _duration: 0,
      });
    }
    const entry = byDate.get(date);
    const count = Math.max(0, Number(row.event_count) || 0);
    entry.attempts += count;
    if (row.result === 'victory') entry.victories += count;
    else if (row.result === 'defeat') entry.defeats += count;
    entry._waves += Math.max(0, Number(row.total_waves_cleared) || 0);
    entry._duration += Math.max(0, Number(row.total_duration_sec) || 0);
  }
  return [...byDate.values()]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map(({ _waves, _duration, ...entry }) => ({
      ...entry,
      winRate: entry.attempts > 0 ? Number((entry.victories / entry.attempts).toFixed(4)) : 0,
      avgWavesCleared: entry.attempts > 0 ? Number((_waves / entry.attempts).toFixed(2)) : 0,
      avgDurationSec: entry.attempts > 0 ? Math.round(_duration / entry.attempts) : 0,
    }));
}
