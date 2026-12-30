import { PRNG, levelSeed } from '../utils/PRNG.js';
import { computeEnemyStats, getWaveCompletionBonus } from './BalanceCurves.js';
import { getModifierForLevel, getRegionalBossConfig } from './Modifiers.js';
import { getBiomeForLevel } from '../scene/BiomeConfig.js';
import { getBiomeGameplay } from '../core/Depth.js';
import { bossProfile } from '../core/Expansion.js';

/**
 * Gera deterministicamente todas as 10 ondas de um nível (1..100),
 * totalizando 1.000 ondas sem arrays manuais fixos.
 *
 * Regras:
 * - Ondas 1–4: pressão crescente desde o início, com blindados já na onda 3
 *   e Carro de Boi nas ondas intermediárias do meio da campanha em diante.
 * - Onda 5: Chefe de Bando + escolta + Carro de Boi.
 * - Ondas 6–9: combinações táticas densas, subchefes e comboios de Carros de Boi.
 * - Onda 10: clímax com chefes, escolta pesada e o maior comboio de bois.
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
  const L = Math.max(1, Math.min(120, Math.round(level)));
  const modifier = getModifierForLevel(L);
  const regionalBoss = getRegionalBossConfig(L);
  const biomeGameplay = getBiomeGameplay(getBiomeForLevel(L).id);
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
    // Carros de Boi (issue #80): estreia no nível 5 e viram presença constante
    // das hordas — ondas intermediárias, comboios de 2+ no meio/fim da
    // campanha e o maior comboio no clímax. Transporte lento e muito
    // resistente; ao cair, 4 cangaceiros descem e seguem a pé.
    const cartCount = (() => {
      if (L < 5) return 0;
      switch (wave) {
        case 3:
          return L >= 40 ? 1 : 0;
        case 4:
          return L >= 25 ? 1 : 0;
        case 5:
          return L >= 70 ? 2 : L >= 8 ? 1 : 0;
        case 6:
          return L >= 55 ? 2 : L >= 8 ? 1 : 0;
        case 7:
          return L >= 45 ? 2 : L >= 6 ? 1 : 0;
        case 8:
          return L >= 75 ? 2 : L >= 20 ? 1 : 0;
        case 9:
          return L >= 90 ? 4 : L >= 80 ? 3 : L >= 35 ? 2 : 1;
        case 10:
          return L >= 65 ? 3 : L >= 30 ? 2 : 1;
        default:
          return 0;
      }
    })();
    const pushCarts = (delay = 1.2) => {
      if (cartCount <= 0) return;
      // Comboio espaçado: os bois vêm em fila, sem empilhar num alvo só.
      pushGroup('carro_boi', cartCount, 2.8, delay, {
        riderStats: computeEnemyStats('cabra', L, wave, modifier),
      });
    };

    const pushGroup = (typeId, count, interval, delayBefore = 0, extra = {}) => {
      if (count <= 0) return;
      const stats = computeEnemyStats(typeId, L, wave, modifier);
      stats.speed = Math.min(
        5.95,
        Number((stats.speed * biomeGameplay.enemySpeedMultiplier).toFixed(2))
      );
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
      pushCarts(1.2);
    } else if (wave === 4) {
      // Onda de velocidade (Coiteiros + Corredores de Pólvora do nível 12+)
      pushGroup('coiteiro', Math.round(baseCount * 0.62), baseInterval * 0.68, 0);
      if (L >= 12)
        pushGroup(
          'corredor_polvora',
          Math.max(2, Math.round(baseCount * 0.18)),
          baseInterval * 0.55,
          0.7
        );
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.85, 0.9);
      pushCarts(1.2);
    } else if (wave === 5) {
      // Mini-chefe: Chefe de Bando + escolta
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.85, 0);
      pushGroup('chefe_bando', 1, 1.0, 1.0, {
        bossTitle: bossProfile({ level: L, wave: 5 }).name,
      });
      pushGroup('rifle', Math.max(4, Math.round(baseCount * 0.38)), baseInterval * 1.05, 0.8);
      pushCarts(1.4);
    } else if (wave === 6) {
      pushGroup('rifle', Math.round(baseCount * 0.58), baseInterval * 1.0, 0);
      if (L >= 18)
        pushGroup('couraceiro', Math.max(1, Math.round(baseCount * 0.14)), baseInterval * 1.3, 0.9);
      pushGroup('cabra', Math.round(baseCount * 0.6), baseInterval * 0.82, 0.7);
      pushCarts(1.0);
    } else if (wave === 7) {
      pushGroup('cabra', Math.round(baseCount * 0.45), baseInterval * 0.78, 0);
      if (L >= 28) pushGroup('meizinheiro', 1, 1.0, 1.1);
      pushGroup('coiteiro', Math.round(baseCount * 0.45), baseInterval * 0.62, 0.5);
      pushGroup('rifle', Math.round(baseCount * 0.38), baseInterval * 0.95, 0.8);
      pushCarts(1.1);
    } else if (wave === 8) {
      // Surto misto rápido e blindado
      pushGroup('coiteiro', Math.round(baseCount * 0.55), baseInterval * 0.58, 0);
      pushGroup('rifle', Math.round(baseCount * 0.48), baseInterval * 0.92, 0.6);
      if (L >= 15 && prng.chance(0.85)) {
        pushGroup('chefe_bando', 1, 1.0, 1.0, {
          bossTitle: bossProfile({ level: L, wave: 8 }).name,
        });
      }
      pushCarts(1.0);
    } else if (wave === 9) {
      pushGroup('rifle', Math.round(baseCount * 0.52), baseInterval * 0.88, 0);
      if (L >= 18)
        pushGroup(
          'couraceiro',
          Math.max(2, Math.round(baseCount * 0.18)),
          baseInterval * 1.25,
          0.8
        );
      if (L >= 28) pushGroup('meizinheiro', L >= 60 ? 2 : 1, 2.4, 1.0);
      if (L >= 12)
        pushGroup(
          'corredor_polvora',
          Math.max(2, Math.round(baseCount * 0.16)),
          baseInterval * 0.55,
          0.5
        );
      pushGroup('cabra', Math.round(baseCount * 0.5), baseInterval * 0.72, 0.6);
      pushGroup('coiteiro', Math.round(baseCount * 0.42), baseInterval * 0.6, 0.5);
      pushCarts(0.9);
    } else {
      // Onda 10: Clímax com Chefe de Bando ou Chefe de Região (níveis múltiplos de 10)
      pushGroup('rifle', Math.max(4, Math.round(baseCount * 0.38)), baseInterval * 0.9, 0);
      pushGroup('coiteiro', Math.max(4, Math.round(baseCount * 0.34)), baseInterval * 0.65, 0.5);
      if (regionalBoss) {
        pushGroup('chefe_regiao', 1, 1.2, 1.2, {
          bossTitle: `${bossProfile({ level: L, wave: 10, typeId: 'chefe_regiao' }).name}, ${regionalBoss.title}`,
          ability: regionalBoss.ability,
        });
        // A partir do nível 50, Chefe de Região vem com 1 Chefe de Bando de guarda-costas
        if (L >= 40) {
          pushGroup('chefe_bando', 1, 1.5, 1.8, {
            bossTitle: bossProfile({ level: L, wave: 9 }).name,
          });
        }
      } else {
        const bossCount = L >= 45 ? 2 : 1;
        pushGroup('chefe_bando', bossCount, 2.2, 1.1, {
          bossTitle: bossProfile({ level: L, wave: 10 }).name,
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
