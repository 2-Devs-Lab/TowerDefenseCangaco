import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
  createTowerAura,
  getToonMaterial,
  trimSmallMeshShadows,
  mergeStaticChildren,
} from '../scene/ToonMaterials.js';
import { ARCHETYPE_COLORS, cssColor } from '../scene/Palette.js';
import { popScale, prefersReducedMotion } from '../utils/Juice.js';
import {
  getCharacterUnlockCreditCost,
  getCharacterUnlockKillCost,
} from '../core/CharacterUnlocks.js';
import {
  getWoodPlanksTexture,
  getFaceTexture,
  getCharacterAtlasTexture,
} from '../scene/ProceduralTextures.js';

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
    const woodTex = getWoodPlanksTexture('#8f5732');
    const M = (key, geom, color, opts = {}) =>
      createCartoonMesh(
        cachedTowerGeom(key, () => geom),
        color,
        { thickness: 0.026, ...opts }
      );

    // Sombra redonda suave + aura + esteira onde o personagem pisa.
    this.mesh.add(createContactShadow(0.68, 0.56, 0.3));
    const auraColor = this.heroDef
      ? Number.parseInt(this.heroDef.cssColor.replace('#', ''), 16)
      : this.def.auraColor;
    const aura = createTowerAura(auraColor, this.isHero ? 1.45 : 1.12 + tier * 0.06);
    this.mesh.add(aura);
    this._aura = aura;
    const mat = M('char_mat_v3', new THREE.CylinderGeometry(0.8, 0.87, 0.09, 10), 0xe0aa3e, {
      thickness: 0.03,
    });
    mat.position.y = 0.045;
    this.mesh.add(mat);
    const matRing = M(
      'char_mat_ring_v3',
      new THREE.TorusGeometry(0.8, 0.055, 6, 20),
      this.def.auraColor,
      {
        thickness: 0.016,
        emissive: this.def.auraColor,
        emissiveIntensity: 0.35,
      }
    );
    matRing.rotation.x = Math.PI / 2;
    matRing.position.y = 0.09;
    this.mesh.add(matRing);

    // Paleta por arquétipo: gibão, chapéu e lenço bem distintos no mapa.
    const look = {
      volante: { coat: 0x7a7a3a, hat: 0x1d2f5e, scarf: ARCHETYPE_COLORS.volante, pants: 0x6e4a26 },
      bacamarte: {
        coat: 0xa83c1e,
        hat: 0x2a1c4e,
        scarf: ARCHETYPE_COLORS.bacamarte,
        pants: 0x4a3826,
      },
      lacador: { coat: 0x8a8a3a, hat: 0x24365e, scarf: ARCHETYPE_COLORS.lacador, pants: 0x7d5c2e },
      canhao: { coat: 0x6a4a9e, hat: 0x4a3270, scarf: ARCHETYPE_COLORS.canhao, pants: 0x4e3870 },
      luneta: { coat: 0x2e6ea8, hat: 0x1d2f5e, scarf: ARCHETYPE_COLORS.luneta, pants: 0x2e4e6e },
      cisterna: {
        coat: 0xfff2d8,
        hat: 0x5e3a1d,
        scarf: ARCHETYPE_COLORS.cisterna,
        pants: 0x8a7a5c,
      },
      arrependido: {
        coat: 0x8a4a20,
        hat: 0x54300f,
        scarf: ARCHETYPE_COLORS.arrependido,
        pants: 0x4a3826,
      },
      sanfoneiro: {
        coat: 0xd6336c,
        hat: 0x4e1d3a,
        scarf: ARCHETYPE_COLORS.sanfoneiro,
        pants: 0x5a4632,
      },
      curandeira: {
        coat: 0x3d9e4d,
        hat: 0x1d4e2e,
        scarf: ARCHETYPE_COLORS.curandeira,
        pants: 0x6e5638,
      },
      lampiao: { coat: 0x1e6e4a, hat: 0x14402c, scarf: ARCHETYPE_COLORS.lampiao, pants: 0x2e4a2e },
    }[this.typeId];
    if (this.cosmetic?.hatColor) look.hat = this.cosmetic.hatColor;
    if (this.cosmetic?.skinColor) look.coat = this.cosmetic.skinColor;
    const kneeling = this.typeId === 'luneta';
    const robe = this.typeId === 'cisterna' || this.typeId === 'curandeira';

    const hero = new THREE.Group();
    const scaleBoost = 1 + (tier - 1) * 0.05 + this.overchargeRank * 0.016;
    // Proporção fofa de desenho: corpo compacto e largo, cabeça grande,
    // leitura instantânea visto de cima em 3/4.
    this._heroBaseScale = { x: scaleBoost * 1.3, y: scaleBoost * 1.04, z: scaleBoost * 1.3 };
    hero.scale.set(this._heroBaseScale.x, this._heroBaseScale.y, this._heroBaseScale.z);
    this._popAge = 0; // pop elástico ao colocar/evoluir (issue #95)
    this.mesh.add(hero);
    this._rig = getCharacterRigSpec(this.typeId);
    const body = new THREE.Group();
    body.position.z = this._rig.bodyZ;
    hero.add(body);
    this._body = body;
    this._bodyBaseY = 0;
    this._turret = hero;
    this._turretBaseY = 0;
    this._floatingCrystal = null;
    this._lassoRing = null;
    this._bannerFlag = null;

    const hipY = kneeling ? 0.34 : 0.48;
    // Pernas + alpercatas de couro cru (ajoelhado: perna dobrada no chão).
    for (const side of [-1, 1]) {
      const leg = M('char_leg_v3', new THREE.CylinderGeometry(0.13, 0.15, 0.46, 7), look.pants);
      if (kneeling && side === 1) {
        leg.rotation.x = Math.PI / 2.3;
        leg.position.set(side * 0.17, 0.16, -0.12);
      } else {
        leg.position.set(side * 0.17, hipY - 0.24, kneeling ? 0.08 : 0);
        if (kneeling) leg.rotation.x = -0.5;
      }
      body.add(leg);
      const sandal = M('char_sandal_v3', new THREE.BoxGeometry(0.24, 0.08, 0.4), 0xc47e2e, {
        thickness: 0.02,
      });
      sandal.position.set(side * 0.17, 0.1, kneeling && side === 1 ? -0.34 : 0.1);
      body.add(sandal);
    }
    // Gibão de couro (ou túnica do beato) + cinto com fivela.
    const torso = M(
      robe ? 'char_robe_v3' : 'char_torso_v3',
      robe
        ? new THREE.CylinderGeometry(0.32, 0.5, 0.78, 9)
        : new THREE.CylinderGeometry(0.34, 0.42, 0.56, 9),
      0xffffff,
      {
        thickness: 0.034,
        map: getCharacterAtlasTexture(this.typeId, `#${look.coat.toString(16).padStart(6, '0')}`),
      }
    );
    torso.position.y = hipY + (robe ? 0.3 : 0.28);
    torso.scale.set(1.16, 1, 1.08); // ombros largos do mockup
    body.add(torso);
    for (const side of [-1, 1]) {
      const shoulder = M('char_shoulder_v4', new THREE.SphereGeometry(0.19, 9, 7), look.coat, {
        thickness: 0.028,
      });
      shoulder.position.set(side * 0.39, hipY + 0.5, 0.02);
      shoulder.scale.set(1.15, 0.82, 1.05);
      body.add(shoulder);
    }
    const belt = M('char_belt_v3', new THREE.TorusGeometry(0.4, 0.065, 6, 14), 0x6e3418, {
      thickness: 0.018,
    });
    belt.rotation.x = Math.PI / 2;
    belt.position.y = hipY + 0.06;
    body.add(belt);
    const buckle = M('char_buckle', new THREE.OctahedronGeometry(0.07, 0), 0xf7cf47, {
      thickness: 0.012,
      emissive: 0xd49b1a,
      emissiveIntensity: 0.4,
    });
    buckle.position.set(0, hipY + 0.06, 0.42);
    body.add(buckle);
    // Cartucheira cruzada a partir do nível 2 (evolução visível).
    if (tier >= 2) {
      const bandolier = M(
        'char_bandolier_v3',
        new THREE.TorusGeometry(0.43, 0.07, 6, 14),
        0xe8a81e,
        {
          thickness: 0.02,
        }
      );
      bandolier.rotation.set(Math.PI / 2.35, 0, 0.62);
      bandolier.position.y = hipY + 0.34;
      body.add(bandolier);
      for (let i = 0; i < 5; i++) {
        const bullet = M(
          'char_bullet',
          new THREE.CylinderGeometry(0.032, 0.032, 0.11, 6),
          0xf7cf47,
          {
            thickness: 0.01,
          }
        );
        bullet.position.set(-0.24 + i * 0.12, hipY + 0.48 - i * 0.09, 0.4);
        bullet.rotation.z = 0.62;
        body.add(bullet);
      }
    }
    // Capa de lenda do sertão no nível 3+ (cor do arquétipo; dourada na especialização).
    if (tier >= 3) {
      const cape = M(
        'char_cape',
        new THREE.BoxGeometry(0.72, 0.92, 0.07),
        tier >= 4 ? 0xd49b1a : this.def.auraColor,
        {
          thickness: 0.022,
        }
      );
      cape.position.set(0, hipY + 0.42, -0.4);
      cape.rotation.x = 0.14;
      cape.userData.noMerge = true;
      body.add(cape);
      this._bannerFlag = cape;
    }
    const shoulderY = hipY + 0.52;
    const scarf = M('char_scarf_v3', new THREE.TorusGeometry(0.25, 0.075, 6, 11), look.scarf, {
      thickness: 0.02,
    });
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = shoulderY + 0.04;
    body.add(scarf);
    const scarfTail = M('char_scarf_tail_v4', new THREE.BoxGeometry(0.18, 0.34, 0.05), look.scarf, {
      thickness: 0.02,
    });
    scarfTail.position.set(0.17, shoulderY - 0.12, -0.3);
    scarfTail.rotation.x = 0.32;
    scarfTail.userData.noMerge = true;
    body.add(scarfTail);
    this._scarfTail = scarfTail;
    const headGroup = new THREE.Group();
    headGroup.position.y = shoulderY + 0.3;
    body.add(headGroup);
    this._headGroup = headGroup;
    const head = M('char_head_v3', new THREE.SphereGeometry(0.38, 12, 10), 0xffffff, {
      thickness: 0.034,
      map: getFaceTexture(this.typeId === 'curandeira' ? 'volante' : this.typeId),
    });
    headGroup.add(head);
    // Chapéu menor e inclinado para trás: rosto e arma aparecem de cima.
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.25, -0.07);
    hatGroup.rotation.x = -0.22;
    headGroup.add(hatGroup);
    this._hatGroup = hatGroup;
    const hatBrim = M(
      'char_hat_brim_v4',
      new THREE.CylinderGeometry(0.44, 0.46, 0.07, 11),
      look.hat,
      { thickness: 0.03 }
    );
    hatGroup.add(hatBrim);
    const hatTop = M('char_hat_top_v4', new THREE.ConeGeometry(0.3, 0.34, 9), look.hat, {
      thickness: 0.03,
    });
    hatTop.position.y = 0.16;
    hatGroup.add(hatTop);
    const hatBand = M(
      'char_hat_band_v4',
      new THREE.CylinderGeometry(0.315, 0.33, 0.13, 11),
      look.scarf,
      { thickness: 0.018, emissive: look.scarf, emissiveIntensity: 0.45 }
    );
    hatBand.position.y = 0.035;
    hatGroup.add(hatBand);
    const hatStar = M(
      'char_hat_star',
      new THREE.OctahedronGeometry(0.075, 0),
      tier >= 3 ? 0xffd54f : 0xd8a33a,
      {
        thickness: 0.012,
        emissive: 0xd49b1a,
        emissiveIntensity: tier >= 3 ? 0.65 : 0.3,
      }
    );
    hatStar.position.set(0, 0.08, 0.34);
    hatGroup.add(hatStar);

    this._shoulderY = shoulderY;
    // Arma/acessório nasce à frente do corpo; as mãos vão até as pegadas.
    const weapon = new THREE.Group();
    weapon.scale.setScalar(1.2);
    weapon.position.set(...this._rig.weaponOrigin);
    hero.add(weapon);
    this._weapon = weapon;
    this._weaponBasePosition = weapon.position.clone();
    this._weaponBaseZ = weapon.position.z;
    this._accordionParts = null;
    this._revolverGroups = null;

    // Braços em dois segmentos (ombro -> cotovelo -> mão na pegada). Os
    // segmentos são reposicionados a cada frame, então idle, recoil e
    // sanfona movem arma e mãos juntos, sem atravessar o torso.
    this._arms = [];
    this._armSegments = [];
    this._hands = [];
    for (const side of [-1, 1]) {
      const segments = [];
      for (let i = 0; i < 2; i++) {
        const segment = M(
          'char_arm_segment_v3',
          new THREE.CylinderGeometry(0.098, 0.108, 1, 7),
          look.coat
        );
        hero.add(segment);
        segments.push(segment);
      }
      const hand = M('char_hand_v3', new THREE.SphereGeometry(0.125, 8, 6), 0xe09a5e, {
        thickness: 0.02,
      });
      hand.scale.set(1, 0.92, 1.15);
      hero.add(hand);
      this._armSegments.push(segments);
      this._hands.push(hand);
      this._arms.push({ side, segments, hand });
    }
    const barrelMat = 0x302d2c;
    // Arma grande e legível de desenho: cano mais grosso e comprido,
    // crescendo só para a frente (traseira nunca volta ao corpo).
    const addBarrel = (len, r, x = 0, y = 0, z = 0.3) => {
      const bigLen = len * 1.3;
      const bigR = r * 1.58;
      const b = M(
        `char_barrel_big_${len}_${r}`,
        new THREE.CylinderGeometry(bigR * 0.85, bigR, bigLen, 8),
        barrelMat,
        {
          thickness: 0.02,
        }
      );
      b.rotation.x = Math.PI / 2;
      b.position.set(x, y, z + (bigLen - len) / 2);
      weapon.add(b);
      return b;
    };
    const addStock = (len = 0.44) => {
      const st = M(`char_stock_big_${len}`, new THREE.BoxGeometry(0.14, 0.19, len), 0xffffff, {
        thickness: 0.022,
        map: woodTex,
      });
      const rearLocalZ = this._rig.weaponRearZ - this._rig.weaponOrigin[2];
      st.position.set(0, -0.06, rearLocalZ + len / 2);
      weapon.add(st);
    };

    if (this.typeId === 'volante') {
      // Fuzil inteiro à frente: coronha longe do peito, mãos na coronha e no guarda-mão.
      addStock(0.46);
      addBarrel(0.88 + (tier >= 3 ? 0.16 : 0), 0.045, 0, 0.03, 0.48);
      const magazine = M('char_magazine', new THREE.BoxGeometry(0.08, 0.18, 0.1), barrelMat, {
        thickness: 0.016,
      });
      magazine.position.set(0, -0.13, 0.3);
      magazine.rotation.x = 0.18;
      weapon.add(magazine);
    } else if (this.typeId === 'bacamarte') {
      // Bacamarte curto e largo, boca dourada bem à frente das mãos.
      addStock(0.42);
      addBarrel(0.68, 0.11, 0, 0.02, 0.42);
      const bell = M(
        'char_bacamarte_bell_big',
        new THREE.CylinderGeometry(0.27, 0.15, 0.32, 10),
        0xd8a33a,
        { thickness: 0.026 }
      );
      bell.rotation.x = Math.PI / 2;
      bell.position.set(0, 0.02, 0.9);
      weapon.add(bell);
      const keg = M('char_keg', new THREE.CylinderGeometry(0.17, 0.19, 0.36, 9), 0xffffff, {
        thickness: 0.026,
        map: woodTex,
      });
      keg.position.set(-0.62, 0.18, 0.28);
      body.add(keg);
    } else if (this.typeId === 'lacador') {
      // Laço acima e à frente da mão direita (nunca sobre a cabeça), com
      // corda visível ligando mão e argola; mão esquerda segura a sobra.
      const lasso = M('char_lasso_big', new THREE.TorusGeometry(0.42, 0.06, 6, 18), 0xf0d49a, {
        thickness: 0.022,
      });
      lasso.rotation.x = Math.PI / 2 - 0.18;
      lasso.position.set(0.46, 0.66, 0.5);
      this._lassoBaseQuaternion = lasso.quaternion.clone();
      weapon.add(lasso);
      this._lassoRing = lasso;
      const rope = M(
        'char_lasso_rope',
        new THREE.CylinderGeometry(0.025, 0.025, 0.52, 6),
        0xe0c48b,
        {
          thickness: 0.012,
        }
      );
      rope.position.set(0.46, 0.34, 0.34);
      rope.rotation.x = 0.16;
      weapon.add(rope);
      const handRope = M('char_hand_rope', new THREE.TorusGeometry(0.13, 0.04, 6, 12), 0xe0c48b, {
        thickness: 0.016,
      });
      handRope.rotation.x = Math.PI / 2;
      handRope.position.set(-0.42, -0.2, 0.08);
      weapon.add(handRope);
      const coil = M('char_coil', new THREE.TorusGeometry(0.2, 0.06, 6, 13), 0xe0c48b, {
        thickness: 0.02,
      });
      coil.rotation.x = Math.PI / 2;
      coil.position.set(-0.62, 0.14, 0.34);
      body.add(coil);
      const cactus = M('char_cactus', new THREE.CapsuleGeometry(0.13, 0.42, 4, 8), 0x4c9134, {
        thickness: 0.028,
      });
      cactus.position.set(0.66, 0.42, -0.3);
      body.add(cactus);
      const flower = M('char_flower', new THREE.OctahedronGeometry(0.09, 0), 0xff7fa5, {
        thickness: 0.016,
        emissive: 0xd14d7c,
        emissiveIntensity: 0.35,
      });
      flower.position.set(0.66, 0.82, -0.3);
      body.add(flower);
    } else if (this.typeId === 'canhao') {
      // Canhão inteiro à frente do artilheiro: corpo recuado, rodas e
      // culatra longe das pernas, mãos nas alavancas laterais da carreta.
      addBarrel(1.08 + (tier >= 3 ? 0.2 : 0), 0.17, 0, 0.1, 0.34);
      const breech = M('char_cannon_breech', new THREE.SphereGeometry(0.19, 10, 8), barrelMat, {
        thickness: 0,
      });
      breech.position.set(0, 0.1, -0.16);
      weapon.add(breech);
      const ring = M('char_cannon_ring', new THREE.TorusGeometry(0.19, 0.04, 6, 13), 0xd9a441, {
        thickness: 0,
      });
      ring.position.set(0, 0.1, 0.78);
      weapon.add(ring);
      const axle = M(
        'char_cannon_axle',
        new THREE.CylinderGeometry(0.05, 0.05, 0.78, 7),
        0x5a341b,
        {
          thickness: 0,
        }
      );
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, -0.24, 0);
      weapon.add(axle);
      this._cannonWheels = [];
      for (const side of [-1, 1]) {
        const wheel = M(
          'char_cannon_wheel',
          new THREE.TorusGeometry(0.27, 0.065, 7, 15),
          0x6b3d1e,
          { thickness: 0.024 }
        );
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(side * 0.4, -0.24, 0);
        weapon.add(wheel);
        this._cannonWheels.push(wheel);
        const cheek = M('char_cannon_cheek', new THREE.BoxGeometry(0.09, 0.34, 0.58), 0xffffff, {
          thickness: 0,
          map: woodTex,
        });
        cheek.position.set(side * 0.24, -0.08, -0.02);
        weapon.add(cheek);
        const handle = M(
          'char_cannon_handle',
          new THREE.CylinderGeometry(0.035, 0.035, 0.3, 7),
          0xd9a441,
          { thickness: 0 }
        );
        handle.rotation.x = Math.PI / 2.4;
        handle.position.set(side * 0.3, 0.1, -0.14);
        weapon.add(handle);
        const trail = M('char_cannon_trail', new THREE.BoxGeometry(0.08, 0.08, 0.42), 0x6b3d1e, {
          thickness: 0,
        });
        trail.position.set(side * 0.2, -0.34, -0.08);
        trail.rotation.x = -0.18;
        weapon.add(trail);
      }
      for (const [bx, by, bz] of [
        [-0.66, 0.12, 0.42],
        [-0.66, 0.12, 0.16],
        [-0.66, 0.32, 0.29],
      ]) {
        const ball = M('char_cannon_ball', new THREE.SphereGeometry(0.12, 9, 7), 0x2c2c30, {
          thickness: 0,
        });
        ball.position.set(bx, by, bz);
        body.add(ball);
      }
    } else if (this.typeId === 'luneta') {
      // Ajoelhado atrás do rifle: coronha à frente do peito, tripé sob o cano.
      addStock(0.5);
      addBarrel(1.3 + (tier >= 3 ? 0.25 : 0), 0.04, 0, 0.04, 0.72);
      const scope = M('char_scope_big', new THREE.CylinderGeometry(0.09, 0.09, 0.38, 8), 0x1e9ef0, {
        thickness: 0.02,
        emissive: 0x1d6fd1,
        emissiveIntensity: 0.5,
      });
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.17, 0.3);
      weapon.add(scope);
      const lens = M('char_lens', new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10), 0xbfe3ff, {
        thickness: 0,
        emissive: 0x4da3ff,
        emissiveIntensity: 1.0,
      });
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.17, 0.48);
      weapon.add(lens);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.5;
        const leg = M(
          'char_tripod_leg',
          new THREE.CylinderGeometry(0.03, 0.04, 0.72, 6),
          0x5a341b,
          { thickness: 0.016 }
        );
        leg.position.set(Math.cos(ang) * 0.2, -0.42, 0.48 + Math.sin(ang) * 0.2);
        leg.rotation.set(Math.sin(ang) * 0.42, 0, -Math.cos(ang) * 0.42);
        weapon.add(leg);
      }
    } else if (this.typeId === 'cisterna') {
      // Cajado vertical ao lado e à frente, segurado com as duas mãos.
      const staff = M('char_staff_big', new THREE.CylinderGeometry(0.05, 0.06, 1.7, 7), 0x7d4a1e, {
        thickness: 0.018,
      });
      staff.position.set(0.52, -0.08, 0);
      weapon.add(staff);
      const crossV = M('char_cross_v', new THREE.BoxGeometry(0.07, 0.34, 0.07), 0xd8a33a, {
        thickness: 0.016,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.35,
      });
      crossV.position.set(0.52, 0.82, 0);
      weapon.add(crossV);
      const crossH = M('char_cross_h', new THREE.BoxGeometry(0.24, 0.07, 0.07), 0xd8a33a, {
        thickness: 0.016,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.35,
      });
      crossH.position.set(0.52, 0.86, 0);
      weapon.add(crossH);
      const pot = M('char_pot', new THREE.SphereGeometry(0.24, 10, 8), 0xb85c33, {
        thickness: 0.028,
      });
      pot.scale.set(1, 1.12, 1);
      pot.position.set(-0.62, 0.28, 0.34);
      body.add(pot);
      const waterTop = M(
        'char_pot_water',
        new THREE.CylinderGeometry(0.17, 0.17, 0.05, 11),
        0x35b6e8,
        {
          thickness: 0.014,
          emissive: 0x0e7fb8,
          emissiveIntensity: 0.6,
        }
      );
      waterTop.position.set(-0.62, 0.52, 0.34);
      body.add(waterTop);
      const drop = M('char_drop', new THREE.OctahedronGeometry(0.2, 0), 0x5be3d4, {
        thickness: 0.028,
        emissive: 0x149e8f,
        emissiveIntensity: 0.6,
      });
      drop.scale.set(0.8, 1.35, 0.8);
      drop.position.set(-0.62, 0.94, 0.34);
      body.add(drop);
      this._floatingCrystal = drop;
      this._crystalBaseY = 0.94;
    } else if (this.typeId === 'arrependido') {
      // Um revólver em cada mão, canos apontando para fora do corpo.
      this._revolverGroups = [];
      for (const side of [-1, 1]) {
        const revolver = new THREE.Group();
        revolver.position.set(side * 0.4, -0.04, 0.02);
        weapon.add(revolver);
        const grip = M('char_revolver_grip', new THREE.BoxGeometry(0.07, 0.18, 0.09), 0xffffff, {
          thickness: 0.016,
          map: woodTex,
        });
        grip.position.set(0, -0.05, 0);
        grip.rotation.x = 0.42;
        revolver.add(grip);
        const barrel = M(
          'char_revolver_barrel_big',
          new THREE.CylinderGeometry(0.045, 0.052, 0.56, 7),
          barrelMat,
          { thickness: 0.016 }
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.04, 0.32);
        revolver.add(barrel);
        const drum = M(
          'char_revolver_drum',
          new THREE.CylinderGeometry(0.095, 0.095, 0.09, 8),
          0xd8a33a,
          { thickness: 0.014 }
        );
        drum.rotation.z = Math.PI / 2;
        drum.position.set(0, 0.02, 0.1);
        revolver.add(drum);
        this._revolverGroups.push(revolver);
      }
      const bottle = M('char_bottle', new THREE.CylinderGeometry(0.06, 0.07, 0.24, 7), 0x3f7a4a, {
        thickness: 0.016,
        emissive: 0x1d4a2a,
        emissiveIntensity: 0.4,
      });
      bottle.position.set(-0.42, hipY - 0.02, 0.16);
      body.add(bottle);
    } else if (this.typeId === 'sanfoneiro') {
      // Sanfona à frente do peito, mãos nas laterais abrindo e fechando o fole.
      const boxL = M('char_sanfona_box_big', new THREE.BoxGeometry(0.19, 0.52, 0.4), 0xd6336c, {
        thickness: 0.024,
      });
      boxL.position.set(-0.4, 0, 0);
      weapon.add(boxL);
      const boxR = M('char_sanfona_box_big', new THREE.BoxGeometry(0.19, 0.52, 0.4), 0xa81e52, {
        thickness: 0.024,
      });
      boxR.position.set(0.4, 0, 0);
      weapon.add(boxR);
      const foldsGroup = new THREE.Group();
      weapon.add(foldsGroup);
      const folds = [];
      for (let i = 0; i < 5; i++) {
        const fold = M('char_sanfona_fold', new THREE.BoxGeometry(0.09, 0.4, 0.3), 0xf0e6d2, {
          thickness: 0,
        });
        fold.position.set(-0.2 + i * 0.1, 0, 0);
        fold.scale.y = i % 2 === 0 ? 1 : 0.88;
        foldsGroup.add(fold);
        folds.push(fold);
      }
      const keysGroup = new THREE.Group();
      weapon.add(keysGroup);
      const keys = [];
      for (let i = 0; i < 6; i++) {
        const key = M('char_sanfona_key', new THREE.BoxGeometry(0.05, 0.05, 0.05), 0xfff6e0, {
          thickness: 0,
        });
        key.position.set(0.53, -0.16 + i * 0.07, 0);
        keysGroup.add(key);
        keys.push(key);
      }
      mergeStaticChildren(foldsGroup);
      mergeStaticChildren(keysGroup);
      this._accordionParts = { boxL, boxR, folds, keys, foldsGroup, keysGroup };
      const note = M('char_music_note', new THREE.OctahedronGeometry(0.11, 0), 0xffd23f, {
        thickness: 0.018,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.7,
      });
      note.scale.set(0.8, 1.3, 0.8);
      note.position.set(0, shoulderY + 0.88, 0.22);
      body.add(note);
      this._floatingCrystal = note;
      this._crystalBaseY = shoulderY + 0.88;
    } else if (this.typeId === 'curandeira') {
      // Garrafada na mão direita e maço de ervas na esquerda, ambos à frente.
      const flask = M('char_flask_big', new THREE.SphereGeometry(0.17, 9, 7), 0x4fe04f, {
        thickness: 0.02,
        emissive: 0x3d7a1e,
        emissiveIntensity: 0.55,
      });
      flask.position.set(0.46, 0.02, 0.02);
      weapon.add(flask);
      this._flask = flask;
      for (let i = 0; i < 5; i++) {
        const herb = M('char_hand_herb_big', new THREE.ConeGeometry(0.09, 0.44, 6), 0x2fbf4a, {
          thickness: 0,
        });
        const ang = (i / 5) * Math.PI * 2;
        herb.position.set(-0.46 + Math.cos(ang) * 0.07, 0.08, -0.02 + Math.sin(ang) * 0.07);
        herb.rotation.set(Math.sin(ang) * 0.3, 0, -Math.cos(ang) * 0.3);
        weapon.add(herb);
      }
      const basket = M(
        'char_herb_basket',
        new THREE.CylinderGeometry(0.3, 0.22, 0.3, 9),
        0xffffff,
        {
          thickness: 0.026,
          map: woodTex,
        }
      );
      basket.position.set(-0.64, 0.18, 0.3);
      body.add(basket);
      for (let i = 0; i < 5; i++) {
        const herb = M('char_herb', new THREE.ConeGeometry(0.09, 0.34, 6), 0x5da83a, {
          thickness: 0,
        });
        const ang = (i / 5) * Math.PI * 2;
        herb.position.set(-0.64 + Math.cos(ang) * 0.14, 0.46, 0.3 + Math.sin(ang) * 0.14);
        herb.rotation.set(Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35);
        body.add(herb);
      }
      const heart = M('char_heal_heart', new THREE.OctahedronGeometry(0.13, 0), 0xff7fa5, {
        thickness: 0.02,
        emissive: 0xd14d7c,
        emissiveIntensity: 0.65,
      });
      heart.scale.set(1, 1.25, 0.7);
      heart.position.set(-0.64, 0.88, 0.3);
      body.add(heart);
      this._floatingCrystal = heart;
      this._crystalBaseY = 0.88;
    } else if (this.typeId === 'lampiao') {
      // Rifle longo empunhado à frente, cartucheiras no corpo e coroa acima.
      addStock(0.52);
      addBarrel(1.1 + (tier >= 3 ? 0.2 : 0), 0.05, 0, 0.04, 0.58);
      for (const rot of [0.62, -0.62]) {
        const band = M(
          'char_lampiao_bandolier',
          new THREE.TorusGeometry(0.38, 0.06, 6, 14),
          0xd8a33a,
          { thickness: 0.02 }
        );
        band.rotation.set(Math.PI / 2.35, 0, rot);
        band.position.y = hipY + 0.34;
        body.add(band);
      }
      for (const side of [-1, 1]) {
        const lens = M(
          'char_lampiao_glasses',
          new THREE.TorusGeometry(0.085, 0.018, 6, 12),
          0x2c2c30,
          { thickness: 0.008 }
        );
        lens.position.set(side * 0.11, shoulderY + 0.3, 0.24);
        body.add(lens);
      }
      const crown = M('char_lampiao_crown', new THREE.OctahedronGeometry(0.16, 0), 0xffd700, {
        thickness: 0.024,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.85,
      });
      crown.scale.set(1, 1.4, 0.6);
      crown.position.set(0, shoulderY + 0.98, 0.08);
      body.add(crown);
      this._floatingCrystal = crown;
      this._crystalBaseY = shoulderY + 0.98;
      const pole = M('char_banner_pole', new THREE.CylinderGeometry(0.03, 0.04, 1.7, 6), 0x5a341b, {
        thickness: 0.016,
      });
      pole.position.set(-0.68, 0.9, -0.22);
      body.add(pole);
      const flag = M('char_banner_flag', new THREE.BoxGeometry(0.52, 0.34, 0.04), 0x2e4a3a, {
        thickness: 0.018,
        emissive: 0xffd700,
        emissiveIntensity: 0.12,
      });
      flag.position.set(-0.42, 1.5, -0.22);
      body.add(flag);
      if (!this._bannerFlag) this._bannerFlag = flag;
    }

    // Pips de evolução na esteira, na frente do personagem.
    for (let i = 0; i < tier; i++) {
      const pip = M(
        'char_pip',
        new THREE.OctahedronGeometry(0.055, 0),
        tier >= 4 ? 0xffd54f : 0xfff3b0,
        {
          thickness: 0.01,
          emissive: 0xd49b1a,
          emissiveIntensity: 0.45,
        }
      );
      pip.position.set((i - (tier - 1) / 2) * 0.16, 0.16, 0.72);
      hero.add(pip);
    }

    // Coroa dourada de Patente de Sobrecarga (★1..★5)
    if (this.overchargeRank > 0) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.05, 6, 18),
        getToonMaterial(0xffd54f, { emissive: 0xffb300, emissiveIntensity: 0.7 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = shoulderY + 0.86;
      hero.add(halo);
      this._overchargeHalo = halo;
    } else {
      this._overchargeHalo = null;
    }

    // Anel sutil de seleção
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 24),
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

    // Anel de alcance
    const rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(this.stats.range - 0.08, this.stats.range, 48),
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

    for (const animated of [
      this._lassoRing,
      this._flask,
      ...(this._cannonWheels || []),
      ...(this._accordionParts ? [this._accordionParts.boxL, this._accordionParts.boxR] : []),
    ]) {
      if (animated) animated.userData.noMerge = true;
    }
    mergeStaticChildren(body, { recursive: true });
    mergeStaticChildren(weapon, { recursive: true });
    mergeStaticChildren(this._hatGroup);
    this._updateArmRig(new THREE.Vector3());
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
    if (this._floatingCrystal) {
      this._floatingCrystal.rotation.y += step * 1.8 * idle;
      this._floatingCrystal.position.y =
        (this._crystalBaseY ?? 0.9) + Math.sin(this._animTime * 3.8) * 0.06 * idle;
    }
    if (this._lassoRing) {
      if (this._lassoBaseQuaternion) {
        this._lassoRing.quaternion
          .copy(this._lassoBaseQuaternion)
          .multiply(
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 0, 1),
              this._animTime * 4.2 * idle
            )
          );
      }
      const pulse = 1 + Math.sin(this._animTime * 5.2) * 0.035 * idle;
      this._lassoRing.scale.set(pulse, pulse, 1);
    }
    if (this._overchargeHalo) {
      this._overchargeHalo.rotation.z += step * 1.5 * idle;
    }
    if (this._bannerFlag) {
      this._bannerFlag.rotation.x = 0.14 + Math.sin(this._animTime * 4.2 + this.z) * 0.07 * idle;
    }
    // Vida do mockup: chapéu/lenço com mola, piscar e olhar para o alvo.
    this._hatSpringVelocity =
      (this._hatSpringVelocity || 0) +
      (-90 * (this._hatSpring || 0) - 9 * (this._hatSpringVelocity || 0)) * step;
    this._hatSpring = (this._hatSpring || 0) + this._hatSpringVelocity * step;
    if (this._hatGroup) {
      this._hatGroup.rotation.x =
        -0.22 + Math.sin(this._animTime * 3.1 + this.x) * 0.035 * idle + this._hatSpring * 0.08;
      this._hatGroup.rotation.z = Math.sin(this._animTime * 2.6 + this.z) * 0.04 * idle;
    }
    if (this._scarfTail) {
      this._scarfTail.rotation.x =
        0.32 + Math.sin(this._animTime * 5.2 + this.x) * 0.16 * idle + this._recoil * 0.12;
    }
    if (this._headGroup) {
      const blinkCycle = (this._animTime + (this.x * 0.37 + this.z * 0.19)) % 3.4;
      const blink = !reduced && blinkCycle < 0.09 ? 0.82 : 1;
      this._headGroup.scale.set(1, blink, 1);
      this._headGroup.rotation.y = Math.sin(this._animTime * 1.15 + this.z) * 0.07 * idle;
      this._headGroup.rotation.x = -this._recoil * 0.045;
    }

    // Recoil por mola amortecida, limitado para a arma nunca voltar ao corpo.
    this._recoilVelocity ||= 0;
    const recoilAccel = -118 * this._recoil - 13.5 * this._recoilVelocity;
    this._recoilVelocity += recoilAccel * step;
    this._recoil = Math.max(-0.18, Math.min(0.72, this._recoil + this._recoilVelocity * step));

    // Corpo respira e inclina de leve; pés/esteira ficam plantados.
    const breath = Math.sin(this._animTime * 2.1 + this.x) * idle;
    if (this._body) {
      this._body.position.y = breath * 0.018;
      this._body.rotation.z = Math.sin(this._animTime * 1.7 + this.z) * 0.018 * idle;
      this._body.rotation.x = this._recoil * 0.035;
      this._body.rotation.y = Math.sin(this._animTime * 0.9 + this.x) * 0.025 * idle;
    }

    let gripSpread = 0;
    if (this.typeId === 'sanfoneiro' && this._accordionParts) {
      const squeeze = Math.sin(this._animTime * 3.4) * 0.045 * idle + this._recoil * 0.018;
      gripSpread = squeeze;
      const { boxL, boxR, foldsGroup, keysGroup } = this._accordionParts;
      boxL.position.x = -0.4 - squeeze;
      boxR.position.x = 0.4 + squeeze;
      if (foldsGroup) foldsGroup.scale.x = 1 + squeeze * 2.2;
      if (keysGroup) keysGroup.position.x = squeeze;
    }
    if (this._flask) {
      this._flask.position.y = 0.02 + Math.sin(this._animTime * 3.1) * 0.025 * idle;
      this._flask.rotation.z = Math.sin(this._animTime * 2.4) * 0.12 * idle;
    }
    if (this._revolverGroups) {
      this._revolverKick ||= [0, 0];
      this._revolverKickVelocity ||= [0, 0];
      this._revolverGroups.forEach((group, i) => {
        const accel = -130 * this._revolverKick[i] - 14 * this._revolverKickVelocity[i];
        this._revolverKickVelocity[i] += accel * step;
        this._revolverKick[i] = Math.max(
          -0.15,
          Math.min(0.75, this._revolverKick[i] + this._revolverKickVelocity[i] * step)
        );
        group.position.z = 0.02 - this._revolverKick[i] * 0.055;
        group.rotation.x = -this._revolverKick[i] * 0.16;
      });
    }
    if (this._cannonWheels) {
      for (const wheel of this._cannonWheels)
        wheel.rotation.x += this._recoilVelocity * step * 0.08;
    }

    // Arma acompanha idle/recoil e as mãos são recalculadas na mesma pose.
    const weaponOffset = new THREE.Vector3(
      Math.sin(this._animTime * 1.9 + this.z) * 0.012 * idle,
      breath * 0.014 + this._recoil * 0.025,
      Math.cos(this._animTime * 1.6 + this.x) * 0.008 * idle - this._recoil * 0.085
    );
    if (this._weapon && this._weaponBasePosition) {
      this._weapon.position.copy(this._weaponBasePosition).add(weaponOffset);
      this._weapon.rotation.set(
        -this._recoil * 0.09,
        Math.sin(this._animTime * 1.3 + this.x) * 0.012 * idle,
        this.typeId === 'cisterna'
          ? Math.sin(this._animTime * 1.8) * 0.025 * idle
          : Math.sin(this._animTime * 1.5 + this.z) * 0.008 * idle
      );
    }
    this._updateArmRig(weaponOffset, gripSpread);

    if (this._turret) {
      this._popAge = (this._popAge ?? 1) + Math.max(0, dt || 0);
      const pop = reduced ? 1 : popScale(this._popAge, 0.34, 0.16);
      const kick = 1 + Math.max(0, this._recoil) * 0.08;
      const base = this._heroBaseScale || { x: 1, y: 1, z: 1 };
      this._turret.scale.set(
        (base.x * pop) / Math.sqrt(kick),
        base.y * pop * kick,
        (base.z * pop) / Math.sqrt(kick)
      );
    }
  }
}
