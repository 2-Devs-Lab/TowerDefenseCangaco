/**
 * Curvas matemáticas determinísticas de balanceamento para a campanha de 100 níveis × 10 ondas.
 * - HP: exponencial suave do nível 1 ao 40, desacelerado após o nível 40 para manter jogabilidade.
 * - Armadura: introduzida a partir do nível 11 com teto seguro de 58%.
 * - Economia (Réis): crescimento sub-linear anti-inflação para manter torres e upgrades relevantes.
 */

export const ENEMY_BASE_STATS = Object.freeze({
  cabra: {
    id: 'cabra',
    name: 'Cabra / Jagunço',
    role: 'Infantaria básica',
    hp: 46,
    speed: 2.3,
    armor: 0.0,
    reward: 10,
    villageDamage: 1,
    isBoss: false,
  },
  coiteiro: {
    id: 'coiteiro',
    name: 'Coiteiro / Escoteiro',
    role: 'Corredor veloz',
    hp: 28,
    speed: 3.65,
    armor: 0.0,
    reward: 11,
    villageDamage: 1,
    isBoss: false,
  },
  rifle: {
    id: 'rifle',
    name: 'Cangaceiro de Rifle',
    role: 'Armadura leve',
    hp: 94,
    speed: 1.82,
    armor: 0.14,
    reward: 17,
    villageDamage: 1,
    isBoss: false,
  },
  chefe_bando: {
    id: 'chefe_bando',
    name: 'Chefe de Bando',
    role: 'Chefe de Onda',
    hp: 360,
    speed: 1.32,
    armor: 0.16,
    reward: 70,
    villageDamage: 3,
    isBoss: true,
    slowResistance: 0.35,
  },
  chefe_regiao: {
    id: 'chefe_regiao',
    name: 'Chefe de Região',
    role: 'Líder com Habilidade Ativa',
    hp: 580,
    speed: 1.2,
    armor: 0.22,
    reward: 130,
    villageDamage: 5,
    isBoss: true,
    isRegionalBoss: true,
    slowResistance: 0.5,
  },
});

const HP_AT_40 = Math.pow(1.072, 39); // ~15.05x

/**
 * Multiplicador de HP por nível (1..100).
 * Crescimento exponencial controlado até o nível 40 e curva suave após o nível 40.
 */
export function getLevelHpMultiplier(level) {
  const L = Math.max(1, Math.min(100, level));
  if (L <= 40) {
    return Math.pow(1.072, L - 1);
  }
  const d = L - 40;
  return HP_AT_40 * (1 + 0.042 * d + 0.00055 * d * d);
}

/**
 * Multiplicador intra-nível por onda (1..10).
 */
export function getWaveHpMultiplier(wave) {
  const W = Math.max(1, Math.min(10, wave));
  return 1 + 0.13 * (W - 1);
}

/**
 * Armadura adicional pelo nível (0 até nível 10; escala suavemente até teto seguro).
 */
export function getLevelArmorBonus(level) {
  if (level <= 10) return 0;
  return Math.min(0.36, (level - 10) * 0.0042);
}

/**
 * Multiplicador de velocidade leve com teto seguro para manter legibilidade.
 */
export function getSpeedMultiplier(level, wave) {
  const levelFactor = 1 + Math.min(0.28, (level - 1) * 0.0032);
  const waveBurst = wave === 4 || wave === 8 ? 1.08 : 1.0;
  return Math.min(1.42, levelFactor * waveBurst);
}

/**
 * Multiplicador anti-inflação de recompensas em Réis.
 */
export function getRewardMultiplier(level) {
  const L = Math.max(1, Math.min(100, level));
  return Math.pow(1 + 0.038 * (L - 1), 0.72);
}

/**
 * Orçamento inicial em Réis ao iniciar o nível L.
 */
export function getStartingReis(level) {
  const L = Math.max(1, Math.min(100, level));
  const biomeTier = Math.floor((L - 1) / 20);
  return Math.round(170 + (L - 1) * 10 + biomeTier * 55);
}

/**
 * Bônus em Réis ao concluir a onda W do nível L.
 */
export function getWaveCompletionBonus(level, wave) {
  const base = 24 + wave * 5 + (wave === 5 ? 25 : 0) + (wave === 10 ? 50 : 0);
  return Math.round(base * getRewardMultiplier(level));
}

/**
 * Bônus em Réis ao concluir o nível L.
 */
export function getLevelCompletionBonus(level) {
  return Math.round(100 * getRewardMultiplier(level));
}

/**
 * Calcula atributos finais de um inimigo no nível L e onda W.
 */
export function computeEnemyStats(typeId, level, wave, modifier = null) {
  const base = ENEMY_BASE_STATS[typeId];
  if (!base) throw new Error(`Tipo de inimigo desconhecido: ${typeId}`);

  const hpMult = getLevelHpMultiplier(level) * getWaveHpMultiplier(wave);
  const bossWaveScale = typeId === 'chefe_bando' && wave === 10 ? 1.45 : 1.0;
  const maxHp = Math.max(10, Math.round(base.hp * hpMult * bossWaveScale));

  const speed = Number((base.speed * getSpeedMultiplier(level, wave)).toFixed(2));
  const armor = Math.min(0.58, Number((base.armor + getLevelArmorBonus(level)).toFixed(3)));
  const ballisticResist = modifier?.id === 'ballistic_resist' ? 0.25 : 0;
  const reward = Math.max(4, Math.round(base.reward * getRewardMultiplier(level)));

  return {
    ...base,
    maxHp,
    speed,
    armor,
    ballisticResist,
    reward,
  };
}

/**
 * Calcula estrelas (1 a 3) conforme percentual de vida preservada da vila.
 */
export function computeStars(livesRemaining, maxLives) {
  if (livesRemaining <= 0) return 0;
  const ratio = livesRemaining / Math.max(1, maxLives);
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.5) return 2;
  return 1;
}
