import { PRNG, levelSeed } from '../utils/PRNG.js';
import { computeEnemyStats, getWaveCompletionBonus } from './BalanceCurves.js';
import { getModifierForLevel, getRegionalBossConfig } from './Modifiers.js';

/**
 * Gera deterministicamente todas as 10 ondas de um nível (1..100),
 * totalizando 1.000 ondas sem arrays manuais fixos.
 *
 * Regras:
 * - Ondas 1–4: escalonamento gradual de quantidade e densidade.
 * - Onda 5: Chefe de Bando + escolta.
 * - Ondas 6–9: combinações táticas (velozes + blindados) e maior densidade.
 * - Onda 10: Chefe de Bando reforçado — ou Chefe de Região nos níveis múltiplos de 10.
 */
export function generateWavesForLevel(level, routeCount = 1) {
  const L = Math.max(1, Math.min(100, Math.round(level)));
  const modifier = getModifierForLevel(L);
  const regionalBoss = getRegionalBossConfig(L);
  const waves = [];

  for (let wave = 1; wave <= 10; wave++) {
    const prng = new PRNG(levelSeed(L, wave));
    const groups = [];

    // Quantidade base cresce intra-nível e suavemente com o nível
    const levelDensity = Math.floor(Math.min(10, (L - 1) * 0.11));
    const baseCount = 6 + wave * 2 + levelDensity;
    const baseInterval = Math.max(0.32, 0.96 - wave * 0.045 - Math.min(0.18, L * 0.0018));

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
    } else if (wave === 2) {
      const fastCount = Math.max(3, Math.round(baseCount * 0.35));
      pushGroup('cabra', baseCount - fastCount, baseInterval, 0);
      pushGroup('coiteiro', fastCount, baseInterval * 0.72, 1.1);
    } else if (wave === 3) {
      const rifleCount = L >= 3 || wave >= 3 ? Math.max(2, Math.round(baseCount * 0.28)) : 0;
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
      pushGroup('rifle', Math.max(3, Math.round(baseCount * 0.3)), baseInterval * 1.05, 0.8);
    } else if (wave === 6) {
      pushGroup('rifle', Math.round(baseCount * 0.5), baseInterval * 1.0, 0);
      pushGroup('cabra', Math.round(baseCount * 0.55), baseInterval * 0.82, 0.7);
    } else if (wave === 7) {
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.78, 0);
      pushGroup('coiteiro', Math.round(baseCount * 0.45), baseInterval * 0.62, 0.5);
      pushGroup('rifle', Math.round(baseCount * 0.3), baseInterval * 0.95, 0.8);
    } else if (wave === 8) {
      // Surto misto rápido e blindado
      pushGroup('coiteiro', Math.round(baseCount * 0.55), baseInterval * 0.58, 0);
      pushGroup('rifle', Math.round(baseCount * 0.48), baseInterval * 0.92, 0.6);
      if (L >= 25 && prng.chance(0.7)) {
        pushGroup('chefe_bando', 1, 1.0, 1.0, { bossTitle: 'Subchefe de Bando' });
      }
    } else if (wave === 9) {
      pushGroup('rifle', Math.round(baseCount * 0.52), baseInterval * 0.88, 0);
      pushGroup('cabra', Math.round(baseCount * 0.5), baseInterval * 0.72, 0.6);
      pushGroup('coiteiro', Math.round(baseCount * 0.38), baseInterval * 0.6, 0.5);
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
        if (L >= 50) {
          pushGroup('chefe_bando', 1, 1.5, 1.8, { bossTitle: 'Guarda-Costas do Bando' });
        }
      } else {
        const bossCount = L >= 60 ? 2 : 1;
        pushGroup('chefe_bando', bossCount, 2.2, 1.1, {
          bossTitle: `Grande Chefe do Nível ${L}`,
        });
      }
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.72, 1.0);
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
