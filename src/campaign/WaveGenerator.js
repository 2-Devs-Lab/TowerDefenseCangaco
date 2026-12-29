import { PRNG, levelSeed } from '../utils/PRNG.js';
import { computeEnemyStats, getWaveCompletionBonus } from './BalanceCurves.js';
import { getModifierForLevel, getRegionalBossConfig } from './Modifiers.js';

/**
 * Gera deterministicamente todas as 10 ondas de um nível (1..100),
 * totalizando 1.000 ondas sem arrays manuais fixos.
 *
 * Regras:
 * - Ondas 1–4: pressão crescente desde o início, com blindados já na onda 3.
 * - Onda 5: Chefe de Bando + escolta (e Carro de Boi do meio da campanha em diante).
 * - Ondas 6–9: combinações táticas densas, subchefes e Carros de Boi.
 * - Onda 10: clímax com chefes, escolta pesada e Carros de Boi.
 * Dificuldade extrema progressiva (issue #77): quantidade, HP, velocidade e
 * composição obrigam construir mais torres e evoluir durante as ondas.
 */
export function generateWavesForLevel(level, routeCount = 1, options = {}) {
  const densityMultiplier = Number.isFinite(options.densityMultiplier)
    ? options.densityMultiplier
    : 1;
  const intervalMultiplier = Number.isFinite(options.intervalMultiplier)
    ? options.intervalMultiplier
    : 1;
  const L = Math.max(1, Math.min(100, Math.round(level)));
  const modifier = getModifierForLevel(L);
  const regionalBoss = getRegionalBossConfig(L);
  const waves = [];

  for (let wave = 1; wave <= 10; wave++) {
    const prng = new PRNG(
      Number.isInteger(options.seed)
        ? (options.seed ^ Math.imul(wave, 104729)) >>> 0
        : levelSeed(L, wave)
    );
    const groups = [];

    // Quantidade base cresce intra-nível e suavemente com o nível
    const levelDensity = Math.floor(Math.min(10, (L - 1) * 0.11));
    const baseCount = Math.round((7 + wave * 2.4 + levelDensity) * densityMultiplier);
    const baseInterval =
      Math.max(0.26, 0.88 - wave * 0.05 - Math.min(0.22, L * 0.0022)) * intervalMultiplier;
    // Carros de Boi: transporte lento e muito resistente; ao cair, 4 cangaceiros descem.
    const cartCount =
      L < 8
        ? 0
        : wave === 10
          ? 1 + Math.floor(L / 35)
          : wave === 9
            ? 1 + Math.floor(L / 50)
            : wave === 6 || wave === 7
              ? 1
              : wave === 5 && L >= 30
                ? 1
                : 0;
    const pushCarts = (delay = 1.2) => {
      if (cartCount <= 0) return;
      pushGroup('carro_boi', cartCount, 3.2, delay, {
        riderStats: computeEnemyStats('cabra', L, wave, modifier),
      });
    };

    const pushGroup = (typeId, count, interval, delayBefore = 0, extra = {}) => {
      if (count <= 0) return;
      const stats = computeEnemyStats(typeId, L, wave, modifier);
      groups.push({
        typeId,
        count,
        interval: Number(interval.toFixed(2)),
        delayBefore: Number(delayBefore.toFixed(2)),
        stats,
        routeMode: routeCount > 1 ? 'alternate' : 'single',
        ...extra,
      });
    };

    if (wave === 1) {
      pushGroup('cabra', baseCount, baseInterval, 0);
      if (L >= 5)
        pushGroup('coiteiro', Math.max(2, Math.round(baseCount * 0.25)), baseInterval * 0.7, 0.8);
    } else if (wave === 2) {
      const fastCount = Math.max(3, Math.round(baseCount * 0.35));
      pushGroup('cabra', baseCount - fastCount, baseInterval, 0);
      pushGroup('coiteiro', fastCount, baseInterval * 0.72, 1.1);
    } else if (wave === 3) {
      const rifleCount = Math.max(3, Math.round(baseCount * 0.36));
      pushGroup('cabra', Math.round(baseCount * 0.55), baseInterval * 0.9, 0);
      pushGroup('rifle', rifleCount, baseInterval * 1.15, 0.8);
      pushGroup('coiteiro', Math.max(2, Math.round(baseCount * 0.22)), baseInterval * 0.7, 0.6);
    } else if (wave === 4) {
      // Onda de velocidade (Coiteiros)
      pushGroup('coiteiro', Math.round(baseCount * 0.62), baseInterval * 0.68, 0);
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.85, 0.9);
    } else if (wave === 5) {
      // Mini-chefe: Chefe de Bando + escolta
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.85, 0);
      pushGroup('chefe_bando', 1, 1.0, 1.0, {
        bossTitle: `Chefe de Bando · Nível ${L}`,
      });
      pushGroup('rifle', Math.max(4, Math.round(baseCount * 0.38)), baseInterval * 1.05, 0.8);
      pushCarts(1.4);
    } else if (wave === 6) {
      pushGroup('rifle', Math.round(baseCount * 0.58), baseInterval * 1.0, 0);
      pushGroup('cabra', Math.round(baseCount * 0.6), baseInterval * 0.82, 0.7);
      pushCarts(1.0);
    } else if (wave === 7) {
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.78, 0);
      pushGroup('coiteiro', Math.round(baseCount * 0.45), baseInterval * 0.62, 0.5);
      pushGroup('rifle', Math.round(baseCount * 0.38), baseInterval * 0.95, 0.8);
      pushCarts(1.1);
    } else if (wave === 8) {
      // Surto misto rápido e blindado
      pushGroup('coiteiro', Math.round(baseCount * 0.55), baseInterval * 0.58, 0);
      pushGroup('rifle', Math.round(baseCount * 0.48), baseInterval * 0.92, 0.6);
      if (L >= 15 && prng.chance(0.85)) {
        pushGroup('chefe_bando', 1, 1.0, 1.0, { bossTitle: 'Subchefe de Bando' });
      }
    } else if (wave === 9) {
      pushGroup('rifle', Math.round(baseCount * 0.52), baseInterval * 0.88, 0);
      pushGroup('cabra', Math.round(baseCount * 0.5), baseInterval * 0.72, 0.6);
      pushGroup('coiteiro', Math.round(baseCount * 0.42), baseInterval * 0.6, 0.5);
      pushCarts(0.9);
    } else {
      // Onda 10: Clímax com Chefe de Bando ou Chefe de Região (níveis múltiplos de 10)
      pushGroup('rifle', Math.max(4, Math.round(baseCount * 0.38)), baseInterval * 0.9, 0);
      pushGroup('coiteiro', Math.max(4, Math.round(baseCount * 0.34)), baseInterval * 0.65, 0.5);
      if (regionalBoss) {
        pushGroup('chefe_regiao', 1, 1.2, 1.2, {
          bossTitle: regionalBoss.title,
          ability: regionalBoss.ability,
        });
        // A partir do nível 50, Chefe de Região vem com 1 Chefe de Bando de guarda-costas
        if (L >= 40) {
          pushGroup('chefe_bando', 1, 1.5, 1.8, { bossTitle: 'Guarda-Costas do Bando' });
        }
      } else {
        const bossCount = L >= 45 ? 2 : 1;
        pushGroup('chefe_bando', bossCount, 2.2, 1.1, {
          bossTitle: `Grande Chefe do Nível ${L}`,
        });
      }
      pushGroup('cabra', Math.round(baseCount * 0.5), baseInterval * 0.72, 1.0);
      pushCarts(1.3);
    }

    const totalEnemies = groups.reduce((acc, g) => acc + g.count, 0);
    const hasBoss = groups.some((g) => g.stats.isBoss);
    const hasRegionalBoss = groups.some((g) => g.stats.isRegionalBoss);

    waves.push({
      level: L,
      wave,
      groups,
      totalEnemies,
      hasBoss,
      hasRegionalBoss,
      completionBonus: getWaveCompletionBonus(L, wave),
    });
  }

  return waves;
}
