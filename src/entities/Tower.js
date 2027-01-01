import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
  createTowerAura,
  getToonMaterial,
  trimSmallMeshShadows,
} from '../scene/ToonMaterials.js';
import { ARCHETYPE_COLORS, cssColor } from '../scene/Palette.js';
import { createDrawnCharacter } from '../scene/DrawnSprites.js';
import { popScale, prefersReducedMotion } from '../utils/Juice.js';
import {
  getCharacterUnlockCreditCost,
  getCharacterUnlockKillCost,
} from '../core/CharacterUnlocks.js';

let _nextTowerId = 1;
const _towerGeomCache = new Map();

function cachedTowerGeom(key, factory) {
  if (!_towerGeomCache.has(key)) _towerGeomCache.set(key, factory());
  return _towerGeomCache.get(key);
}

/**
 * Definição completa dos personagens do cangaço (protótipo estilo BTD6, issue #84), níveis 1–3, especializações (Nível 4) e sobrecarga.
 * Luneta e Cisterna são desbloqueadas por conquistas de campanha (issue #75).
 */
export const TOWER_DEFS = Object.freeze({
  volante: {
    id: 'volante',
    name: 'Soldado da Volante',
    shortName: 'Volante',
    shortcut: '1',
    icon: '🤠',
    description: 'Rifle rápido de longo alcance contra alvo único.',
    damageType: 'ballistic',
    auraColor: ARCHETYPE_COLORS.volante,
    cssColor: cssColor(ARCHETYPE_COLORS.volante),
    cost: 60,
    upgradeCosts: [75, 125],
    specCost: 220,
    overchargeBaseCost: 240,
    baseStats: {
      damage: 18,
      range: 4.5,
      fireRate: 1.6,
      armorPierce: 0.05,
      critChance: 0.08,
      critMult: 1.8,
      aoeRadius: 0,
      slowFactor: 0,
      slowDuration: 0,
    },
    specs: {
      eagle_eye: {
        id: 'eagle_eye',
        name: 'Olho de Gavião',
        desc: '+30% alcance, +55% dano e 30% de Crítico (2.4×).',
        damageMult: 1.55,
        rangeMult: 1.3,
        fireRateMult: 1.0,
        critChance: 0.3,
        critMult: 2.4,
        armorPierce: 0.25,
      },
      rapid_fire: {
        id: 'rapid_fire',
        name: 'Rajada de Repetição',
        desc: '+85% cadência de tiro e rajada contínua letal.',
        damageMult: 1.25,
        rangeMult: 1.08,
        fireRateMult: 1.85,
        critChance: 0.14,
        critMult: 1.8,
        armorPierce: 0.15,
      },
    },
  },
  bacamarte: {
    id: 'bacamarte',
    name: 'Bacamarteiro',
    shortName: 'Bacamarte',
    shortcut: '3',
    icon: '💥',
    description: 'Explosão em área com fumaça densa contra grupos.',
    damageType: 'explosive',
    auraColor: ARCHETYPE_COLORS.bacamarte,
    cssColor: cssColor(ARCHETYPE_COLORS.bacamarte),
    cost: 90,
    upgradeCosts: [105, 165],
    specCost: 270,
    overchargeBaseCost: 280,
    baseStats: {
      damage: 36,
      range: 4.15,
      fireRate: 0.64,
      armorPierce: 0.25,
      aoeRadius: 1.95,
      slowFactor: 0,
      slowDuration: 0,
      burnDps: 0,
      burnDuration: 0,
    },
    specs: {
      wild_powder: {
        id: 'wild_powder',
        name: 'Pólvora Brava',
        desc: '+60% dano explosivo e +35% raio de impacto.',
        damageMult: 1.6,
        rangeMult: 1.12,
        fireRateMult: 1.1,
        aoeMult: 1.35,
      },
      living_ember: {
        id: 'living_ember',
        name: 'Brasa Viva',
        desc: 'Incendeia o bando causando queimadura contínua em área.',
        damageMult: 1.3,
        rangeMult: 1.1,
        fireRateMult: 1.15,
        aoeMult: 1.15,
        burnFactor: 0.45,
        burnDuration: 3.6,
      },
    },
  },
  lacador: {
    id: 'lacador',
    name: 'Vaqueiro Laçador',
    shortName: 'Vaqueiro',
    shortcut: '2',
    icon: '🪢',
    description: 'Dano leve e reduz a velocidade dos invasores no trecho.',
    damageType: 'control',
    auraColor: ARCHETYPE_COLORS.lacador,
    cssColor: cssColor(ARCHETYPE_COLORS.lacador),
    cost: 70,
    upgradeCosts: [80, 130],
    specCost: 225,
    overchargeBaseCost: 230,
    baseStats: {
      damage: 12,
      range: 3.7,
      fireRate: 0.98,
      armorPierce: 0.2,
      aoeRadius: 1.55,
      slowFactor: 0.38,
      slowDuration: 2.5,
      stunDuration: 0,
      bleedDps: 0,
    },
    specs: {
      mandacaru_thorn: {
        id: 'mandacaru_thorn',
        name: 'Espinho de Mandacaru',
        desc: '55% de lentidão + sangramento perfurante contínuo.',
        damageMult: 1.5,
        rangeMult: 1.15,
        fireRateMult: 1.15,
        slowFactor: 0.56,
        slowDuration: 3.2,
        bleedFactor: 0.65,
      },
      lasso_net: {
        id: 'lasso_net',
        name: 'Rede de Laço',
        desc: 'Raio maior de controle e imobiliza brevemente os alvos.',
        damageMult: 1.25,
        rangeMult: 1.2,
        fireRateMult: 1.05,
        aoeMult: 1.35,
        slowFactor: 0.48,
        slowDuration: 3.0,
        stunDuration: 0.62,
      },
    },
  },
  canhao: {
    id: 'canhao',
    name: 'Artilheiro',
    shortName: 'Canhão',
    shortcut: '7',
    icon: '💣',
    description: 'Dano massivo e perfurante contra blindados e chefes.',
    damageType: 'pierce',
    auraColor: ARCHETYPE_COLORS.canhao,
    cssColor: cssColor(ARCHETYPE_COLORS.canhao),
    cost: 125,
    upgradeCosts: [145, 220],
    specCost: 340,
    overchargeBaseCost: 330,
    baseStats: {
      damage: 82,
      range: 5.05,
      fireRate: 0.54,
      armorPierce: 0.55,
      bossBonus: 1.2,
      aoeRadius: 0,
      pierceCount: 1,
    },
    specs: {
      armor_breaker: {
        id: 'armor_breaker',
        name: 'Tiro Quebra-Couro',
        desc: 'Ignora 100% da armadura e causa +40% de bônus em Chefes.',
        damageMult: 1.72,
        rangeMult: 1.15,
        fireRateMult: 1.12,
        armorPierce: 1.0,
        bossBonus: 1.45,
      },
      cordel_rocket: {
        id: 'cordel_rocket',
        name: 'Foguetão de Cordel',
        desc: 'Perfura até 4 inimigos em linha com explosão final.',
        damageMult: 1.42,
        rangeMult: 1.2,
        fireRateMult: 1.1,
        armorPierce: 0.85,
        pierceCount: 4,
        aoeRadius: 1.25,
      },
    },
  },
  luneta: {
    id: 'luneta',
    name: 'Atirador de Luneta',
    shortName: 'Luneta',
    shortcut: '9',
    icon: '🔭',
    description: 'Tiro lento de alcance enorme e crítico alto contra alvos valiosos.',
    damageType: 'ballistic',
    auraColor: ARCHETYPE_COLORS.luneta,
    cssColor: cssColor(ARCHETYPE_COLORS.luneta),
    unlockAchievementId: 'nivel-25',
    unlockLabel: 'Conclua o nível 25',
    unlockCreditCost: getCharacterUnlockCreditCost('luneta'),
    unlockKillCost: getCharacterUnlockKillCost('luneta'),
    cost: 150,
    upgradeCosts: [165, 245],
    specCost: 360,
    overchargeBaseCost: 350,
    baseStats: {
      damage: 95,
      range: 6.4,
      fireRate: 0.42,
      armorPierce: 0.35,
      critChance: 0.25,
      critMult: 2.2,
      aoeRadius: 0,
      slowFactor: 0,
      slowDuration: 0,
    },
    specs: {
      deadeye: {
        id: 'deadeye',
        name: 'Tiro Certeiro',
        desc: '+65% dano, 45% de Crítico (2.8×) e perfura quase toda a armadura.',
        damageMult: 1.65,
        rangeMult: 1.08,
        fireRateMult: 1.0,
        critChance: 0.45,
        critMult: 2.8,
        armorPierce: 0.85,
      },
      horizon_watch: {
        id: 'horizon_watch',
        name: 'Olho no Horizonte',
        desc: '+35% alcance e +45% cadência para cobrir a trilha inteira.',
        damageMult: 1.3,
        rangeMult: 1.35,
        fireRateMult: 1.45,
        critChance: 0.3,
        critMult: 2.2,
        armorPierce: 0.5,
      },
    },
  },
  cisterna: {
    id: 'cisterna',
    name: 'Beato da Cisterna',
    shortName: 'Beato',
    shortcut: '5',
    icon: '🙏',
    description: 'Jatos de água em área que encharcam e desaceleram o bando inteiro.',
    damageType: 'control',
    auraColor: ARCHETYPE_COLORS.cisterna,
    cssColor: cssColor(ARCHETYPE_COLORS.cisterna),
    unlockAchievementId: 'nivel-50',
    unlockLabel: 'Conclua o nível 50',
    unlockCreditCost: getCharacterUnlockCreditCost('cisterna'),
    unlockKillCost: getCharacterUnlockKillCost('cisterna'),
    cost: 110,
    upgradeCosts: [125, 190],
    specCost: 300,
    overchargeBaseCost: 300,
    baseStats: {
      damage: 16,
      range: 4.3,
      fireRate: 0.75,
      armorPierce: 0.15,
      aoeRadius: 2.3,
      slowFactor: 0.45,
      slowDuration: 3.0,
      stunDuration: 0,
      bleedDps: 0,
    },
    specs: {
      flood: {
        id: 'flood',
        name: 'Enxurrada',
        desc: 'Área maior, 58% de lentidão e dano contínuo de arrasto.',
        damageMult: 1.45,
        rangeMult: 1.12,
        fireRateMult: 1.1,
        aoeMult: 1.35,
        slowFactor: 0.58,
        slowDuration: 3.6,
        bleedFactor: 0.5,
      },
      deep_well: {
        id: 'deep_well',
        name: 'Poço Fundo',
        desc: 'Jato concentrado que imobiliza brevemente e castiga chefes.',
        damageMult: 1.7,
        rangeMult: 1.18,
        fireRateMult: 1.05,
        aoeMult: 1.1,
        slowFactor: 0.52,
        slowDuration: 3.4,
        stunDuration: 0.5,
        bossBonus: 1.3,
      },
    },
  },

  arrependido: {
    id: 'arrependido',
    name: 'Cangaceiro Arrependido',
    shortName: 'Rebelde',
    shortcut: '4',
    icon: '🔫',
    description: 'Dois revólveres e tiro rapidíssimo de perto. Mudou de lado, não de mira.',
    damageType: 'ballistic',
    auraColor: ARCHETYPE_COLORS.arrependido,
    cssColor: cssColor(ARCHETYPE_COLORS.arrependido),
    unlockAchievementId: 'nivel-10',
    unlockLabel: 'Conclua o nível 10',
    unlockCreditCost: getCharacterUnlockCreditCost('arrependido'),
    unlockKillCost: getCharacterUnlockKillCost('arrependido'),
    cost: 95,
    upgradeCosts: [110, 170],
    specCost: 280,
    overchargeBaseCost: 290,
    baseStats: {
      damage: 11,
      range: 3.4,
      fireRate: 3.2,
      armorPierce: 0.08,
      critChance: 0.12,
      critMult: 1.9,
      aoeRadius: 0,
      slowFactor: 0,
      slowDuration: 0,
    },
    specs: {
      gatilho_rapido: {
        id: 'gatilho_rapido',
        name: 'Gatilho Relâmpago',
        desc: '+70% cadência: os dois revólveres viram uma metralhadora de cordel.',
        damageMult: 1.3,
        rangeMult: 1.05,
        fireRateMult: 1.7,
        critChance: 0.18,
        critMult: 1.9,
        armorPierce: 0.15,
      },
      bala_de_prata: {
        id: 'bala_de_prata',
        name: 'Bala de Prata',
        desc: '+80% dano, 35% de Crítico (2.6×) e perfura armadura.',
        damageMult: 1.8,
        rangeMult: 1.12,
        fireRateMult: 1.05,
        critChance: 0.35,
        critMult: 2.6,
        armorPierce: 0.55,
      },
    },
  },
  sanfoneiro: {
    id: 'sanfoneiro',
    name: 'Sanfoneiro',
    shortName: 'Sanfona',
    shortcut: '6',
    icon: '🪗',
    description: 'O baião acelera o gatilho dos aliados no alcance. Tiro fraco, moral alta.',
    damageType: 'support',
    role: 'buff',
    auraColor: ARCHETYPE_COLORS.sanfoneiro,
    cssColor: '#c23a6b',
    unlockAchievementId: 'nivel-35',
    unlockLabel: 'Conclua o nível 35',
    unlockCreditCost: getCharacterUnlockCreditCost('sanfoneiro'),
    unlockKillCost: getCharacterUnlockKillCost('sanfoneiro'),
    cost: 120,
    upgradeCosts: [135, 200],
    specCost: 300,
    overchargeBaseCost: 300,
    baseStats: {
      damage: 6,
      range: 3.6,
      fireRate: 0.8,
      armorPierce: 0,
      aoeRadius: 0,
      slowFactor: 0,
      slowDuration: 0,
      buffFireRate: 0.2,
    },
    specs: {
      forro_pesado: {
        id: 'forro_pesado',
        name: 'Forró Pesado',
        desc: 'Aliados no alcance atiram 38% mais rápido e o alcance cresce.',
        damageMult: 1.4,
        rangeMult: 1.25,
        fireRateMult: 1.1,
        buffFireRate: 0.38,
      },
      xote_curandeiro: {
        id: 'xote_curandeiro',
        name: 'Xote da Coragem',
        desc: '+26% cadência aliada e o sanfoneiro passa a acertar de verdade.',
        damageMult: 2.6,
        rangeMult: 1.15,
        fireRateMult: 1.5,
        buffFireRate: 0.26,
        critChance: 0.15,
        critMult: 1.8,
      },
    },
  },
  curandeira: {
    id: 'curandeira',
    name: 'Curandeira',
    shortName: 'Curandeira',
    shortcut: '8',
    icon: '🌿',
    description: 'Chá de ervas e reza forte: recupera vidas da vila aos poucos.',
    damageType: 'support',
    role: 'heal',
    auraColor: ARCHETYPE_COLORS.curandeira,
    cssColor: '#3d7a1e',
    unlockAchievementId: 'nivel-65',
    unlockLabel: 'Conclua o nível 65',
    unlockCreditCost: getCharacterUnlockCreditCost('curandeira'),
    unlockKillCost: getCharacterUnlockKillCost('curandeira'),
    cost: 130,
    upgradeCosts: [145, 215],
    specCost: 320,
    overchargeBaseCost: 320,
    baseStats: {
      damage: 5,
      range: 3.8,
      fireRate: 0.7,
      armorPierce: 0.1,
      aoeRadius: 1.2,
      slowFactor: 0.15,
      slowDuration: 1.2,
      healPerSec: 0.08,
    },
    specs: {
      reza_forte: {
        id: 'reza_forte',
        name: 'Reza Forte',
        desc: 'Cura da vila muito mais rápida e chá que desacelera o bando.',
        damageMult: 1.5,
        rangeMult: 1.15,
        fireRateMult: 1.1,
        aoeMult: 1.3,
        slowFactor: 0.3,
        slowDuration: 2,
        healPerSec: 0.16,
      },
      parteira_do_sertao: {
        id: 'parteira_do_sertao',
        name: 'Parteira do Sertão',
        desc: 'Cura constante e garrafada que castiga quem chega perto.',
        damageMult: 3.2,
        rangeMult: 1.1,
        fireRateMult: 1.3,
        aoeMult: 1.15,
        healPerSec: 0.11,
      },
    },
  },
  lampiao: {
    id: 'lampiao',
    name: 'Lampião, Rei do Cangaço',
    shortName: 'Lampião',
    shortcut: '0',
    icon: '👑',
    description: 'Herói lendário, um por partida. Dano absurdo e presença que impõe respeito.',
    damageType: 'ballistic',
    role: 'hero',
    maxPerMatch: 1,
    auraColor: ARCHETYPE_COLORS.lampiao,
    cssColor: '#b8860b',
    unlockAchievementId: 'nivel-85',
    unlockLabel: 'Conclua o nível 85',
    unlockCreditCost: getCharacterUnlockCreditCost('lampiao'),
    unlockKillCost: getCharacterUnlockKillCost('lampiao'),
    cost: 450,
    upgradeCosts: [380, 560],
    specCost: 800,
    overchargeBaseCost: 700,
    baseStats: {
      damage: 112,
      range: 5.0,
      fireRate: 0.95,
      armorPierce: 0.5,
      critChance: 0.2,
      critMult: 2.4,
      aoeRadius: 0,
      slowFactor: 0,
      slowDuration: 0,
      bossBonus: 1.35,
    },
    specs: {
      rei_do_sertao: {
        id: 'rei_do_sertao',
        name: 'Rei do Sertão',
        desc: '+55% dano, 40% de Crítico (3×) e terror dos chefes.',
        damageMult: 1.55,
        rangeMult: 1.12,
        fireRateMult: 1.05,
        critChance: 0.4,
        critMult: 3.0,
        armorPierce: 0.8,
        bossBonus: 1.7,
      },
      bando_inteiro: {
        id: 'bando_inteiro',
        name: 'Bando Inteiro',
        desc: 'Tiro em área com cadência de guerra: o bando todo atira junto.',
        damageMult: 1.35,
        rangeMult: 1.1,
        fireRateMult: 1.45,
        aoeRadius: 1.8,
        critChance: 0.22,
        critMult: 2.2,
        armorPierce: 0.6,
      },
    },
  },
});

/**
 * Ordem única dos bonecos nas cartas da batalha, na grade do acampamento
 * e nas abas da Armaria: do menor para o maior custo em Réis para colocar
 * em campo; em empate, pelo nome. Bloqueados ocupam a posição do preço.
 * Os atalhos acompanham essa ordem visual (1–9 e 0), então mudar um custo
 * exige conferir o atalho correspondente — o teste de ordem cobra isso.
 */
export function compareTowerDefsByCost(a, b) {
  return a.cost - b.cost || a.name.localeCompare(b.name, 'pt-BR');
}

export const TOWER_LIST = Object.freeze(Object.values(TOWER_DEFS).sort(compareTowerDefsByCost));

export const MAX_STANDARD_LEVEL = 3;
export const MAX_OVERCHARGE_RANK = 5;

export function computeTowerStats(
  def,
  level = 1,
  specId = null,
  overchargeRank = 0,
  multipliers = null
) {
  const b = def.baseStats;
  // Escalonamento Nível 1 -> 2 -> 3
  const lvlDmg = level === 1 ? 1.0 : level === 2 ? 1.75 : 2.9;
  const lvlRange = level === 1 ? 1.0 : level === 2 ? 1.08 : 1.16;
  const lvlRate = level === 1 ? 1.0 : level === 2 ? 1.12 : 1.25;

  let damage = b.damage * lvlDmg;
  let range = b.range * lvlRange;
  let fireRate = b.fireRate * lvlRate;
  let armorPierce = b.armorPierce || 0;
  let critChance = b.critChance || 0;
  let critMult = b.critMult || 1.5;
  let aoeRadius = b.aoeRadius || 0;
  let slowFactor = b.slowFactor ? Math.min(0.52, b.slowFactor + (level - 1) * 0.05) : 0;
  let slowDuration = b.slowDuration ? b.slowDuration + (level - 1) * 0.3 : 0;
  let stunDuration = b.stunDuration || 0;
  let burnDps = 0;
  let burnDuration = 0;
  let bleedDps = 0;
  let bossBonus = b.bossBonus || 1.0;
  let pierceCount = b.pierceCount || 1;
  let buffFireRate = b.buffFireRate ? b.buffFireRate + (level - 1) * 0.04 : 0;
  let healPerSec = b.healPerSec ? b.healPerSec * (1 + (level - 1) * 0.55) : 0;

  // Aplica Especialização (Nível 4)
  if (specId && def.specs[specId]) {
    const sp = def.specs[specId];
    damage *= sp.damageMult ?? 1.45;
    range *= sp.rangeMult ?? 1.12;
    fireRate *= sp.fireRateMult ?? 1.1;
    if (sp.aoeMult) aoeRadius *= sp.aoeMult;
    if (sp.aoeRadius !== undefined) aoeRadius = sp.aoeRadius;
    if (sp.armorPierce !== undefined) armorPierce = sp.armorPierce;
    if (sp.critChance !== undefined) critChance = sp.critChance;
    if (sp.critMult !== undefined) critMult = sp.critMult;
    if (sp.slowFactor !== undefined) slowFactor = sp.slowFactor;
    if (sp.slowDuration !== undefined) slowDuration = sp.slowDuration;
    if (sp.stunDuration !== undefined) stunDuration = sp.stunDuration;
    if (sp.burnFactor) {
      burnDps = damage * sp.burnFactor;
      burnDuration = sp.burnDuration || 3.5;
    }
    if (sp.bleedFactor) {
      bleedDps = damage * sp.bleedFactor;
    }
    if (sp.bossBonus !== undefined) bossBonus = sp.bossBonus;
    if (sp.pierceCount !== undefined) pierceCount = sp.pierceCount;
    if (sp.buffFireRate !== undefined) buffFireRate = sp.buffFireRate;
    if (sp.healPerSec !== undefined) healPerSec = sp.healPerSec;
  }

  // Aplica Patentes de Sobrecarga (★1..★5) para acompanhar níveis 30–100
  if (overchargeRank > 0) {
    const ocDmg = Math.pow(1.24, overchargeRank);
    damage *= ocDmg;
    range *= 1 + overchargeRank * 0.025;
    fireRate *= 1 + overchargeRank * 0.04;
    if (burnDps > 0) burnDps *= ocDmg;
    if (bleedDps > 0) bleedDps *= ocDmg;
    if (buffFireRate > 0) buffFireRate += overchargeRank * 0.02;
    if (healPerSec > 0) healPerSec *= 1 + overchargeRank * 0.18;
  }

  if (multipliers) {
    damage *= multipliers.damage || 1;
    range *= multipliers.range || 1;
    fireRate *= multipliers.fireRate || 1;
    aoeRadius *= multipliers.aoeRadius || 1;
    healPerSec *= multipliers.healPerSec || 1;
  }

  return {
    damage: Math.round(damage),
    range: Number(range.toFixed(2)),
    fireRate: Number(fireRate.toFixed(2)),
    armorPierce,
    critChance,
    critMult,
    aoeRadius: Number(aoeRadius.toFixed(2)),
    slowFactor,
    slowDuration,
    stunDuration,
    burnDps: Math.round(burnDps),
    burnDuration,
    bleedDps: Math.round(bleedDps),
    bossBonus,
    pierceCount,
    buffFireRate: Number(buffFireRate.toFixed(3)),
    healPerSec: Number(healPerSec.toFixed(3)),
  };
}

/**
 * Rig visual dos 10 personagens (feedback do Ramon): a arma/acessório fica
 * sempre à frente do corpo (+z), empunhada nos pontos de pegada abaixo.
 * `weaponRearZ` é o ponto mais recuado permitido da arma; ele fica à frente
 * de `bodyFrontZ` em repouso, mira, recoil e evolução. O canhão é o caso
 * extremo: corpo recuado, peça inteira à frente e mãos nas alavancas.
 */
export const CHARACTER_RIG_SPECS = Object.freeze({
  volante: {
    bodyZ: -0.04,
    bodyFrontZ: 0.32,
    weaponOrigin: [0.16, 0.96, 0.58],
    grips: [
      [0.16, 0.9, 0.64],
      [0.06, 0.98, 0.94],
    ],
    weaponRearZ: 0.45,
  },
  bacamarte: {
    bodyZ: -0.04,
    bodyFrontZ: 0.32,
    weaponOrigin: [0.14, 0.94, 0.6],
    grips: [
      [0.14, 0.88, 0.66],
      [0.04, 0.96, 0.94],
    ],
    weaponRearZ: 0.47,
  },
  lacador: {
    bodyZ: -0.04,
    bodyFrontZ: 0.32,
    weaponOrigin: [0, 1.02, 0.58],
    grips: [
      [-0.42, 0.82, 0.54],
      [0.46, 1.12, 0.62],
    ],
    weaponRearZ: 0.42,
  },
  canhao: {
    bodyZ: -0.18,
    bodyFrontZ: 0.18,
    weaponOrigin: [0, 0.58, 0.82],
    grips: [
      [-0.3, 0.74, 0.68],
      [0.3, 0.74, 0.68],
    ],
    weaponRearZ: 0.62,
  },
  luneta: {
    bodyZ: -0.06,
    bodyFrontZ: 0.3,
    weaponOrigin: [0.16, 0.8, 0.58],
    grips: [
      [0.16, 0.74, 0.64],
      [0.06, 0.82, 0.98],
    ],
    weaponRearZ: 0.46,
  },
  cisterna: {
    bodyZ: -0.04,
    bodyFrontZ: 0.4,
    weaponOrigin: [0, 1.02, 0.58],
    grips: [
      [0.5, 0.92, 0.58],
      [0.52, 1.24, 0.58],
    ],
    weaponRearZ: 0.5,
  },
  arrependido: {
    bodyZ: -0.04,
    bodyFrontZ: 0.32,
    weaponOrigin: [0, 0.92, 0.58],
    grips: [
      [-0.4, 0.88, 0.6],
      [0.4, 0.88, 0.6],
    ],
    weaponRearZ: 0.52,
  },
  sanfoneiro: {
    bodyZ: -0.04,
    bodyFrontZ: 0.32,
    weaponOrigin: [0, 0.92, 0.64],
    grips: [
      [-0.5, 0.92, 0.64],
      [0.5, 0.92, 0.64],
    ],
    weaponRearZ: 0.45,
  },
  curandeira: {
    bodyZ: -0.04,
    bodyFrontZ: 0.4,
    weaponOrigin: [0, 0.9, 0.66],
    grips: [
      [-0.46, 0.84, 0.62],
      [0.46, 0.9, 0.68],
    ],
    weaponRearZ: 0.52,
  },
  lampiao: {
    bodyZ: -0.04,
    bodyFrontZ: 0.32,
    weaponOrigin: [0.16, 0.98, 0.6],
    grips: [
      [0.16, 0.92, 0.66],
      [0.06, 1.0, 0.98],
    ],
    weaponRearZ: 0.47,
  },
});

export function getCharacterRigSpec(typeId) {
  return CHARACTER_RIG_SPECS[typeId] || CHARACTER_RIG_SPECS.volante;
}

export class Tower {
  constructor({ typeId, cell, ownerId = null, coopKey = null, cosmetic = null, heroDef = null }) {
    const def = TOWER_DEFS[typeId];
    if (!def) throw new Error(`Tipo de torre inválido: ${typeId}`);

    this.id = _nextTowerId++;
    this.ownerId = ownerId; // coop: dono do personagem
    this.coopKey = coopKey;
    this.typeId = typeId;
    this.def = def;
    this.cell = cell;
    this.x = cell.x;
    this.z = cell.z;

    this.heroDef = heroDef;
    this.heroId = heroDef?.id || null;
    this.isHero = Boolean(heroDef);
    this.displayName = heroDef?.name || def.name;
    this.level = this.isHero ? 3 : 1; // herói já entra em patamar forte
    this.specId = null;
    this.overchargeRank = 0; // 0..5 patentes extras após especialização
    this.totalInvested = heroDef?.deployCost ?? def.cost;
    this.targetMode = 'first'; // 'first' | 'strong' | 'close'
    this.manualTarget = null;
    this.manualTargetUid = null;
    this.cosmetic = cosmetic;

    this.cooldown = 0;
    this.kills = 0;
    this.totalDamageDealt = 0;
    this._recoil = 0;
    this._recoilVelocity = 0;
    this._animTime = Math.random() * 6;

    this.mesh = new THREE.Group();
    if (this.isHero) this.mesh.scale.setScalar(1.14);
    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.userData.tower = this;

    this.stats = this._computeStats();
    this._rebuildVisual();
  }

  _computeStats() {
    return computeTowerStats(
      this.def,
      this.level,
      this.specId,
      this.overchargeRank,
      this.heroDef?.statMultipliers || null
    );
  }

  setManualTarget(enemy) {
    this.manualTarget = enemy?.alive ? enemy : null;
    this.manualTargetUid = this.manualTarget?.coopUid || null;
    return this.manualTarget;
  }

  getNextUpgradeCost() {
    if (this.isHero) return null;
    if (this.level < MAX_STANDARD_LEVEL) {
      return this.def.upgradeCosts[this.level - 1];
    }
    return null;
  }

  canSpecialize() {
    return !this.isHero && this.level === MAX_STANDARD_LEVEL && !this.specId;
  }

  getSpecializationCost() {
    return this.def.specCost;
  }

  canOvercharge() {
    return !this.isHero && Boolean(this.specId) && this.overchargeRank < MAX_OVERCHARGE_RANK;
  }

  getOverchargeCost() {
    if (!this.canOvercharge()) return null;
    return Math.round(this.def.overchargeBaseCost * Math.pow(1.55, this.overchargeRank));
  }

  getSellValue() {
    return this.isHero ? 0 : Math.round(this.totalInvested * 0.7);
  }

  getRankLabel() {
    if (this.isHero) return 'Herói';
    if (this.specId) {
      const sp = this.def.specs[this.specId];
      const stars = this.overchargeRank > 0 ? ` ${'★'.repeat(this.overchargeRank)}` : '';
      return `${sp.name}${stars}`;
    }
    return `Nível ${this.level}`;
  }

  upgrade() {
    const cost = this.getNextUpgradeCost();
    if (cost === null) return false;
    this.level += 1;
    this.totalInvested += cost;
    this.stats = this._computeStats();
    this._rebuildVisual();
    return true;
  }

  specialize(specId) {
    if (!this.canSpecialize() || !this.def.specs[specId]) return false;
    this.specId = specId;
    this.level = 4;
    this.totalInvested += this.def.specCost;
    this.stats = this._computeStats();
    this._rebuildVisual();
    return true;
  }

  overcharge() {
    const cost = this.getOverchargeCost();
    if (cost === null) return false;
    this.overchargeRank += 1;
    this.totalInvested += cost;
    this.stats = this._computeStats();
    this._rebuildVisual();
    return true;
  }

  /**
   * Protótipo issue #84: personagem do cangaço no lugar da torre.
   * Mesma pegada (célula), mesmo alcance e mesmas mecânicas — só a pele
   * muda. O grupo `_turret` é o boneco inteiro e gira para mirar (o
   * CombatSystem já faz lerp do yaw dele), com braços/arma animados.
   */
  _rebuildVisual() {
    while (this.mesh.children.length > 0) {
      this.mesh.remove(this.mesh.children[0]);
    }
    const tier = this.level;
    const M = (key, geom, color, opts = {}) =>
      createCartoonMesh(cachedTowerGeom(key, () => geom), color, {
        thickness: 0.026,
        ...opts,
      });

    // Sombra, aura colorida e esteira onde o boneco desenhado pisa.
    // Bonecos de desenho detalhado usam base menor
    // que a célula (1,36) para não invadir a pedra/estrada quando estão
    // na célula construível mais próxima dela.
    const detailed = this.typeId === 'volante' || this.typeId === 'lacador' || this.typeId === 'bacamarte' || this.typeId === 'arrependido' || this.typeId === 'cisterna' || this.typeId === 'sanfoneiro' || this.typeId === 'canhao' || this.typeId === 'curandeira' || this.typeId === 'luneta' || this.typeId === 'lampiao';
    // Herói tem mesh 1,14×: base/sombra/aura são compensadas para o
    // tamanho final continuar fora da pedra, igual aos aprovados.
    const heroMeshScale = this.isHero ? 1.14 : 1;
    const baseRadius = detailed ? 0.6 / heroMeshScale : 0.8;
    this.mesh.add(createContactShadow((detailed ? 0.56 : 0.68) / heroMeshScale, (detailed ? 0.46 : 0.56) / heroMeshScale, 0.3));
    const auraColor = this.heroDef
      ? Number.parseInt(this.heroDef.cssColor.replace('#', ''), 16)
      : this.def.auraColor;
    const lampiaoKing = this.typeId === 'lampiao' && !this.isHero;
    const lampiaoLegendary = this.heroId === 'lampiao_lendario';
    // Aura dourada única do Rei: maior que a dos demais, mas o raio
    // pulsando (0,80 × 1,04) continua aquém da folga até o nanquim da
    // estrada na célula construível mais próxima — sem entrar na pedra.
    const auraRadius = detailed
      ? (lampiaoKing || lampiaoLegendary ? 0.8 : this.isHero ? 0.72 : 0.66) / heroMeshScale
      : 1.12 + tier * 0.06;
    const aura = createTowerAura(auraColor, auraRadius);
    aura.name = lampiaoKing || lampiaoLegendary ? 'lampiao_golden_aura' : this.isHero ? 'hero_aura' : 'tower_aura';
    this.mesh.add(aura);
    this._aura = aura;
    this._auraRadius = auraRadius * heroMeshScale;
    const mat = M(
      detailed ? (this.isHero ? 'detailed_hero_mat_v1' : 'detailed_mat_v1') : 'char_mat_v3',
      new THREE.CylinderGeometry(baseRadius, baseRadius + 0.04, 0.09, 10),
      0xe0aa3e,
      {
        thickness: 0.03,
      }
    );
    mat.position.y = 0.045;
    this.mesh.add(mat);
    const matRing = M(
      detailed ? (this.isHero ? 'detailed_hero_mat_ring_v1' : 'detailed_mat_ring_v1') : 'char_mat_ring_v3',
      new THREE.TorusGeometry(baseRadius, 0.045, 6, 20),
      auraColor,
      { thickness: 0.016, emissive: auraColor, emissiveIntensity: 0.35 }
    );
    matRing.rotation.x = Math.PI / 2;
    matRing.position.y = 0.09;
    this.mesh.add(matRing);

    // Boneco desenhado 2D do visual aprovado: mesmo sprite na prévia e
    // em campo, grande, com chapéu azul-marinho, rosto e arma legíveis.
    const hero = new THREE.Group();
    const scaleBoost = 1 + (tier - 1) * 0.05 + this.overchargeRank * 0.016;
    this._heroBaseScale = { x: scaleBoost, y: scaleBoost, z: scaleBoost };
    hero.scale.setScalar(scaleBoost);
    this._popAge = 0;
    this.mesh.add(hero);
    this._turret = hero;
    this._turretBaseY = 0;
    this._body = hero;
    this._bodyBaseY = 0;
    this._drawnSprite = createDrawnCharacter({
      kind: 'tower',
      typeId: this.typeId,
      cosmetic: this.cosmetic,
      hero: this.isHero,
      heroId: this.heroId,
      // Compensa mesh 1,14× e patamar 1,10×: herói final ~12% maior
      // que o personagem aprovado; Lendário maior que o Lampião comum,
      // sem base/pés/aura entrarem na pedra.
      scale: lampiaoLegendary ? 0.873 : this.isHero ? 0.892 : 1,
    });
    hero.add(this._drawnSprite.group);
    this._shootTimer = 0;
    // Compatibilidade com animações/testes antigos.
    this._hatGroup = this._drawnSprite.group;
    this._headGroup = this._drawnSprite.group;
    this._scarfTail = null;
    this._floatingCrystal = null;
    this._lassoRing = null;
    this._bannerFlag = null;
    this._weapon = null;
    this._armSegments = null;

    // Pips de nível na base.
    for (let i = 0; i < tier; i++) {
      const pip = new THREE.Mesh(
        cachedTowerGeom('level_pip', () => new THREE.OctahedronGeometry(0.09, 0)),
        getToonMaterial(0xffd54f, { emissive: 0xffb300, emissiveIntensity: 0.45 })
      );
      pip.position.set((i - (tier - 1) / 2) * 0.2, 0.16, detailed ? (this.isHero ? 0.44 : 0.56) : 0.78);
      hero.add(pip);
    }
    if (this.overchargeRank > 0) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.05, 6, 18),
        getToonMaterial(0xffd54f, { emissive: 0xffb300, emissiveIntensity: 0.7 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.25;
      hero.add(halo);
      this._overchargeHalo = halo;
    } else {
      this._overchargeHalo = null;
    }

    const selRing = new THREE.Mesh(
      new THREE.RingGeometry((detailed ? 0.68 : 0.95) / heroMeshScale, (detailed ? 0.8 : 1.12) / heroMeshScale, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfff3b0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.06;
    selRing.visible = false;
    this.mesh.add(selRing);
    this._selRing = selRing;

    const rangeRing = new THREE.Mesh(
      new THREE.RingGeometry((this.stats.range - 0.08) / heroMeshScale, this.stats.range / heroMeshScale, 48),
      new THREE.MeshBasicMaterial({
        color: this.def.auraColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.05;
    rangeRing.visible = false;
    this.mesh.add(rangeRing);
    this._rangeRing = rangeRing;
    trimSmallMeshShadows(this.mesh);
    this.mesh.traverse((child) => {
      child.userData.tower = this;
    });
  }

  setSelected(selected, rangeMultiplier = 1.0) {
    if (this._selRing) this._selRing.visible = selected;
    if (this._rangeRing) {
      this._rangeRing.visible = selected;
      this._rangeRing.scale.setScalar(rangeMultiplier);
    }
  }

  _setArmSegment(segment, from, to) {
    const direction = new THREE.Vector3().subVectors(to, from);
    const length = Math.max(0.001, direction.length());
    segment.position.copy(from).addScaledVector(direction, 0.5);
    segment.scale.set(1, length, 1);
    segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  }

  /**
   * Ombro -> cotovelo -> mão exatamente na pegada animada da arma.
   * Cotovelos sempre para fora/baixo, então os braços contornam o torso
   * em vez de atravessá-lo, inclusive no cajado e nas alavancas do canhão.
   */
  _updateArmRig(weaponOffset = new THREE.Vector3(), gripSpread = 0) {
    if (!this._armSegments || !this._rig) return;
    const bodyBob = this._body?.position.y || 0;
    this._currentGrips = this._rig.grips.map((grip, index) => {
      const side = index === 0 ? -1 : 1;
      return new THREE.Vector3(
        grip[0] + weaponOffset.x + side * gripSpread,
        grip[1] + weaponOffset.y,
        grip[2] + weaponOffset.z
      );
    });
    this._armSegments.forEach((segments, index) => {
      const side = index === 0 ? -1 : 1;
      const shoulder = new THREE.Vector3(
        side * 0.34,
        (this._shoulderY || 1.04) + bodyBob,
        this._rig.bodyZ + 0.02
      );
      const grip = this._currentGrips[index];
      const elbow = shoulder
        .clone()
        .add(grip)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(side * 0.2, -0.18, -0.08));
      this._setArmSegment(segments[0], shoulder, elbow);
      this._setArmSegment(segments[1], elbow, grip);
      this._hands[index].position.copy(grip);
    });
  }

  triggerRecoil() {
    this._shootTimer = 0.22;
    // Mola elástica: impulso rápido, retorno com leve overshoot.
    this._recoilVelocity = Math.min(9, (this._recoilVelocity || 0) + 6.8);
    this._hatSpringVelocity = (this._hatSpringVelocity || 0) + 2.4;
    if (this.typeId === 'arrependido') {
      this._revolverSide = this._revolverSide === 0 ? 1 : 0;
      this._revolverKickVelocity ||= [0, 0];
      this._revolverKickVelocity[this._revolverSide] += 7.5;
    }
  }

  updateVisual(dt) {
    const step = Math.max(0, Math.min(0.05, dt || 0));
    this._animTime += step;
    const reduced = prefersReducedMotion();
    const idle = reduced ? 0 : 1;
    if (this._aura) {
      const pulse = 1 + Math.sin(this._animTime * 3.2) * 0.04 * idle;
      this._aura.scale.set(pulse, 1, pulse);
    }
    if (this._overchargeHalo) this._overchargeHalo.rotation.z += step * 1.5 * idle;
    this._recoilVelocity ||= 0;
    const recoilAccel = -118 * this._recoil - 13.5 * this._recoilVelocity;
    this._recoilVelocity += recoilAccel * step;
    this._recoil = Math.max(-0.18, Math.min(0.72, this._recoil + this._recoilVelocity * step));
    this._shootTimer = Math.max(0, (this._shootTimer || 0) - step);
    if (this._drawnSprite) {
      // Mira: flip/lean pelo yaw que o CombatSystem gira no _turret.
      this._drawnSprite.setFacingYaw(this._turret?.rotation.y || 0);
      if (this._shootTimer > 0) this._drawnSprite.setFrame('shoot');
      else if (reduced) this._drawnSprite.setFrame('idle0');
      else if (this.typeId === 'sanfoneiro' && !this.isHero) {
        // Fole respirando: fecha, meio-abre, abre e volta, no ritmo do baião.
        const phase = (this._animTime + this.x * 0.37 + this.z * 0.19) % 0.96;
        this._drawnSprite.setFrame(phase < 0.3 ? 'idle0' : phase < 0.46 ? 'idle1' : phase < 0.78 ? 'idle2' : 'idle1');
      } else if (this.typeId === 'lampiao') {
        // Chama do lampião tremulando: balança entre os frames idle e
        // pisca rapidinho, sem virar papel parado.
        const phase = (this._animTime + this.x * 0.37 + this.z * 0.19) % 0.92;
        this._drawnSprite.setFrame(phase < 0.28 ? 'idle0' : phase < 0.56 ? 'idle2' : phase < 0.84 ? 'idle0' : 'idle1');
      } else if (this.isHero) {
        // Aura/assinatura do herói respirando: idle2 acende o efeito,
        // idle1 pisca, sem ficar papel parado.
        const phase = (this._animTime + this.x * 0.37 + this.z * 0.19) % 1.5;
        this._drawnSprite.setFrame(phase < 0.12 ? 'idle1' : phase < 0.72 ? 'idle2' : 'idle0');
      } else {
        const phase = (this._animTime + this.x * 0.37 + this.z * 0.19) % 2.6;
        this._drawnSprite.setFrame(phase < 0.14 ? 'idle1' : phase < 1.3 ? 'idle0' : 'idle2');
      }
      const bob = reduced ? 0 : Math.sin(this._animTime * 2.4 + this.x) * 0.025;
      this._drawnSprite.group.position.y = bob - Math.max(0, this._recoil) * 0.03;
    }
    if (this._turret) {
      this._popAge = (this._popAge ?? 1) + Math.max(0, dt || 0);
      const pop = reduced ? 1 : popScale(this._popAge, 0.34, 0.16);
      const kick = 1 + Math.max(0, this._recoil) * 0.05;
      const base = this._heroBaseScale || { x: 1, y: 1, z: 1 };
      this._turret.scale.set((base.x * pop) / Math.sqrt(kick), base.y * pop * kick, base.z * pop);
    }
  }
}
