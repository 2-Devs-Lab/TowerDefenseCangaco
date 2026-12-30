import { computeEnemyStats, getWaveCompletionBonus } from '../campaign/BalanceCurves.js';
import { getModifierForLevel } from '../campaign/Modifiers.js';
import { POWER_LIST, POWER_STOCK_CAP } from './Powers.js';

/**
 * Modo Sem Limites (issue #87): após vencer o nível, a horda continua no
 * mesmo mapa escalando a cada onda — HP exponencial, mais inimigos,
 * velocidade e armadura com teto, chefes e carros de boi periódicos.
 * Módulo puro: geração de onda, escala, recompensa anti-farm e recorde.
 */

export const ENDLESS_MILESTONE_WAVES = 25;
export const ENDLESS_RECORD_CAPS = Object.freeze({
  bestWaves: 2000,
  bestLevel: 100,
  runs: 100_000,
  totalWaves: 1_000_000,
});

/** Escala da onda sem limites n (1 = primeira após a vitória, onda 11). */
export function endlessScaling(n) {
  const wave = Math.max(1, Math.round(n));
  return {
    wave,
    hpMultiplier: Math.pow(1.14, wave - 1) * (1 + 0.02 * (wave - 1)),
    countBonus: Math.min(26, Math.floor((wave - 1) * 0.9)),
    speedMultiplier: Math.min(1.35, 1 + 0.012 * (wave - 1)),
    armorBonus: Math.min(0.18, 0.004 * (wave - 1)),
    intervalMultiplier: Math.max(0.55, 1 - 0.012 * (wave - 1)),
    bossCount: wave % 10 === 0 ? 2 : wave % 5 === 0 ? 1 : 0,
    regionalBoss: wave % 25 === 0,
    cartCount: Math.min(5, 1 + Math.floor(wave / 6)),
  };
}

function scaledStats(typeId, level, wave, scaling, modifier) {
  const base = computeEnemyStats(typeId, level, 10, modifier);
  return {
    ...base,
    maxHp: Math.max(10, Math.round(base.maxHp * scaling.hpMultiplier)),
    speed: Number((base.speed * scaling.speedMultiplier).toFixed(2)),
    armor: Math.min(0.58, Number((base.armor + scaling.armorBonus).toFixed(3))),
    // Réis por abate crescem devagar: financiar upgrades sem inflar.
    reward: Math.max(4, Math.round(base.reward * (1 + Math.min(1.2, 0.03 * (wave - 1))))),
  };
}

/**
 * Gera a onda sem limites n do nível, no mesmo formato das ondas da
 * campanha ({wave, groups, completionBonus, hasBoss, hasRegionalBoss}).
 * `wave` exibida = 10 + n.
 */
export function generateEndlessWave(level, n, routeCount = 1) {
  const L = Math.max(1, Math.min(100, Math.round(level)));
  const scaling = endlessScaling(n);
  const wave = scaling.wave;
  const modifier = getModifierForLevel(L);
  const groups = [];
  const interval = (base) => Number(Math.max(0.16, base * scaling.intervalMultiplier).toFixed(2));
  const push = (typeId, count, baseInterval, delayBefore = 0, extra = {}) => {
    if (count <= 0) return;
    groups.push({
      typeId,
      count,
      interval: interval(baseInterval),
      delayBefore,
      stats: scaledStats(typeId, L, wave, scaling, modifier),
      routeMode: routeCount > 1 ? 'alternate' : 'single',
      ...extra,
    });
  };

  const base = 16 + scaling.countBonus;
  // Composição gira a cada onda para não virar a mesma horda sempre.
  const flavor = wave % 4;
  if (flavor === 1) {
    push('cabra', Math.round(base * 0.55), 0.5);
    push('rifle', Math.round(base * 0.4), 0.62, 0.8);
    push('coiteiro', Math.round(base * 0.3), 0.4, 0.6);
  } else if (flavor === 2) {
    push('coiteiro', Math.round(base * 0.6), 0.38);
    push('cabra', Math.round(base * 0.5), 0.48, 0.9);
    push('rifle', Math.round(base * 0.3), 0.6, 0.7);
  } else if (flavor === 3) {
    push('rifle', Math.round(base * 0.55), 0.58);
    push('cabra', Math.round(base * 0.55), 0.46, 0.7);
    push('coiteiro', Math.round(base * 0.35), 0.4, 0.5);
  } else {
    push('cabra', Math.round(base * 0.45), 0.44);
    push('coiteiro', Math.round(base * 0.45), 0.38, 0.5);
    push('rifle', Math.round(base * 0.45), 0.56, 0.6);
  }
  if (wave >= 3) push('corredor_polvora', Math.max(2, Math.round(base * 0.16)), 0.42, 0.6);
  if (wave >= 5) push('couraceiro', Math.max(1, Math.round(base * 0.12)), 0.9, 0.8);
  if (wave >= 8) push('meizinheiro', wave >= 25 ? 2 : 1, 2.4, 1.0);
  push('carro_boi', scaling.cartCount, 2.8, 1.0, {
    riderStats: scaledStats('cabra', L, wave, scaling, modifier),
  });
  if (scaling.bossCount > 0) {
    push('chefe_bando', scaling.bossCount, 2.2, 1.2, {
      bossTitle: `Chefe Sem Limites · Onda ${wave}`,
    });
  }
  if (scaling.regionalBoss) {
    push('chefe_regiao', 1, 1.0, 1.6, {
      bossTitle: `Líder do Bando Sem Limites · Onda ${wave}`,
    });
  }

  return {
    wave: 10 + wave,
    endlessWave: wave,
    groups,
    completionBonus: Math.round(getWaveCompletionBonus(L, 10) * (1 + Math.min(1.5, 0.04 * wave))),
    hasBoss: scaling.bossCount > 0 || scaling.regionalBoss,
    hasRegionalBoss: scaling.regionalBoss,
  };
}

/**
 * Créditos totais devidos por uma corrida sem limites (anti-farm:
 * crescimento sublinear com teto por corrida — farmar onda fácil rende
 * cada vez menos por onda, e o teto corta o infinito).
 */
export function endlessCreditsEntitlement(level, wavesSurvived) {
  const L = Math.max(1, Math.min(100, Math.round(level)));
  const waves = Math.max(0, Math.round(wavesSurvived));
  if (waves === 0) return 0;
  const raw = (Math.sqrt(waves) * 8 + waves * 0.6) * (0.6 + L / 100);
  return Math.min(180, Math.round(raw));
}

/** Marco de prêmio: a cada 25 ondas sobrevividas. */
export function isEndlessMilestone(wavesSurvived) {
  return wavesSurvived > 0 && wavesSurvived % ENDLESS_MILESTONE_WAVES === 0;
}

/**
 * Escolhe o poder do prêmio: o de menor estoque (empate sorteado com o
 * `random` injetável). Retorna null se todos os estoques estão cheios.
 */
export function chooseMilestonePower(stock = {}, random = Math.random) {
  const candidates = POWER_LIST.filter((def) => (stock[def.id] || 0) < POWER_STOCK_CAP);
  if (candidates.length === 0) return null;
  const minStock = Math.min(...candidates.map((def) => stock[def.id] || 0));
  const tied = candidates.filter((def) => (stock[def.id] || 0) === minStock);
  return tied[Math.min(tied.length - 1, Math.floor(random() * tied.length))];
}

function clampInt(value, cap) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(0, Math.min(cap, n)) : 0;
}

/** Recorde sem limites normalizado (anti-cheat local e do servidor). */
export function normalizeEndlessRecord(input) {
  const raw = input && typeof input === 'object' ? input : {};
  return {
    bestWaves: clampInt(raw.bestWaves, ENDLESS_RECORD_CAPS.bestWaves),
    bestLevel: clampInt(raw.bestLevel, ENDLESS_RECORD_CAPS.bestLevel),
    runs: clampInt(raw.runs, ENDLESS_RECORD_CAPS.runs),
    totalWaves: clampInt(raw.totalWaves, ENDLESS_RECORD_CAPS.totalWaves),
  };
}

/** Mescla recordes sem regredir (local × nuvem). */
export function mergeEndlessRecords(a, b) {
  const left = normalizeEndlessRecord(a);
  const right = normalizeEndlessRecord(b);
  const best = right.bestWaves > left.bestWaves ? right : left;
  return {
    bestWaves: best.bestWaves,
    bestLevel: best.bestLevel,
    runs: Math.max(left.runs, right.runs),
    totalWaves: Math.max(left.totalWaves, right.totalWaves),
  };
}
