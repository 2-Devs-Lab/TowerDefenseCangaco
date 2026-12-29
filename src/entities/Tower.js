import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
  createTowerAura,
  getToonMaterial,
  trimSmallMeshShadows,
} from '../scene/ToonMaterials.js';
import { ARCHETYPE_COLORS, cssColor } from '../scene/Palette.js';
import { popScale, prefersReducedMotion } from '../utils/Juice.js';
import { getWoodPlanksTexture, getFaceTexture } from '../scene/ProceduralTextures.js';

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
    cssColor: '#b97a12',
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
    shortcut: '2',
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
    shortcut: '3',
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
    shortName: 'Artilheiro',
    shortcut: '4',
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
    shortcut: '5',
    icon: '🔭',
    description: 'Tiro lento de alcance enorme e crítico alto contra alvos valiosos.',
    damageType: 'ballistic',
    auraColor: ARCHETYPE_COLORS.luneta,
    cssColor: cssColor(ARCHETYPE_COLORS.luneta),
    unlockAchievementId: 'nivel-25',
    unlockLabel: 'Conclua o nível 25',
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
    shortcut: '6',
    icon: '🙏',
    description: 'Jatos de água em área que encharcam e desaceleram o bando inteiro.',
    damageType: 'control',
    auraColor: ARCHETYPE_COLORS.cisterna,
    cssColor: cssColor(ARCHETYPE_COLORS.cisterna),
    unlockAchievementId: 'nivel-50',
    unlockLabel: 'Conclua o nível 50',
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
    shortName: 'Arrependido',
    shortcut: '7',
    icon: '🔫',
    description: 'Dois revólveres e tiro rapidíssimo de perto. Mudou de lado, não de mira.',
    damageType: 'ballistic',
    auraColor: ARCHETYPE_COLORS.arrependido,
    cssColor: cssColor(ARCHETYPE_COLORS.arrependido),
    unlockAchievementId: 'nivel-10',
    unlockLabel: 'Conclua o nível 10',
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
    shortName: 'Sanfoneiro',
    shortcut: '8',
    icon: '🪗',
    description: 'O baião acelera o gatilho dos aliados no alcance. Tiro fraco, moral alta.',
    damageType: 'support',
    role: 'buff',
    auraColor: ARCHETYPE_COLORS.sanfoneiro,
    cssColor: '#c23a6b',
    unlockAchievementId: 'nivel-35',
    unlockLabel: 'Conclua o nível 35',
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
      buffFireRate: 0.18,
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
    shortcut: '9',
    icon: '🌿',
    description: 'Chá de ervas e reza forte: recupera vidas da vila aos poucos.',
    damageType: 'support',
    role: 'heal',
    auraColor: ARCHETYPE_COLORS.curandeira,
    cssColor: '#3d7a1e',
    unlockAchievementId: 'nivel-65',
    unlockLabel: 'Conclua o nível 65',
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
      healPerSec: 0.07,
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
    cost: 450,
    upgradeCosts: [380, 560],
    specCost: 800,
    overchargeBaseCost: 700,
    baseStats: {
      damage: 130,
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
        desc: '+70% dano, 40% de Crítico (3×) e terror dos chefes.',
        damageMult: 1.7,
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
        fireRateMult: 1.6,
        aoeRadius: 1.8,
        critChance: 0.22,
        critMult: 2.2,
        armorPierce: 0.6,
      },
    },
  },
});

export const TOWER_LIST = Object.freeze([
  TOWER_DEFS.volante,
  TOWER_DEFS.bacamarte,
  TOWER_DEFS.lacador,
  TOWER_DEFS.canhao,
  TOWER_DEFS.luneta,
  TOWER_DEFS.cisterna,
  TOWER_DEFS.arrependido,
  TOWER_DEFS.sanfoneiro,
  TOWER_DEFS.curandeira,
  TOWER_DEFS.lampiao,
]);

export const MAX_STANDARD_LEVEL = 3;
export const MAX_OVERCHARGE_RANK = 5;

export function computeTowerStats(def, level = 1, specId = null, overchargeRank = 0) {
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

export class Tower {
  constructor({ typeId, cell, ownerId = null, coopKey = null }) {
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

    this.level = 1; // 1, 2, 3 (padrão) e 4 (especializada)
    this.specId = null;
    this.overchargeRank = 0; // 0..5 patentes extras após especialização
    this.totalInvested = def.cost;
    this.targetMode = 'first'; // 'first' | 'strong' | 'close'

    this.cooldown = 0;
    this.kills = 0;
    this.totalDamageDealt = 0;
    this._recoil = 0;
    this._animTime = Math.random() * 6;

    this.mesh = new THREE.Group();
    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.userData.tower = this;

    this.stats = this._computeStats();
    this._rebuildVisual();
  }

  _computeStats() {
    return computeTowerStats(this.def, this.level, this.specId, this.overchargeRank);
  }

  getNextUpgradeCost() {
    if (this.level < MAX_STANDARD_LEVEL) {
      return this.def.upgradeCosts[this.level - 1];
    }
    return null;
  }

  canSpecialize() {
    return this.level === MAX_STANDARD_LEVEL && !this.specId;
  }

  getSpecializationCost() {
    return this.def.specCost;
  }

  canOvercharge() {
    return Boolean(this.specId) && this.overchargeRank < MAX_OVERCHARGE_RANK;
  }

  getOverchargeCost() {
    if (!this.canOvercharge()) return null;
    return Math.round(this.def.overchargeBaseCost * Math.pow(1.55, this.overchargeRank));
  }

  getSellValue() {
    return Math.round(this.totalInvested * 0.7);
  }

  getRankLabel() {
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
    this.mesh.add(createContactShadow(0.62, 0.52, 0.36));
    const aura = createTowerAura(this.def.auraColor, 1.05 + tier * 0.06);
    this.mesh.add(aura);
    this._aura = aura;
    const mat = M('char_mat', new THREE.CylinderGeometry(0.74, 0.8, 0.09, 10), 0xc9a15c, {
      thickness: 0.03,
    });
    mat.position.y = 0.045;
    this.mesh.add(mat);
    const matRing = M(
      'char_mat_ring',
      new THREE.TorusGeometry(0.74, 0.045, 6, 20),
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
      volante: { coat: 0x8f5b32, hat: 0x734220, scarf: ARCHETYPE_COLORS.volante, pants: 0x5a4632 },
      bacamarte: {
        coat: 0x7a3320,
        hat: 0x4c2c18,
        scarf: ARCHETYPE_COLORS.bacamarte,
        pants: 0x4a3826,
      },
      lacador: { coat: 0x9a6a35, hat: 0x6b4423, scarf: ARCHETYPE_COLORS.lacador, pants: 0x6e5638 },
      canhao: { coat: 0x51495c, hat: 0x38303f, scarf: ARCHETYPE_COLORS.canhao, pants: 0x40364c },
      luneta: { coat: 0x35506b, hat: 0xd9c28f, scarf: ARCHETYPE_COLORS.luneta, pants: 0x3c4a55 },
      cisterna: {
        coat: 0xf0e6d2,
        hat: 0xd9c28f,
        scarf: ARCHETYPE_COLORS.cisterna,
        pants: 0x8a7a5c,
      },
      arrependido: {
        coat: 0x6e3b1f,
        hat: 0x3d2413,
        scarf: ARCHETYPE_COLORS.arrependido,
        pants: 0x4a3826,
      },
      sanfoneiro: {
        coat: 0xb03a5b,
        hat: 0xe8dcc0,
        scarf: ARCHETYPE_COLORS.sanfoneiro,
        pants: 0x5a4632,
      },
      curandeira: {
        coat: 0x4e7a3a,
        hat: 0xe8dcc0,
        scarf: ARCHETYPE_COLORS.curandeira,
        pants: 0x6e5638,
      },
      lampiao: { coat: 0x2e4a3a, hat: 0x1f3328, scarf: ARCHETYPE_COLORS.lampiao, pants: 0x3a3a2e },
    }[this.typeId];
    const kneeling = this.typeId === 'luneta';
    const robe = this.typeId === 'cisterna' || this.typeId === 'curandeira';

    const hero = new THREE.Group();
    const scaleBoost = 1 + (tier - 1) * 0.05 + this.overchargeRank * 0.016;
    // Proporção mais fofa/legível: um pouco mais largo que alto.
    this._heroBaseScale = { x: scaleBoost * 1.05, y: scaleBoost * 0.97, z: scaleBoost * 1.05 };
    hero.scale.set(this._heroBaseScale.x, this._heroBaseScale.y, this._heroBaseScale.z);
    this._popAge = 0; // pop elástico ao colocar/evoluir (issue #95)
    this.mesh.add(hero);
    this._turret = hero;
    this._turretBaseY = 0;
    this._floatingCrystal = null;
    this._lassoRing = null;
    this._bannerFlag = null;

    const hipY = kneeling ? 0.34 : 0.52;
    // Pernas + alpercatas de couro cru (ajoelhado: perna dobrada no chão).
    for (const side of [-1, 1]) {
      const leg = M('char_leg', new THREE.CylinderGeometry(0.11, 0.13, 0.5, 7), look.pants);
      if (kneeling && side === 1) {
        leg.rotation.x = Math.PI / 2.3;
        leg.position.set(side * 0.17, 0.16, -0.12);
      } else {
        leg.position.set(side * 0.17, hipY - 0.24, kneeling ? 0.08 : 0);
        if (kneeling) leg.rotation.x = -0.5;
      }
      hero.add(leg);
      const sandal = M('char_sandal', new THREE.BoxGeometry(0.2, 0.07, 0.34), 0xa9743f, {
        thickness: 0.02,
      });
      sandal.position.set(side * 0.17, 0.1, kneeling && side === 1 ? -0.34 : 0.1);
      hero.add(sandal);
    }
    // Gibão de couro (ou túnica do beato) + cinto com fivela.
    const torso = M(
      robe ? 'char_robe' : 'char_torso',
      robe
        ? new THREE.CylinderGeometry(0.27, 0.44, 0.78, 9)
        : new THREE.CylinderGeometry(0.29, 0.36, 0.58, 9),
      look.coat,
      { thickness: 0.034 }
    );
    torso.position.y = hipY + (robe ? 0.3 : 0.28);
    hero.add(torso);
    const belt = M('char_belt', new THREE.TorusGeometry(0.34, 0.055, 6, 14), 0x4c2c18, {
      thickness: 0.018,
    });
    belt.rotation.x = Math.PI / 2;
    belt.position.y = hipY + 0.06;
    hero.add(belt);
    const buckle = M('char_buckle', new THREE.OctahedronGeometry(0.07, 0), 0xf7cf47, {
      thickness: 0.012,
      emissive: 0xd49b1a,
      emissiveIntensity: 0.4,
    });
    buckle.position.set(0, hipY + 0.06, 0.36);
    hero.add(buckle);
    // Cartucheira cruzada a partir do nível 2 (evolução visível).
    if (tier >= 2) {
      const bandolier = M('char_bandolier', new THREE.TorusGeometry(0.37, 0.06, 6, 14), 0xcf9b3e, {
        thickness: 0.02,
      });
      bandolier.rotation.set(Math.PI / 2.35, 0, 0.62);
      bandolier.position.y = hipY + 0.34;
      hero.add(bandolier);
      for (let i = 0; i < 5; i++) {
        const bullet = M(
          'char_bullet',
          new THREE.CylinderGeometry(0.032, 0.032, 0.11, 6),
          0xf7cf47,
          {
            thickness: 0.01,
          }
        );
        bullet.position.set(-0.24 + i * 0.12, hipY + 0.48 - i * 0.09, 0.34);
        bullet.rotation.z = 0.62;
        hero.add(bullet);
      }
    }
    // Capa de lenda do sertão no nível 3+ (cor do arquétipo; dourada na especialização).
    if (tier >= 3) {
      const cape = M(
        'char_cape',
        new THREE.BoxGeometry(0.62, 0.92, 0.07),
        tier >= 4 ? 0xd49b1a : this.def.auraColor,
        {
          thickness: 0.022,
        }
      );
      cape.position.set(0, hipY + 0.42, -0.34);
      cape.rotation.x = 0.14;
      hero.add(cape);
      this._bannerFlag = cape;
    }
    const shoulderY = hipY + 0.52;
    const scarf = M('char_scarf', new THREE.TorusGeometry(0.21, 0.06, 6, 11), look.scarf, {
      thickness: 0.02,
    });
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = shoulderY + 0.04;
    hero.add(scarf);
    const head = M('char_head', new THREE.SphereGeometry(0.27, 11, 9), 0xffffff, {
      thickness: 0.034,
      map: getFaceTexture('volante'),
    });
    head.position.y = shoulderY + 0.26;
    hero.add(head);
    // Chapéu de couro meia-lua com estrela (dourada no nível 3+).
    const hatBrim = M('char_hat_brim', new THREE.CylinderGeometry(0.42, 0.44, 0.06, 11), look.hat, {
      thickness: 0.03,
    });
    hatBrim.position.y = shoulderY + 0.44;
    hatBrim.rotation.x = -0.08;
    hero.add(hatBrim);
    const hatTop = M('char_hat_top', new THREE.ConeGeometry(0.26, 0.28, 9), look.hat, {
      thickness: 0.03,
    });
    hatTop.position.y = shoulderY + 0.58;
    hero.add(hatTop);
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
    hatStar.position.set(0, shoulderY + 0.5, 0.4);
    hero.add(hatStar);

    // Braços articulados apontando para frente (+z = direção da mira).
    this._arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.34, shoulderY, 0.02);
      const upper = M('char_arm', new THREE.CylinderGeometry(0.09, 0.1, 0.46, 7), look.coat);
      upper.position.y = -0.2;
      arm.add(upper);
      const hand = M('char_hand', new THREE.SphereGeometry(0.1, 8, 6), 0xc98a5a, {
        thickness: 0.02,
      });
      hand.position.y = -0.44;
      arm.add(hand);
      arm.rotation.x = -1.15;
      arm.rotation.z = side * 0.22;
      hero.add(arm);
      this._arms.push(arm);
    }

    // Arma/ferramenta por personagem, na frente do boneco.
    const weapon = new THREE.Group();
    weapon.position.set(0.14, shoulderY - 0.12, 0.34);
    hero.add(weapon);
    this._weapon = weapon;
    this._weaponBaseZ = weapon.position.z;
    const barrelMat = 0x302d2c;
    const addBarrel = (len, r, x = 0, y = 0, z = 0.3) => {
      const b = M(
        `char_barrel_${len}_${r}`,
        new THREE.CylinderGeometry(r * 0.85, r, len, 8),
        barrelMat,
        {
          thickness: 0.02,
        }
      );
      b.rotation.x = Math.PI / 2;
      b.position.set(x, y, z);
      weapon.add(b);
      return b;
    };
    const addStock = (len = 0.44) => {
      const st = M(`char_stock_${len}`, new THREE.BoxGeometry(0.1, 0.14, len), 0xffffff, {
        thickness: 0.022,
        map: woodTex,
      });
      st.position.set(0, -0.05, -0.05);
      weapon.add(st);
    };

    if (this.typeId === 'volante') {
      addStock();
      addBarrel(0.78 + (tier >= 3 ? 0.16 : 0), 0.045, 0, 0.03, 0.42);
    } else if (this.typeId === 'bacamarte') {
      addStock(0.4);
      addBarrel(0.62, 0.11, 0, 0.02, 0.34);
      const bell = M(
        'char_bacamarte_bell',
        new THREE.CylinderGeometry(0.19, 0.1, 0.24, 10),
        0xd8a33a,
        {
          thickness: 0.026,
        }
      );
      bell.rotation.x = Math.PI / 2;
      bell.position.set(0, 0.02, 0.68);
      weapon.add(bell);
      const keg = M('char_keg', new THREE.CylinderGeometry(0.17, 0.19, 0.36, 9), 0xffffff, {
        thickness: 0.026,
        map: woodTex,
      });
      keg.position.set(-0.58, 0.18, 0.3);
      hero.add(keg);
    } else if (this.typeId === 'lacador') {
      // Laço girando sobre a mão + rolo de corda e mandacaru ao lado.
      const lasso = M('char_lasso', new THREE.TorusGeometry(0.42, 0.05, 6, 16), 0xe0c48b, {
        thickness: 0.022,
      });
      lasso.rotation.x = Math.PI / 2 - 0.25;
      lasso.position.set(0.3, shoulderY + 0.42, 0.3);
      hero.add(lasso);
      this._lassoRing = lasso;
      const coil = M('char_coil', new THREE.TorusGeometry(0.2, 0.06, 6, 13), 0xe0c48b, {
        thickness: 0.02,
      });
      coil.rotation.x = Math.PI / 2;
      coil.position.set(-0.56, 0.14, 0.34);
      hero.add(coil);
      const cactus = M('char_cactus', new THREE.CapsuleGeometry(0.13, 0.42, 4, 8), 0x4c9134, {
        thickness: 0.028,
      });
      cactus.position.set(0.62, 0.42, -0.28);
      hero.add(cactus);
      const flower = M('char_flower', new THREE.OctahedronGeometry(0.09, 0), 0xff7fa5, {
        thickness: 0.016,
        emissive: 0xd14d7c,
        emissiveIntensity: 0.35,
      });
      flower.position.set(0.62, 0.82, -0.28);
      hero.add(flower);
    } else if (this.typeId === 'canhao') {
      // Artilheiro atrás do canhão sobre rodas, com balas empilhadas.
      weapon.position.set(0, 0.52, 0.42);
      this._weaponBaseZ = weapon.position.z;
      addBarrel(1.0 + (tier >= 3 ? 0.2 : 0), 0.17, 0, 0.08, 0.34);
      const ring = M('char_cannon_ring', new THREE.TorusGeometry(0.19, 0.04, 6, 13), 0xd9a441, {
        thickness: 0.018,
      });
      ring.position.set(0, 0.08, 0.72);
      weapon.add(ring);
      for (const side of [-1, 1]) {
        const wheel = M(
          'char_cannon_wheel',
          new THREE.TorusGeometry(0.27, 0.065, 7, 15),
          0x6b3d1e,
          {
            thickness: 0.024,
          }
        );
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(side * 0.34, -0.24, 0.02);
        weapon.add(wheel);
      }
      for (const [bx, by, bz] of [
        [-0.6, 0.12, 0.42],
        [-0.6, 0.12, 0.16],
        [-0.6, 0.32, 0.29],
      ]) {
        const ball = M('char_cannon_ball', new THREE.SphereGeometry(0.12, 9, 7), 0x2c2c30, {
          thickness: 0.02,
        });
        ball.position.set(bx, by, bz);
        hero.add(ball);
      }
    } else if (this.typeId === 'luneta') {
      // Atirador ajoelhado, rifle longo sobre tripé, lente brilhando.
      addStock(0.5);
      addBarrel(1.25 + (tier >= 3 ? 0.25 : 0), 0.04, 0, 0.04, 0.66);
      const scope = M('char_scope', new THREE.CylinderGeometry(0.07, 0.07, 0.32, 8), 0x4da3ff, {
        thickness: 0.02,
        emissive: 0x1d6fd1,
        emissiveIntensity: 0.5,
      });
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.16, 0.34);
      weapon.add(scope);
      const lens = M('char_lens', new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10), 0xbfe3ff, {
        thickness: 0,
        emissive: 0x4da3ff,
        emissiveIntensity: 1.0,
      });
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.16, 0.52);
      weapon.add(lens);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.5;
        const leg = M(
          'char_tripod_leg',
          new THREE.CylinderGeometry(0.03, 0.04, 0.62, 6),
          0x5a341b,
          {
            thickness: 0.016,
          }
        );
        leg.position.set(0.14 + Math.cos(ang) * 0.18, 0.34, 0.72 + Math.sin(ang) * 0.18);
        leg.rotation.set(Math.sin(ang) * 0.4, 0, -Math.cos(ang) * 0.4);
        hero.add(leg);
      }
    } else if (this.typeId === 'cisterna') {
      // Beato com cajado/cruz, pote de barro e gota de água benta flutuando.
      const staff = M('char_staff', new THREE.CylinderGeometry(0.035, 0.045, 1.5, 7), 0x5a341b, {
        thickness: 0.018,
      });
      staff.position.set(0.42, 0.85, 0.28);
      staff.rotation.z = -0.1;
      hero.add(staff);
      const crossV = M('char_cross_v', new THREE.BoxGeometry(0.07, 0.34, 0.07), 0xd8a33a, {
        thickness: 0.016,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.35,
      });
      crossV.position.set(0.5, 1.72, 0.28);
      hero.add(crossV);
      const crossH = M('char_cross_h', new THREE.BoxGeometry(0.24, 0.07, 0.07), 0xd8a33a, {
        thickness: 0.016,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.35,
      });
      crossH.position.set(0.5, 1.76, 0.28);
      hero.add(crossH);
      const pot = M('char_pot', new THREE.SphereGeometry(0.24, 10, 8), 0xb85c33, {
        thickness: 0.028,
      });
      pot.scale.set(1, 1.12, 1);
      pot.position.set(-0.56, 0.28, 0.36);
      hero.add(pot);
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
      waterTop.position.set(-0.56, 0.52, 0.36);
      hero.add(waterTop);
      const drop = M('char_drop', new THREE.OctahedronGeometry(0.2, 0), 0x5be3d4, {
        thickness: 0.028,
        emissive: 0x149e8f,
        emissiveIntensity: 0.6,
      });
      drop.scale.set(0.8, 1.35, 0.8);
      drop.position.set(-0.56, 0.92, 0.36);
      hero.add(drop);
      this._floatingCrystal = drop;
      this._crystalBaseY = 0.92;
    } else if (this.typeId === 'arrependido') {
      // Dois revólveres, um em cada mão, prontos para o duelo.
      for (const side of [-1, 1]) {
        const grip = M('char_revolver_grip', new THREE.BoxGeometry(0.07, 0.16, 0.09), 0xffffff, {
          thickness: 0.016,
          map: woodTex,
        });
        grip.position.set(side * 0.3, shoulderY - 0.3, 0.42);
        grip.rotation.x = 0.5;
        hero.add(grip);
        const barrel = M(
          'char_revolver_barrel',
          new THREE.CylinderGeometry(0.032, 0.038, 0.42, 7),
          barrelMat,
          { thickness: 0.016 }
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(side * 0.3, shoulderY - 0.2, 0.62);
        hero.add(barrel);
        const drum = M(
          'char_revolver_drum',
          new THREE.CylinderGeometry(0.075, 0.075, 0.07, 8),
          0xd8a33a,
          { thickness: 0.014 }
        );
        drum.rotation.z = Math.PI / 2;
        drum.position.set(side * 0.3, shoulderY - 0.22, 0.46);
        hero.add(drum);
      }
      // Lenço de quem trocou de lado + garrafa de pinga no cinto.
      const bottle = M('char_bottle', new THREE.CylinderGeometry(0.06, 0.07, 0.24, 7), 0x3f7a4a, {
        thickness: 0.016,
        emissive: 0x1d4a2a,
        emissiveIntensity: 0.4,
      });
      bottle.position.set(-0.4, hipY - 0.02, 0.18);
      hero.add(bottle);
    } else if (this.typeId === 'sanfoneiro') {
      // Sanfona de fole vermelho entre as mãos, notas douradas flutuando.
      const boxL = M('char_sanfona_box', new THREE.BoxGeometry(0.16, 0.44, 0.34), 0xb03a5b, {
        thickness: 0.024,
      });
      boxL.position.set(-0.34, shoulderY - 0.24, 0.4);
      hero.add(boxL);
      const boxR = M('char_sanfona_box', new THREE.BoxGeometry(0.16, 0.44, 0.34), 0x8c2b47, {
        thickness: 0.024,
      });
      boxR.position.set(0.34, shoulderY - 0.24, 0.4);
      hero.add(boxR);
      for (let i = 0; i < 5; i++) {
        const fold = M('char_sanfona_fold', new THREE.BoxGeometry(0.09, 0.4, 0.3), 0xf0e6d2, {
          thickness: 0.014,
        });
        fold.position.set(-0.2 + i * 0.1, shoulderY - 0.24, 0.4);
        fold.scale.y = i % 2 === 0 ? 1 : 0.88;
        hero.add(fold);
      }
      for (let i = 0; i < 6; i++) {
        const key = M('char_sanfona_key', new THREE.BoxGeometry(0.05, 0.05, 0.05), 0xfff6e0, {
          thickness: 0.008,
        });
        key.position.set(0.44, shoulderY - 0.4 + i * 0.07, 0.4);
        hero.add(key);
      }
      const note = M('char_music_note', new THREE.OctahedronGeometry(0.11, 0), 0xffd23f, {
        thickness: 0.018,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.7,
      });
      note.scale.set(0.8, 1.3, 0.8);
      note.position.set(0, shoulderY + 0.85, 0.25);
      hero.add(note);
      this._floatingCrystal = note;
      this._crystalBaseY = shoulderY + 0.85;
    } else if (this.typeId === 'curandeira') {
      // Cesto de ervas, garrafada verde e cruz de palha: cura da vila.
      const basket = M(
        'char_herb_basket',
        new THREE.CylinderGeometry(0.3, 0.22, 0.3, 9),
        0xffffff,
        {
          thickness: 0.026,
          map: woodTex,
        }
      );
      basket.position.set(-0.58, 0.18, 0.34);
      hero.add(basket);
      for (let i = 0; i < 5; i++) {
        const herb = M('char_herb', new THREE.ConeGeometry(0.09, 0.34, 6), 0x5da83a, {
          thickness: 0.018,
        });
        const ang = (i / 5) * Math.PI * 2;
        herb.position.set(-0.58 + Math.cos(ang) * 0.14, 0.46, 0.34 + Math.sin(ang) * 0.14);
        herb.rotation.set(Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35);
        hero.add(herb);
      }
      const flask = M('char_flask', new THREE.SphereGeometry(0.13, 9, 7), 0x7bc950, {
        thickness: 0.02,
        emissive: 0x3d7a1e,
        emissiveIntensity: 0.55,
      });
      flask.position.set(0.42, shoulderY - 0.28, 0.44);
      hero.add(flask);
      const heart = M('char_heal_heart', new THREE.OctahedronGeometry(0.13, 0), 0xff7fa5, {
        thickness: 0.02,
        emissive: 0xd14d7c,
        emissiveIntensity: 0.65,
      });
      heart.scale.set(1, 1.25, 0.7);
      heart.position.set(-0.58, 0.86, 0.34);
      hero.add(heart);
      this._floatingCrystal = heart;
      this._crystalBaseY = 0.86;
    } else if (this.typeId === 'lampiao') {
      // O Rei: rifle longo, cartucheiras cruzadas, óculos redondos e coroa de estrela.
      addStock(0.52);
      addBarrel(1.05 + (tier >= 3 ? 0.2 : 0), 0.05, 0, 0.04, 0.58);
      for (const rot of [0.62, -0.62]) {
        const band = M(
          'char_lampiao_bandolier',
          new THREE.TorusGeometry(0.38, 0.06, 6, 14),
          0xd8a33a,
          {
            thickness: 0.02,
          }
        );
        band.rotation.set(Math.PI / 2.35, 0, rot);
        band.position.y = hipY + 0.34;
        hero.add(band);
      }
      for (const side of [-1, 1]) {
        const lens = M(
          'char_lampiao_glasses',
          new THREE.TorusGeometry(0.085, 0.018, 6, 12),
          0x2c2c30,
          {
            thickness: 0.008,
          }
        );
        lens.position.set(side * 0.11, shoulderY + 0.3, 0.23);
        hero.add(lens);
      }
      const crown = M('char_lampiao_crown', new THREE.OctahedronGeometry(0.16, 0), 0xffd700, {
        thickness: 0.024,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.85,
      });
      crown.scale.set(1, 1.4, 0.6);
      crown.position.set(0, shoulderY + 0.95, 0.1);
      hero.add(crown);
      this._floatingCrystal = crown;
      this._crystalBaseY = shoulderY + 0.95;
      // Estandarte do bando fincado ao lado.
      const pole = M('char_banner_pole', new THREE.CylinderGeometry(0.03, 0.04, 1.7, 6), 0x5a341b, {
        thickness: 0.016,
      });
      pole.position.set(-0.64, 0.9, -0.2);
      hero.add(pole);
      const flag = M('char_banner_flag', new THREE.BoxGeometry(0.52, 0.34, 0.04), 0x2e4a3a, {
        thickness: 0.018,
        emissive: 0xffd700,
        emissiveIntensity: 0.12,
      });
      flag.position.set(-0.38, 1.5, -0.2);
      hero.add(flag);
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

  triggerRecoil() {
    this._recoil = 1.0;
  }

  updateVisual(dt) {
    this._animTime += dt;
    if (this._aura) {
      const pulse = 1 + Math.sin(this._animTime * 3.2) * 0.04;
      this._aura.scale.set(pulse, 1, pulse);
    }
    if (this._floatingCrystal) {
      this._floatingCrystal.rotation.y += dt * 1.8;
      this._floatingCrystal.position.y =
        (this._crystalBaseY ?? 0.9) + Math.sin(this._animTime * 3.8) * 0.06;
    }
    if (this._lassoRing) {
      this._lassoRing.rotation.z += dt * 3.2;
    }
    if (this._overchargeHalo) {
      this._overchargeHalo.rotation.z += dt * 1.5;
    }
    if (this._bannerFlag) {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      this._bannerFlag.rotation.x =
        0.14 + (reduced ? 0 : Math.sin(this._animTime * 4.2 + this.z) * 0.07);
    }
    if (this._turret && this._turretBaseY !== undefined) {
      // Defensor/torreta respira de leve (vida ambiente), sem sair do lugar.
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      this._turret.position.y =
        this._turretBaseY + (reduced ? 0 : Math.sin(this._animTime * 2.1 + this.x) * 0.018);
    }
    if (this._arms) {
      const sway = Math.sin(this._animTime * 2.4 + this.x) * 0.05;
      this._arms[0].rotation.x = -1.15 + sway - this._recoil * 0.18;
      this._arms[1].rotation.x = -1.15 - sway - this._recoil * 0.18;
    }
    if (this._weapon) {
      this._weapon.position.z = this._weaponBaseZ - this._recoil * 0.12;
    }
    if (this._turret) {
      if (this._recoil > 0) this._recoil = Math.max(0, this._recoil - dt * 6);
      this._popAge = (this._popAge ?? 1) + dt;
      const reduced = prefersReducedMotion();
      const pop = reduced ? 1 : popScale(this._popAge, 0.34, 0.16);
      const kick = 1 + this._recoil * 0.14;
      const base = this._heroBaseScale || { x: 1, y: 1, z: 1 };
      this._turret.scale.set(
        (base.x * pop) / Math.sqrt(kick),
        base.y * pop * kick,
        (base.z * pop) / Math.sqrt(kick)
      );
    }
  }
}
