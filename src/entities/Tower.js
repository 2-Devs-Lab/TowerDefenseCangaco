import * as THREE from 'three';
import {
  createCartoonMesh,
  createTowerAura,
  getToonMaterial,
  trimSmallMeshShadows,
} from '../scene/ToonMaterials.js';
import {
  getStoneMasonryTexture,
  getWoodPlanksTexture,
  getFaceTexture,
} from '../scene/ProceduralTextures.js';

let _nextTowerId = 1;
const _towerGeomCache = new Map();

function cachedTowerGeom(key, factory) {
  if (!_towerGeomCache.has(key)) _towerGeomCache.set(key, factory());
  return _towerGeomCache.get(key);
}

/**
 * Definição completa das Torres de Defesa temáticas, níveis 1–3, especializações (Nível 4) e sobrecarga.
 * Luneta e Cisterna são desbloqueadas por conquistas de campanha (issue #75).
 */
export const TOWER_DEFS = Object.freeze({
  volante: {
    id: 'volante',
    name: 'Atirador (Volante)',
    shortName: 'Volante',
    shortcut: '1',
    icon: '🎯',
    description: 'Rifle rápido de longo alcance contra alvo único.',
    damageType: 'ballistic',
    auraColor: 0xf5b942,
    cssColor: '#f5b942',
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
    name: 'Bacamarteiro / Morteiro',
    shortName: 'Bacamarte',
    shortcut: '2',
    icon: '💥',
    description: 'Explosão em área com fumaça densa contra grupos.',
    damageType: 'explosive',
    auraColor: 0xe84a27,
    cssColor: '#e84a27',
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
    name: 'Laçador / Espinhos',
    shortName: 'Laçador',
    shortcut: '3',
    icon: '🌵',
    description: 'Dano leve e reduz a velocidade dos invasores no trecho.',
    damageType: 'control',
    auraColor: 0x36c2b4,
    cssColor: '#36c2b4',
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
    name: 'Canhão / Foguetão',
    shortName: 'Canhão',
    shortcut: '4',
    icon: '🚀',
    description: 'Dano massivo e perfurante contra blindados e chefes.',
    damageType: 'pierce',
    auraColor: 0xb44cff,
    cssColor: '#b44cff',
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
    name: 'Carabina de Luneta',
    shortName: 'Luneta',
    shortcut: '5',
    icon: '🔭',
    description: 'Tiro lento de alcance enorme e crítico alto contra alvos valiosos.',
    damageType: 'ballistic',
    auraColor: 0x4da3ff,
    cssColor: '#4da3ff',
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
    name: 'Cisterna do Beato',
    shortName: 'Cisterna',
    shortcut: '6',
    icon: '💧',
    description: 'Jatos de água em área que encharcam e desaceleram o bando inteiro.',
    damageType: 'control',
    auraColor: 0x2ec4b6,
    cssColor: '#2ec4b6',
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
});

export const TOWER_LIST = Object.freeze([
  TOWER_DEFS.volante,
  TOWER_DEFS.bacamarte,
  TOWER_DEFS.lacador,
  TOWER_DEFS.canhao,
  TOWER_DEFS.luneta,
  TOWER_DEFS.cisterna,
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
  }

  // Aplica Patentes de Sobrecarga (★1..★5) para acompanhar níveis 30–100
  if (overchargeRank > 0) {
    const ocDmg = Math.pow(1.24, overchargeRank);
    damage *= ocDmg;
    range *= 1 + overchargeRank * 0.025;
    fireRate *= 1 + overchargeRank * 0.04;
    if (burnDps > 0) burnDps *= ocDmg;
    if (bleedDps > 0) bleedDps *= ocDmg;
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
  };
}

export class Tower {
  constructor({ typeId, cell }) {
    const def = TOWER_DEFS[typeId];
    if (!def) throw new Error(`Tipo de torre inválido: ${typeId}`);

    this.id = _nextTowerId++;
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

  _rebuildVisual() {
    while (this.mesh.children.length > 0) {
      this.mesh.remove(this.mesh.children[0]);
    }

    const tier = this.level;
    const scaleBoost = 1 + (tier - 1) * 0.055 + this.overchargeRank * 0.018;

    // Aura luminosa colorida no chão (assinatura estilo Kingdom Rush!)
    const aura = createTowerAura(this.def.auraColor, 1.18 + tier * 0.07);
    this.mesh.add(aura);
    this._aura = aura;

    const structure = new THREE.Group();
    structure.scale.setScalar(scaleBoost);
    this.mesh.add(structure);

    // Texturas artesanais pintadas à mão por arquétipo e evolução
    const stoneHexes = {
      volante: ['#bba689', '#a58f71', '#8e775c', '#7a634b'],
      bacamarte: ['#9b8b7c', '#857569', '#6e6058', '#574c48'],
      lacador: ['#9ea9a0', '#82958b', '#668178', '#506f69'],
      canhao: ['#7c7384', '#665d70', '#51495c', '#40364c'],
      luneta: ['#8fa3b8', '#758ca3', '#5d748c', '#475d73'],
      cisterna: ['#8fb8ad', '#749c90', '#5b8276', '#46685e'],
    };
    const stoneHex = (stoneHexes[this.typeId] || stoneHexes.volante)[Math.min(3, tier - 1)];
    const stoneTex = getStoneMasonryTexture(stoneHex);
    const woodTex = getWoodPlanksTexture('#8f5732');

    // Pedestal largo na base
    const plinth = createCartoonMesh(new THREE.CylinderGeometry(0.84, 0.94, 0.24, 8), 0xffffff, {
      thickness: 0.045,
      map: stoneTex,
    });
    plinth.position.y = 0.12;
    structure.add(plinth);

    // Corpo principal de alvenaria texturizada
    const bodyHeight = 0.68 + (tier >= 2 ? 0.14 : 0);
    const base = createCartoonMesh(
      new THREE.CylinderGeometry(0.68, 0.78, bodyHeight, 8),
      0xffffff,
      {
        thickness: 0.05,
        map: stoneTex,
      }
    );
    base.position.y = 0.22 + bodyHeight / 2;
    structure.add(base);

    const topY = 0.24 + bodyHeight;

    // Parapeito de madeira / ferro com AMEIAS recortadas reais (estilo castelo/bastilha)
    const rim = createCartoonMesh(new THREE.CylinderGeometry(0.76, 0.7, 0.14, 8), 0xffffff, {
      thickness: 0.036,
      map: tier >= 3 ? stoneTex : woodTex,
    });
    rim.position.y = topY + 0.05;
    structure.add(rim);

    const merlonCount = tier >= 3 ? 8 : 6;
    for (let i = 0; i < merlonCount; i++) {
      const ang = (i / merlonCount) * Math.PI * 2;
      const merlon = createCartoonMesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), 0xffffff, {
        thickness: 0.028,
        map: stoneTex,
      });
      merlon.position.set(Math.cos(ang) * 0.67, topY + 0.2, Math.sin(ang) * 0.67);
      merlon.rotation.y = -ang + Math.PI / 2;
      structure.add(merlon);
    }

    // Brasão/escudo frontal da torre com cor do arquétipo
    const shieldBack = createCartoonMesh(new THREE.BoxGeometry(0.38, 0.42, 0.12), 0xffffff, {
      thickness: 0.026,
      map: woodTex,
    });
    shieldBack.position.set(0, 0.56, 0.76);
    structure.add(shieldBack);

    const shieldGem = createCartoonMesh(new THREE.OctahedronGeometry(0.11, 0), this.def.auraColor, {
      thickness: 0.018,
      emissive: this.def.auraColor,
      emissiveIntensity: 0.45,
    });
    shieldGem.position.set(0, 0.56, 0.83);
    structure.add(shieldGem);

    // --- Detalhes de acabamento (issue #81): porta, janelas, estandarte ---
    // Porta de madeira com verga de pedra na frente da torre.
    const door = createCartoonMesh(
      cachedTowerGeom('tower_door', () => new THREE.BoxGeometry(0.34, 0.52, 0.08)),
      0xffffff,
      { thickness: 0.024, map: woodTex }
    );
    door.position.set(0, 0.36, 0.74);
    structure.add(door);
    const lintel = createCartoonMesh(
      cachedTowerGeom('tower_lintel', () => new THREE.BoxGeometry(0.46, 0.1, 0.12)),
      0xffffff,
      { thickness: 0.022, map: stoneTex }
    );
    lintel.position.set(0, 0.66, 0.74);
    structure.add(lintel);
    const doorKnob = createCartoonMesh(
      cachedTowerGeom('tower_knob', () => new THREE.SphereGeometry(0.045, 7, 5)),
      0xd8a33a,
      { thickness: 0.012 }
    );
    doorKnob.position.set(0.11, 0.36, 0.8);
    structure.add(doorKnob);

    // Janelinhas acesas dos lados a partir do nível 2 (torre habitada!).
    if (tier >= 2) {
      for (const side of [-1, 1]) {
        const winFrame = createCartoonMesh(
          cachedTowerGeom('tower_window_frame', () => new THREE.BoxGeometry(0.2, 0.28, 0.07)),
          0x4c403a,
          { thickness: 0.02 }
        );
        winFrame.position.set(side * 0.66, 0.62, 0.28);
        winFrame.rotation.y = side * 0.65;
        structure.add(winFrame);
        const winGlow = createCartoonMesh(
          cachedTowerGeom('tower_window_glow', () => new THREE.BoxGeometry(0.13, 0.2, 0.05)),
          0xffd98a,
          { thickness: 0, emissive: 0xffb84d, emissiveIntensity: 0.85 }
        );
        winGlow.position.set(side * 0.69, 0.62, 0.3);
        winGlow.rotation.y = side * 0.65;
        structure.add(winGlow);
      }
    }

    // Estandarte com a cor da torre tremulando no topo (maior ao evoluir;
    // especialização ganha ponteira dourada e flâmula extra).
    const poleHeight = 0.95 + tier * 0.12;
    const bannerPole = createCartoonMesh(
      cachedTowerGeom('tower_banner_pole', () => new THREE.CylinderGeometry(0.032, 0.04, 1.45, 6)),
      0x5a341b,
      { thickness: 0.016 }
    );
    bannerPole.scale.y = poleHeight / 1.45;
    bannerPole.position.set(-0.58, topY + poleHeight / 2, -0.42);
    structure.add(bannerPole);
    const finial = createCartoonMesh(
      cachedTowerGeom('tower_finial', () => new THREE.OctahedronGeometry(0.075, 0)),
      tier >= 4 ? 0xffd54f : this.def.auraColor,
      {
        thickness: 0.014,
        emissive: tier >= 4 ? 0xffb300 : this.def.auraColor,
        emissiveIntensity: 0.5,
      }
    );
    finial.position.set(-0.58, topY + poleHeight + 0.06, -0.42);
    structure.add(finial);
    const banner = createCartoonMesh(
      cachedTowerGeom('tower_banner', () => new THREE.BoxGeometry(0.52, 0.34, 0.045)),
      this.def.auraColor,
      { thickness: 0.02 }
    );
    banner.position.set(-0.58 + 0.28, topY + poleHeight - 0.22, -0.42);
    structure.add(banner);
    this._bannerFlag = banner;
    const bannerStar = createCartoonMesh(
      cachedTowerGeom('tower_banner_star', () => new THREE.OctahedronGeometry(0.09, 0)),
      0xfff3b0,
      { thickness: 0.012, emissive: 0xd49b1a, emissiveIntensity: 0.35 }
    );
    bannerStar.position.set(-0.58 + 0.28, topY + poleHeight - 0.22, -0.38);
    structure.add(bannerStar);
    if (tier >= 4) {
      const pennant = createCartoonMesh(
        cachedTowerGeom('tower_pennant', () => new THREE.ConeGeometry(0.11, 0.44, 5)),
        0xffd54f,
        { thickness: 0.016 }
      );
      pennant.rotation.z = -Math.PI / 2;
      pennant.position.set(-0.58 + 0.24, topY + poleHeight - 0.48, -0.42);
      structure.add(pennant);
    }

    // Lanternas acesas nos cantos do parapeito a partir do nível 3.
    if (tier >= 3) {
      for (const side of [-1, 1]) {
        const lampPost = createCartoonMesh(
          cachedTowerGeom(
            'tower_lamp_post',
            () => new THREE.CylinderGeometry(0.028, 0.028, 0.34, 6)
          ),
          0x3a2c20,
          { thickness: 0.014 }
        );
        lampPost.position.set(side * 0.62, topY + 0.28, 0.42);
        structure.add(lampPost);
        const lamp = createCartoonMesh(
          cachedTowerGeom('tower_lamp', () => new THREE.OctahedronGeometry(0.1, 0)),
          0xffc46b,
          { thickness: 0.016, emissive: 0xff9d2e, emissiveIntensity: 0.95 }
        );
        lamp.position.set(side * 0.62, topY + 0.5, 0.42);
        structure.add(lamp);
      }
    }

    // Pips de evolução sob o brasão: uma geminha por nível da torre.
    for (let i = 0; i < tier; i++) {
      const pip = createCartoonMesh(
        cachedTowerGeom('tower_pip', () => new THREE.OctahedronGeometry(0.05, 0)),
        tier >= 4 ? 0xffd54f : 0xfff3b0,
        { thickness: 0.01, emissive: 0xd49b1a, emissiveIntensity: 0.4 }
      );
      pip.position.set((i - (tier - 1) / 2) * 0.14, 0.3, 0.82);
      structure.add(pip);
    }

    // Detalhes de evolução Nível 2 e 3 nos pés da torre (barris de pólvora, sacos de areia, contrafortes)
    if (tier >= 2) {
      for (const side of [-1, 1]) {
        const propColor =
          this.typeId === 'bacamarte'
            ? 0x6e3b1f
            : this.typeId === 'lacador' || this.typeId === 'cisterna'
              ? 0x4f9134
              : 0x9b8768;
        const prop = createCartoonMesh(
          this.typeId === 'bacamarte'
            ? new THREE.CylinderGeometry(0.16, 0.16, 0.34, 8)
            : new THREE.BoxGeometry(0.28, 0.22, 0.24),
          propColor,
          { thickness: 0.028 }
        );
        prop.position.set(side * 0.76, 0.2, 0.32);
        structure.add(prop);
      }
    }
    if (tier >= 3) {
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const buttress = createCartoonMesh(new THREE.BoxGeometry(0.24, 0.62, 0.24), 0x4c403a, {
          thickness: 0.03,
        });
        buttress.position.set(Math.cos(ang) * 0.75, 0.34, Math.sin(ang) * 0.75);
        structure.add(buttress);
      }
    }

    // Torreta rotativa rica e animada por arquétipo
    const turret = new THREE.Group();
    turret.position.y = topY + 0.16;
    this._turretBaseY = turret.position.y;
    structure.add(turret);
    this._turret = turret;
    this._floatingCrystal = null;
    this._lassoRing = null;

    if (this.typeId === 'volante') {
      // Defensor Volante detalhado com rosto, gibão, chapéu de couro meia-lua e carabina longa
      const coat = createCartoonMesh(new THREE.CylinderGeometry(0.22, 0.28, 0.36, 8), 0x8f5b32, {
        thickness: 0.034,
      });
      coat.position.y = 0.2;
      turret.add(coat);

      const scarf = createCartoonMesh(
        new THREE.TorusGeometry(0.2, 0.055, 6, 9),
        tier >= 4 ? 0xf5b942 : 0xd93c2a,
        {
          thickness: 0.02,
        }
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.38;
      turret.add(scarf);

      const head = createCartoonMesh(new THREE.SphereGeometry(0.22, 10, 8), 0xffffff, {
        thickness: 0.034,
        map: getFaceTexture('volante'),
      });
      head.position.y = 0.54;
      turret.add(head);

      const hatBrim = createCartoonMesh(
        new THREE.CylinderGeometry(0.38, 0.4, 0.06, 10),
        tier >= 4 ? 0xa82820 : 0x734220,
        {
          thickness: 0.03,
        }
      );
      hatBrim.position.y = 0.72;
      turret.add(hatBrim);

      const hatTop = createCartoonMesh(
        new THREE.ConeGeometry(0.24, 0.24, 8),
        tier >= 4 ? 0xc63628 : 0x7d4924,
        {
          thickness: 0.03,
        }
      );
      hatTop.position.y = 0.84;
      turret.add(hatTop);

      // Carabina com coronha de madeira e cano longo de aço
      const stock = createCartoonMesh(new THREE.BoxGeometry(0.1, 0.12, 0.48), 0xffffff, {
        thickness: 0.022,
        map: woodTex,
      });
      stock.position.set(0.24, 0.36, 0.22);
      turret.add(stock);

      const barrel = createCartoonMesh(
        new THREE.CylinderGeometry(0.042, 0.048, 0.68 + (tier >= 3 ? 0.22 : 0), 7),
        0x302d2c,
        { thickness: 0.02 }
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0.24, 0.38, 0.66);
      turret.add(barrel);
    } else if (this.typeId === 'bacamarte') {
      // Morteiro / Bacamarte pesado com aros de latão e pavio aceso
      const mount = createCartoonMesh(new THREE.BoxGeometry(0.62, 0.24, 0.56), 0xffffff, {
        thickness: 0.032,
        map: woodTex,
      });
      mount.position.y = 0.14;
      turret.add(mount);

      const barrel = createCartoonMesh(
        new THREE.CylinderGeometry(0.36, 0.46, 0.72 + (tier >= 3 ? 0.14 : 0), 10),
        0x363132,
        { thickness: 0.046 }
      );
      barrel.position.set(0, 0.44, 0.06);
      barrel.rotation.x = 0.26;
      turret.add(barrel);

      const brassBand = createCartoonMesh(new THREE.TorusGeometry(0.41, 0.05, 6, 12), 0xd8a33a, {
        thickness: 0.02,
      });
      brassBand.rotation.x = Math.PI / 2 + 0.26;
      brassBand.position.set(0, 0.52, 0.08);
      turret.add(brassBand);

      const muzzle = createCartoonMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 10), 0xff6233, {
        thickness: 0,
        emissive: 0xff4518,
        emissiveIntensity: 0.75,
      });
      muzzle.position.set(0, 0.78, 0.16);
      muzzle.rotation.x = 0.26;
      turret.add(muzzle);
    } else if (this.typeId === 'lacador') {
      // Totem de Mandacaru + Laço de Corda Giratório + Cristal Ciano (homenagem à torre azul da referência)
      const cactusCore = createCartoonMesh(
        new THREE.CylinderGeometry(0.22, 0.28, 0.42, 8),
        0x4c9134,
        {
          thickness: 0.032,
        }
      );
      cactusCore.position.y = 0.22;
      turret.add(cactusCore);

      const lasso = createCartoonMesh(new THREE.TorusGeometry(0.5, 0.065, 6, 14), 0xe0c48b, {
        thickness: 0.024,
      });
      lasso.rotation.x = Math.PI / 2 - 0.18;
      lasso.position.y = 0.48;
      turret.add(lasso);
      this._lassoRing = lasso;

      const crystal = createCartoonMesh(
        new THREE.OctahedronGeometry(0.36 + (tier >= 3 ? 0.08 : 0), 0),
        0x5be3d4,
        { thickness: 0.04, emissive: 0x26b5a5, emissiveIntensity: 0.45 }
      );
      crystal.scale.set(0.84, 1.32, 0.84);
      crystal.position.y = 0.72;
      turret.add(crystal);
      this._floatingCrystal = crystal;
    } else if (this.typeId === 'luneta') {
      // Mirante alto com carabina longa de luneta e defensor de chapéu claro
      const post = createCartoonMesh(new THREE.CylinderGeometry(0.16, 0.22, 0.62, 8), 0xffffff, {
        thickness: 0.03,
        map: woodTex,
      });
      post.position.y = 0.3;
      turret.add(post);

      const coat = createCartoonMesh(new THREE.CylinderGeometry(0.2, 0.26, 0.34, 8), 0x35506b, {
        thickness: 0.032,
      });
      coat.position.y = 0.72;
      turret.add(coat);

      const head = createCartoonMesh(new THREE.SphereGeometry(0.2, 10, 8), 0xffffff, {
        thickness: 0.032,
        map: getFaceTexture('volante'),
      });
      head.position.y = 1.04;
      turret.add(head);

      const hat = createCartoonMesh(new THREE.CylinderGeometry(0.36, 0.38, 0.06, 10), 0xd9c28f, {
        thickness: 0.028,
      });
      hat.position.y = 1.2;
      turret.add(hat);

      const barrel = createCartoonMesh(
        new THREE.CylinderGeometry(0.035, 0.045, 1.15 + (tier >= 3 ? 0.25 : 0), 7),
        0x23272c,
        { thickness: 0.018 }
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0.22, 0.9, 0.55);
      turret.add(barrel);

      const scope = createCartoonMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8), 0x4da3ff, {
        thickness: 0.02,
        emissive: 0x1d6fd1,
        emissiveIntensity: 0.5,
      });
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0.22, 1.02, 0.42);
      turret.add(scope);
    } else if (this.typeId === 'cisterna') {
      // Cisterna de pedra com água brilhante e balde giratório
      const tank = createCartoonMesh(new THREE.CylinderGeometry(0.58, 0.5, 0.52, 10), 0xffffff, {
        thickness: 0.04,
        map: stoneTex,
      });
      tank.position.y = 0.28;
      turret.add(tank);

      const water = createCartoonMesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 12), 0x35b6e8, {
        thickness: 0.02,
        emissive: 0x0e7fb8,
        emissiveIntensity: 0.55,
      });
      water.position.y = 0.56;
      turret.add(water);

      const frame = createCartoonMesh(new THREE.BoxGeometry(0.1, 0.78, 0.1), 0xffffff, {
        thickness: 0.024,
        map: woodTex,
      });
      frame.position.set(-0.42, 0.72, 0);
      turret.add(frame);
      const frame2 = frame.clone();
      frame2.position.x = 0.42;
      turret.add(frame2);

      const bucket = createCartoonMesh(new THREE.CylinderGeometry(0.2, 0.15, 0.28, 8), 0x8f5732, {
        thickness: 0.028,
      });
      bucket.position.set(0, 0.92, 0.18);
      turret.add(bucket);
      this._lassoRing = bucket;

      const drop = createCartoonMesh(new THREE.OctahedronGeometry(0.24, 0), 0x5be3d4, {
        thickness: 0.03,
        emissive: 0x149e8f,
        emissiveIntensity: 0.6,
      });
      drop.scale.set(0.8, 1.35, 0.8);
      drop.position.y = 1.28;
      turret.add(drop);
      this._floatingCrystal = drop;
    } else {
      // Canhão do Sertão / Foguetão de Cordel com carretão blindado e anéis de bronze
      const cradle = createCartoonMesh(new THREE.BoxGeometry(0.64, 0.34, 0.68), 0x4b4256, {
        thickness: 0.036,
      });
      cradle.position.y = 0.2;
      turret.add(cradle);

      const cannon = createCartoonMesh(
        new THREE.CylinderGeometry(0.22, 0.32, 1.08 + (tier >= 3 ? 0.24 : 0), 10),
        0x2e2936,
        { thickness: 0.044 }
      );
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(0, 0.45, 0.34);
      turret.add(cannon);

      const ring = createCartoonMesh(new THREE.TorusGeometry(0.26, 0.045, 6, 12), 0xd9a441, {
        thickness: 0.02,
      });
      ring.position.set(0, 0.45, 0.76);
      turret.add(ring);

      const gem = createCartoonMesh(new THREE.OctahedronGeometry(0.24, 0), 0xd966ff, {
        thickness: 0.03,
        emissive: 0xb44cff,
        emissiveIntensity: 0.6,
      });
      gem.position.set(0, 0.78, -0.06);
      turret.add(gem);
      this._floatingCrystal = gem;
    }

    // --- Detalhes temáticos por torre no topo (issue #81) ---
    if (this.typeId === 'volante') {
      // Cartucheira cruzada e estrela dourada no chapéu do defensor.
      const bandolier = createCartoonMesh(
        cachedTowerGeom('volante_bandolier', () => new THREE.TorusGeometry(0.26, 0.05, 6, 12)),
        0xcf9b3e,
        { thickness: 0.018 }
      );
      bandolier.rotation.set(Math.PI / 2.4, 0, 0.6);
      bandolier.position.y = 0.26;
      turret.add(bandolier);
      const hatStar = createCartoonMesh(
        cachedTowerGeom('volante_hat_star', () => new THREE.OctahedronGeometry(0.06, 0)),
        0xf7cf47,
        { thickness: 0.012, emissive: 0xd49b1a, emissiveIntensity: 0.4 }
      );
      hatStar.position.set(0, 0.78, 0.34);
      turret.add(hatStar);
    } else if (this.typeId === 'bacamarte') {
      // Pilha de balas de canhão e barril de pólvora ao lado do morteiro.
      for (const [bx, by, bz] of [
        [0.44, 0.1, 0.3],
        [0.44, 0.1, 0.05],
        [0.44, 0.28, 0.18],
      ]) {
        const ball = createCartoonMesh(
          cachedTowerGeom('bacamarte_ball', () => new THREE.SphereGeometry(0.11, 9, 7)),
          0x2c2c30,
          { thickness: 0.02 }
        );
        ball.position.set(bx, by, bz);
        turret.add(ball);
      }
      const keg = createCartoonMesh(
        cachedTowerGeom('bacamarte_keg', () => new THREE.CylinderGeometry(0.15, 0.17, 0.32, 9)),
        0xffffff,
        { thickness: 0.026, map: woodTex }
      );
      keg.position.set(-0.46, 0.16, 0.24);
      turret.add(keg);
      const kegBand = createCartoonMesh(
        cachedTowerGeom('bacamarte_keg_band', () => new THREE.TorusGeometry(0.165, 0.028, 6, 12)),
        0x363132,
        { thickness: 0.014 }
      );
      kegBand.rotation.x = Math.PI / 2;
      kegBand.position.set(-0.46, 0.24, 0.24);
      turret.add(kegBand);
    } else if (this.typeId === 'lacador') {
      // Braços de mandacaru com flores rosas do sertão.
      for (const side of [-1, 1]) {
        const arm = createCartoonMesh(
          cachedTowerGeom('lacador_arm', () => new THREE.CapsuleGeometry(0.09, 0.3, 4, 7)),
          0x4c9134,
          { thickness: 0.026 }
        );
        arm.position.set(side * 0.34, 0.42, 0);
        arm.rotation.z = side * -0.5;
        turret.add(arm);
        const flower = createCartoonMesh(
          cachedTowerGeom('lacador_flower', () => new THREE.OctahedronGeometry(0.085, 0)),
          0xff7fa5,
          { thickness: 0.016, emissive: 0xd14d7c, emissiveIntensity: 0.35 }
        );
        flower.position.set(side * 0.46, 0.62, 0);
        turret.add(flower);
      }
      const ropeCoil = createCartoonMesh(
        cachedTowerGeom('lacador_coil', () => new THREE.TorusGeometry(0.2, 0.055, 6, 12)),
        0xe0c48b,
        { thickness: 0.02 }
      );
      ropeCoil.rotation.x = Math.PI / 2;
      ropeCoil.position.set(0.42, 0.08, 0.34);
      turret.add(ropeCoil);
    } else if (this.typeId === 'canhao') {
      // Rodas do carretão e aletas do foguetão.
      for (const side of [-1, 1]) {
        const wheel = createCartoonMesh(
          cachedTowerGeom('canhao_wheel', () => new THREE.TorusGeometry(0.24, 0.06, 7, 14)),
          0x6b3d1e,
          { thickness: 0.024 }
        );
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(side * 0.4, 0.24, -0.08);
        turret.add(wheel);
        const fin = createCartoonMesh(
          cachedTowerGeom('canhao_fin', () => new THREE.BoxGeometry(0.05, 0.3, 0.34)),
          0xb44cff,
          { thickness: 0.018, emissive: 0x7a2fd1, emissiveIntensity: 0.3 }
        );
        fin.position.set(side * 0.2, 0.45, -0.28);
        fin.rotation.z = side * 0.35;
        turret.add(fin);
      }
    } else if (this.typeId === 'luneta') {
      // Tripé do mirante, brilho da lente e flâmula de vento.
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.5;
        const leg = createCartoonMesh(
          cachedTowerGeom('luneta_leg', () => new THREE.CylinderGeometry(0.035, 0.045, 0.72, 6)),
          0x5a341b,
          { thickness: 0.018 }
        );
        leg.position.set(Math.cos(ang) * 0.24, 0.3, Math.sin(ang) * 0.24);
        leg.rotation.set(Math.sin(ang) * 0.42, 0, -Math.cos(ang) * 0.42);
        turret.add(leg);
      }
      const lens = createCartoonMesh(
        cachedTowerGeom('luneta_lens', () => new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10)),
        0xbfe3ff,
        { thickness: 0, emissive: 0x4da3ff, emissiveIntensity: 1.0 }
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0.22, 1.02, 0.58);
      turret.add(lens);
    } else if (this.typeId === 'cisterna') {
      // Arco de água translúcido, ondulação na superfície e potes de barro.
      const arc = new THREE.Mesh(
        cachedTowerGeom(
          'cisterna_arc',
          () => new THREE.TorusGeometry(0.52, 0.045, 7, 18, Math.PI * 0.85)
        ),
        new THREE.MeshBasicMaterial({ color: 0x7fd4f2, transparent: true, opacity: 0.75 })
      );
      arc.position.set(0, 0.72, 0.1);
      arc.rotation.z = 0.25;
      turret.add(arc);
      const ripple = createCartoonMesh(
        cachedTowerGeom('cisterna_ripple', () => new THREE.TorusGeometry(0.3, 0.025, 6, 18)),
        0xbfefff,
        { thickness: 0, emissive: 0x35b6e8, emissiveIntensity: 0.6 }
      );
      ripple.rotation.x = Math.PI / 2;
      ripple.position.y = 0.62;
      turret.add(ripple);
      for (const side of [-1, 1]) {
        const pot = createCartoonMesh(
          cachedTowerGeom('cisterna_pot', () => new THREE.SphereGeometry(0.15, 9, 7)),
          0xb85c33,
          { thickness: 0.024 }
        );
        pot.scale.set(1, 1.15, 1);
        pot.position.set(side * 0.52, 0.14, 0.36);
        turret.add(pot);
      }
    }

    // Coroa dourada de Patente de Sobrecarga (★1..★5)
    if (this.overchargeRank > 0) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.64, 0.055, 6, 18),
        getToonMaterial(0xffd54f, { emissive: 0xffb300, emissiveIntensity: 0.7 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = topY + 1.08;
      structure.add(halo);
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
        (this.typeId === 'lacador' ? 0.72 : this.typeId === 'cisterna' ? 1.28 : 0.78) +
        Math.sin(this._animTime * 3.8) * 0.06;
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
      this._bannerFlag.rotation.y = reduced ? 0 : Math.sin(this._animTime * 4.2 + this.z) * 0.24;
    }
    if (this._turret && this._turretBaseY !== undefined) {
      // Defensor/torreta respira de leve (vida ambiente), sem sair do lugar.
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      this._turret.position.y =
        this._turretBaseY + (reduced ? 0 : Math.sin(this._animTime * 2.1 + this.x) * 0.018);
    }
    if (this._recoil > 0 && this._turret) {
      this._recoil = Math.max(0, this._recoil - dt * 6);
      const kick = 1 + this._recoil * 0.14;
      this._turret.scale.set(1 / Math.sqrt(kick), kick, 1 / Math.sqrt(kick));
    } else if (this._turret) {
      this._turret.scale.set(1, 1, 1);
    }
  }
}
