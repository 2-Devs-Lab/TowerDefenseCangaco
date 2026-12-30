/**
 * Curvas matemáticas determinísticas de balanceamento para a campanha de 100 níveis × 10 ondas.
 * - HP: curva extrema progressiva (issue #77): base mais resistente, ondas
 *   finais bem mais pesadas e crescimento forte até o nível 40, com
 *   desaceleração depois para a defesa completa continuar viável.
 * - Armadura: introduzida a partir do nível 6 com teto seguro de 58%.
 * - Economia (Réis): recompensas maiores no meio/fim para obrigar e permitir
 *   construir mais torres e evoluir durante as ondas, sem inflar o início.
 */

export const ENEMY_BASE_STATS = Object.freeze({
  cabra: {
    id: 'cabra',
    name: 'Cabra / Jagunço',
    role: 'Infantaria básica',
    hp: 60,
    speed: 2.45,
    armor: 0.0,
    reward: 10,
    villageDamage: 1,
    isBoss: false,
  },
  coiteiro: {
    id: 'coiteiro',
    name: 'Coiteiro / Escoteiro',
    role: 'Corredor veloz',
    hp: 38,
    speed: 3.85,
    armor: 0.0,
    reward: 11,
    villageDamage: 1,
    isBoss: false,
  },
  rifle: {
    id: 'rifle',
    name: 'Cangaceiro de Rifle',
    role: 'Armadura leve',
    hp: 128,
    speed: 1.95,
    armor: 0.16,
    reward: 17,
    villageDamage: 1,
    isBoss: false,
  },
  chefe_bando: {
    id: 'chefe_bando',
    name: 'Chefe de Bando',
    role: 'Chefe de Onda',
    hp: 500,
    speed: 1.38,
    armor: 0.18,
    reward: 85,
    villageDamage: 3,
    isBoss: true,
    slowResistance: 0.35,
  },
  chefe_regiao: {
    id: 'chefe_regiao',
    name: 'Chefe de Região',
    role: 'Líder com Habilidade Ativa',
    hp: 780,
    speed: 1.26,
    armor: 0.24,
    reward: 160,
    villageDamage: 5,
    isBoss: true,
    isRegionalBoss: true,
    slowResistance: 0.5,
  },
  couraceiro: {
    id: 'couraceiro',
    name: 'Couraceiro Blindado',
    role: 'Blindado anti-balístico',
    hp: 260,
    speed: 1.55,
    armor: 0.34,
    reward: 30,
    villageDamage: 2,
    isBoss: false,
    slowResistance: 0.3,
    // Força estratégia: tiro comum quase não entra; explosivo/perfuração sim.
    damageResist: { ballistic: 0.55 },
    damageVuln: { explosive: 1.35, pierce: 1.25 },
  },
  corredor_polvora: {
    id: 'corredor_polvora',
    name: 'Corredor de Pólvora',
    role: 'Velocista frágil',
    hp: 30,
    speed: 4.35,
    armor: 0.0,
    reward: 14,
    villageDamage: 1,
    isBoss: false,
    // Canhão lento erra o ritmo; controle/laço segura o corredor.
    damageResist: { explosive: 0.35 },
    slowVulnerability: 1.6,
  },
  meizinheiro: {
    id: 'meizinheiro',
    name: 'Meizinheiro do Bando',
    role: 'Curandeiro inimigo',
    hp: 150,
    speed: 1.8,
    armor: 0.08,
    reward: 34,
    villageDamage: 1,
    isBoss: false,
    // Prioridade de alvo: cura aliados próximos até cair.
    healAura: { radius: 3.4, fractionPerSec: 0.012, cooldown: 2.5 },
  },
  carro_boi: {
    id: 'carro_boi',
    name: 'Carro de Boi do Bando',
    role: 'Transporte blindado lento',
    // HP um pouco menor que o original: agora os bois vêm em comboio
    // (issue #80), então cada carro cai um pouco antes, mas o conjunto
    // pressiona muito mais. Recompensa generosa financia os upgrades.
    hp: 620,
    speed: 0.92,
    armor: 0.28,
    reward: 115,
    villageDamage: 4,
    isBoss: false,
    slowResistance: 0.55,
    // Ao ser destruído, os cangaceiros descem e seguem a pé.
    spawnOnDeath: { typeId: 'cabra', count: 4 },
  },
});

const HP_AT_40 = Math.pow(1.085, 39); // ~24.1x

/**
 * Multiplicador de HP por nível (1..100).
 * Crescimento exponencial controlado até o nível 40 e curva suave após o nível 40.
 */
export function getLevelHpMultiplier(level) {
  const L = Math.max(1, Math.min(120, level));
  if (L <= 40) {
    return Math.pow(1.085, L - 1);
  }
  const d = L - 40;
  const base = HP_AT_40 * (1 + 0.015 * d + 0.00016 * d * d);
  return L > 100 ? base * (1 + (L - 100) * 0.004) : base;
}

/**
 * Multiplicador intra-nível por onda (1..10).
 */
export function getWaveHpMultiplier(wave) {
  const W = Math.max(1, Math.min(10, wave));
  return 1 + 0.15 * (W - 1);
}

/**
 * Armadura adicional pelo nível (0 até nível 10; escala suavemente até teto seguro).
 */
export function getLevelArmorBonus(level) {
  if (level <= 5) return 0;
  return Math.min(0.42, (level - 5) * 0.005);
}

/**
 * Multiplicador de velocidade leve com teto seguro para manter legibilidade.
 */
export function getSpeedMultiplier(level, wave) {
  const levelFactor = 1 + Math.min(0.38, (level - 1) * 0.0042);
  const waveBurst = wave === 4 || wave === 8 ? 1.12 : wave >= 9 ? 1.06 : 1.0;
  return Math.min(1.55, levelFactor * waveBurst);
}

/**
 * Multiplicador anti-inflação de recompensas em Réis.
 */
export function getRewardMultiplier(level) {
  const L = Math.max(1, Math.min(120, level));
  return Math.pow(1 + 0.07 * (L - 1), 0.85);
}

/**
 * Orçamento inicial em Réis ao iniciar o nível L.
 */
export function getStartingReis(level) {
  const L = Math.max(1, Math.min(120, level));
  const biomeTier = Math.floor((L - 1) / 20);
  return Math.round(185 + (L - 1) * 20 + Math.min(5, biomeTier) * 120 + Math.max(0, L - 100) * 35);
}

/**
 * Bônus em Réis ao concluir a onda W do nível L.
 */
export function getWaveCompletionBonus(level, wave) {
  const base = 36 + wave * 8 + (wave === 5 ? 45 : 0) + (wave === 10 ? 90 : 0);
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

  const speed = Math.min(5.9, Number((base.speed * getSpeedMultiplier(level, wave)).toFixed(2)));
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
