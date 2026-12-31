/**
 * Coop em salas (issue #90): lógica pura compartilhada por cliente,
 * servidor e testes — sem DOM/Three.
 *
 * Desenho fechado com o Ramon: até 10 jogadores logados por sala com
 * código compartilhável, mapa maior renderizado inteiro, vidas da vila
 * pela metade e dificuldade escalando com o número de jogadores.
 *
 * O servidor é a autoridade da sala: valida login, posicionamento,
 * Réis individuais, poderes, ondas, vidas e resultado. Os clientes
 * simulam o combate de forma determinística (mesma seed/mapa/ondas) e
 * aplicam as ações que o servidor aprovou e retransmitiu; abates e
 * vazamentos são reportados com id único do inimigo e deduplicados
 * pelo servidor, que credita Réis ao dono do personagem e desconta
 * vidas uma única vez.
 */

import { PRNG, levelSeed } from '../utils/PRNG.js';
import { POWER_DEFS } from './Powers.js';
import { getCharacterUnlockCreditCost, getCharacterUnlockKillCost } from './CharacterUnlocks.js';
import { generateWavesForLevel } from '../campaign/WaveGenerator.js';
import { generateEndlessWave } from './EndlessMode.js';
import {
  ABILITY_DEFS,
  COOP_EMOTES,
  COOP_PING_KINDS,
  HERO_DEFS,
  coopWeeklyScore,
  heroUnlocked,
  waveEventFor,
  waveEventExtraEnemies,
} from './Expansion.js';
import { ALLOWED_SPEEDS, earlyCallBonus } from './Gameplay.js';

export const COOP_MAX_PLAYERS = 10;
export const COOP_ROOM_TTL_MS = 2 * 60 * 60 * 1000; // sala expira em 2h
export const COOP_IDLE_TTL_MS = 30 * 60 * 1000; // sem atividade: 30min
export const COOP_SOLO_LIVES = 20;
export const COOP_CELL_SIZE = 1.36;
// Centro da célula precisa ficar fora da estrada pintada (raio ~1,22) com
// folga para a base do boneco: abaixo disso ele nasce sobre a trilha.
export const ROAD_PLACEMENT_CLEARANCE = 1.92;

export const COOP_QUICK_CHAT = Object.freeze([
  { id: 'ola', text: '🤠 Bora defender a vila!' },
  { id: 'ajuda', text: '🆘 Preciso de ajuda aqui!' },
  { id: 'onda', text: '🌊 Pode chamar a onda!' },
  { id: 'espera', text: '✋ Espera, tô construindo…' },
  { id: 'chefe', text: '💀 Chefe vindo aí!' },
  { id: 'boi', text: '🐂 Carro de boi na trilha!' },
  { id: 'poder', text: '🧨 Usa um poder!' },
  { id: 'boa', text: '👏 Boa, volante!' },
  { id: 'quase', text: '😬 Quase passou!' },
  { id: 'gg', text: '🏆 GG, bando!' },
]);

/**
 * Catálogo econômico dos personagens para validação no servidor.
 * Espelha TOWER_DEFS (entities/Tower.js importa Three, então o servidor
 * usa esta cópia pura; um teste garante que os valores não divergem).
 */
export const COOP_TOWER_CATALOG = Object.freeze({
  volante: {
    cost: 60,
    upgradeCosts: [75, 125],
    specCost: 220,
    overchargeBaseCost: 240,
    specs: ['eagle_eye', 'rapid_fire'],
  },
  bacamarte: {
    cost: 90,
    upgradeCosts: [105, 165],
    specCost: 270,
    overchargeBaseCost: 280,
    specs: ['wild_powder', 'living_ember'],
  },
  lacador: {
    cost: 70,
    upgradeCosts: [80, 130],
    specCost: 225,
    overchargeBaseCost: 230,
    specs: ['mandacaru_thorn', 'lasso_net'],
  },
  canhao: {
    cost: 125,
    upgradeCosts: [145, 220],
    specCost: 340,
    overchargeBaseCost: 330,
    specs: ['armor_breaker', 'cordel_rocket'],
  },
  luneta: {
    cost: 150,
    upgradeCosts: [165, 245],
    specCost: 360,
    overchargeBaseCost: 350,
    specs: ['deadeye', 'horizon_watch'],
    unlockAchievementId: 'nivel-25',
    unlockCreditCost: getCharacterUnlockCreditCost('luneta'),
    unlockKillCost: getCharacterUnlockKillCost('luneta'),
  },
  cisterna: {
    cost: 110,
    upgradeCosts: [125, 190],
    specCost: 300,
    overchargeBaseCost: 300,
    specs: ['flood', 'deep_well'],
    unlockAchievementId: 'nivel-50',
    unlockCreditCost: getCharacterUnlockCreditCost('cisterna'),
    unlockKillCost: getCharacterUnlockKillCost('cisterna'),
  },
  arrependido: {
    cost: 95,
    upgradeCosts: [110, 170],
    specCost: 280,
    overchargeBaseCost: 290,
    specs: ['gatilho_rapido', 'bala_de_prata'],
    unlockAchievementId: 'nivel-10',
    unlockCreditCost: getCharacterUnlockCreditCost('arrependido'),
    unlockKillCost: getCharacterUnlockKillCost('arrependido'),
  },
  sanfoneiro: {
    cost: 120,
    upgradeCosts: [135, 200],
    specCost: 300,
    overchargeBaseCost: 300,
    specs: ['forro_pesado', 'xote_curandeiro'],
    unlockAchievementId: 'nivel-35',
    unlockCreditCost: getCharacterUnlockCreditCost('sanfoneiro'),
    unlockKillCost: getCharacterUnlockKillCost('sanfoneiro'),
  },
  curandeira: {
    cost: 130,
    upgradeCosts: [145, 215],
    specCost: 320,
    overchargeBaseCost: 320,
    specs: ['reza_forte', 'parteira_do_sertao'],
    unlockAchievementId: 'nivel-65',
    unlockCreditCost: getCharacterUnlockCreditCost('curandeira'),
    unlockKillCost: getCharacterUnlockKillCost('curandeira'),
  },
  lampiao: {
    cost: 450,
    upgradeCosts: [380, 560],
    specCost: 800,
    overchargeBaseCost: 700,
    specs: ['rei_do_sertao', 'bando_inteiro'],
    unlockAchievementId: 'nivel-85',
    unlockCreditCost: getCharacterUnlockCreditCost('lampiao'),
    unlockKillCost: getCharacterUnlockKillCost('lampiao'),
    maxPerMatch: 1,
  },
});

/** Catálogo coop exibível/ordenável pelo custo em Réis, igual ao bando. */
export const COOP_TOWER_LIST = Object.freeze(
  Object.entries(COOP_TOWER_CATALOG)
    .map(([id, def]) => ({ id, ...def }))
    .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id, 'pt-BR'))
);

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem I, L, O, 0, 1

/** Gera código curto compartilhável, ex.: SERTAO-7K2P. */
export function generateRoomCode(random = Math.random) {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  }
  return `SERTAO-${suffix}`;
}

/** Normaliza código digitado/colado; retorna null se inválido. */
export function parseRoomCode(input) {
  const raw = String(input || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  const match = raw.match(/^(?:SERTAO-?)?([A-HJ-KM-NP-Z2-9]{4})$/);
  if (!match) return null;
  return `SERTAO-${match[1]}`;
}

export function coopRoomUrl(origin, code) {
  const base = String(origin || '').replace(/\/$/, '');
  return `${base}/?sala=${encodeURIComponent(code)}`;
}

export function parseCoopRoomParam(search) {
  try {
    const params = new URLSearchParams(String(search || ''));
    return parseRoomCode(params.get('sala'));
  } catch {
    return null;
  }
}

/**
 * Especificação do mapa/dificuldade coop conforme o tamanho do bando.
 * Mapa maior que o solo (22), mais entradas, vidas pela metade.
 */
export function coopMapSpec(playerCount) {
  const players = Math.max(1, Math.min(COOP_MAX_PLAYERS, Math.round(playerCount) || 1));
  const tier = players <= 3 ? 0 : players <= 6 ? 1 : 2;
  const mapSize = [26, 30, 34][tier];
  const grid = [19, 22, 25][tier];
  const entrances = players <= 2 ? 2 : players <= 6 ? 3 : 4;
  return {
    players,
    mapSize,
    gridCols: grid,
    gridRows: grid,
    cellSize: COOP_CELL_SIZE,
    entrances,
    maxLives: Math.ceil(COOP_SOLO_LIVES / 2),
    // Dificuldade maior: HP e quantidade crescem com o bando, mas abaixo
    // do linear para o coop continuar vencível com coordenação.
    hpMultiplier: Number((1 + (players - 1) * 0.55).toFixed(2)),
    countMultiplier: Number((1 + (players - 1) * 0.38).toFixed(2)),
    rewardMultiplier: Number((1 + (players - 1) * 0.12).toFixed(2)),
    extraBosses: players >= 7 ? 2 : players >= 4 ? 1 : 0,
    extraCarts: players >= 7 ? 2 : players >= 4 ? 1 : 0,
  };
}

// Rotas normalizadas [-1..1] convergindo na vila a leste; escaladas pelo
// tamanho do mapa. Entradas: oeste-norte, oeste-sul, norte, sul.
const COOP_ROUTE_TEMPLATES = [
  [
    [-0.98, -0.62],
    [-0.55, -0.6],
    [-0.48, -0.05],
    [-0.2, -0.55],
    [0.22, -0.5],
    [0.3, 0.02],
    [0.9, 0.0],
  ],
  [
    [-0.98, 0.62],
    [-0.55, 0.6],
    [-0.48, 0.05],
    [-0.2, 0.55],
    [0.22, 0.5],
    [0.3, -0.02],
    [0.9, 0.0],
  ],
  [
    [-0.25, -0.98],
    [-0.22, -0.55],
    [0.18, -0.62],
    [0.42, -0.3],
    [0.9, 0.0],
  ],
  [
    [-0.25, 0.98],
    [-0.22, 0.55],
    [0.18, 0.62],
    [0.42, 0.3],
    [0.9, 0.0],
  ],
];

/** Rotas determinísticas do mapa coop para nível + nº de jogadores. */
export function buildCoopRoutes(level, playerCount) {
  const spec = coopMapSpec(playerCount);
  const half = spec.mapSize / 2;
  const prng = new PRNG(levelSeed(Math.max(1, Math.min(120, level)), 90) ^ (spec.players * 7919));
  const flipZ = prng.chance(0.5);
  const routes = COOP_ROUTE_TEMPLATES.slice(0, spec.entrances).map((tpl) =>
    tpl.map(([nx, nz], idx) => {
      const isEdge = idx === 0 || idx === tpl.length - 1;
      const jx = isEdge ? 0 : prng.range(-0.35, 0.35);
      const jz = isEdge ? 0 : prng.range(-0.35, 0.35);
      return {
        x: Number((nx * half + jx).toFixed(2)),
        z: Number((nz * half * (flipZ ? -1 : 1) + jz).toFixed(2)),
      };
    })
  );
  const villagePos = { ...routes[0][routes[0].length - 1] };
  for (const route of routes) route[route.length - 1] = { ...villagePos };
  return { spec, routes, villagePos, spawnPositions: routes.map((r) => ({ ...r[0] })) };
}

function distanceToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/**
 * Amostra a mesma curva Catmull-Rom (tensão 0,42) que o Three desenha e
 * os inimigos seguem. Medir só os segmentos retos entre waypoints deixava
 * células construíveis onde a curva real passa — boneco sobre a estrada.
 * Lógica pura, sem Three, para cliente e servidor decidirem igual.
 */
export function sampleRoutePoints(route, samplesPerSpan = 24) {
  if (!Array.isArray(route) || route.length < 2) return [...(route || [])];
  const tension = 0.42;
  const points = [];
  const at = (i) => {
    if (i < 0) return { x: 2 * route[0].x - route[1].x, z: 2 * route[0].z - route[1].z };
    if (i >= route.length) {
      const last = route[route.length - 1];
      const prev = route[route.length - 2];
      return { x: 2 * last.x - prev.x, z: 2 * last.z - prev.z };
    }
    return route[i];
  };
  for (let span = 0; span < route.length - 1; span++) {
    const p0 = at(span - 1);
    const p1 = at(span);
    const p2 = at(span + 1);
    const p3 = at(span + 2);
    for (let i = 0; i < samplesPerSpan; i++) {
      const t = i / samplesPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const w0 = -tension * t3 + 2 * tension * t2 - tension * t;
      const w1 = (2 - tension) * t3 + (tension - 3) * t2 + 1;
      const w2 = (tension - 2) * t3 + (3 - 2 * tension) * t2 + tension * t;
      const w3 = tension * t3 - tension * t2;
      points.push({
        x: w0 * p0.x + w1 * p1.x + w2 * p2.x + w3 * p3.x,
        z: w0 * p0.z + w1 * p1.z + w2 * p2.z + w3 * p3.z,
      });
    }
  }
  points.push({ ...route[route.length - 1] });
  return points;
}

export function distanceToRoutes(x, z, sampledRoutes) {
  let min = Infinity;
  for (const route of sampledRoutes) {
    for (let i = 0; i < route.length - 1; i++) {
      const d = distanceToSegment(x, z, route[i].x, route[i].z, route[i + 1].x, route[i + 1].z);
      if (d < min) min = d;
    }
  }
  return min;
}

/**
 * Grade de construção pura (mesma regra no cliente e no servidor):
 * borda reservada, distância mínima da trilha, da vila e das entradas.
 */
export function buildPlacementGrid({
  routes,
  villagePos,
  spawnPositions,
  gridCols,
  gridRows,
  cellSize = COOP_CELL_SIZE,
}) {
  const halfW = ((gridCols - 1) * cellSize) / 2;
  const halfH = ((gridRows - 1) * cellSize) / 2;
  const sampledRoutes = (routes || []).map((route) => sampleRoutePoints(route));
  const grid = [];
  for (let r = 0; r < gridRows; r++) {
    const row = [];
    for (let c = 0; c < gridCols; c++) {
      const x = c * cellSize - halfW;
      const z = r * cellSize - halfH;
      let blockedReason = null;
      if (Math.hypot(x - villagePos.x, z - villagePos.z) < 2.35) {
        blockedReason = 'village';
      } else if (spawnPositions.some((sp) => Math.hypot(x - sp.x, z - sp.z) < 1.85)) {
        blockedReason = 'spawn';
      } else if (distanceToRoutes(x, z, sampledRoutes) < ROAD_PLACEMENT_CLEARANCE) {
        blockedReason = 'road';
      } else if (r === 0 || r === gridRows - 1 || c === 0 || c === gridCols - 1) {
        blockedReason = 'border';
      }
      row.push({
        row: r,
        col: c,
        x,
        z,
        buildable: blockedReason === null,
        blockedReason,
        tower: null,
      });
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Escala as ondas da campanha para o coop: mais inimigos, HP maior,
 * recompensa um pouco maior, chefes/bois extras nas ondas pesadas.
 * Não muta as ondas originais.
 */
export function scaleWavesForCoop(waves, playerCount) {
  const spec = coopMapSpec(playerCount);
  return waves.map((wave) => {
    const groups = wave.groups.map((group) => {
      const isBoss = Boolean(group.stats?.isBoss);
      const isCart = group.typeId === 'carro_boi';
      const count = isBoss
        ? group.count
        : Math.max(1, Math.round(group.count * spec.countMultiplier));
      const stats = {
        ...group.stats,
        maxHp: Math.round(group.stats.maxHp * spec.hpMultiplier),
        reward: Math.max(1, Math.round(group.stats.reward * spec.rewardMultiplier)),
      };
      const scaled = { ...group, count, stats, routeMode: 'alternate' };
      if (group.riderStats) {
        scaled.riderStats = {
          ...group.riderStats,
          maxHp: Math.round(group.riderStats.maxHp * spec.hpMultiplier),
          reward: Math.max(1, Math.round(group.riderStats.reward * spec.rewardMultiplier)),
        };
      }
      if (isCart) scaled.count = group.count + spec.extraCarts;
      return scaled;
    });
    if (spec.extraBosses > 0 && (wave.wave === 5 || wave.wave === 10)) {
      const bossGroup = groups.find((g) => g.stats?.isBoss);
      if (bossGroup) bossGroup.count += spec.extraBosses;
    }
    return {
      ...wave,
      groups,
      totalEnemies: groups.reduce((acc, g) => acc + g.count, 0),
      completionBonus: Math.round(wave.completionBonus * spec.rewardMultiplier),
    };
  });
}

/** Créditos permanentes por jogador ao vencer no coop (teto anti-farm). */
export function coopCreditsReward(level, playerCount, stars = 1) {
  const L = Math.max(1, Math.min(120, Math.round(level) || 1));
  const players = Math.max(1, Math.min(COOP_MAX_PLAYERS, Math.round(playerCount) || 1));
  const base = 30 + Math.floor(L * 1.2) + Math.max(0, Math.min(3, stars)) * 12;
  const coopBonus = 1 + (players - 1) * 0.08;
  return Math.min(320, Math.round(base * coopBonus));
}

const err = (error) => ({ ok: false, error });
const ok = (event) => ({ ok: true, event });

/**
 * Sala coop autoritativa (estado em memória no servidor).
 * `hooks` permite ao servidor injetar validações externas:
 * - canUseTower(userId, typeId): personagem liberado na conta?
 * - consumePower(userId, powerId): baixa estoque no banco (async fora daqui;
 *   aqui só registramos cooldown — o servidor valida estoque antes).
 */
export class CoopRoom {
  constructor({
    code,
    host,
    level = 1,
    isPublic = true,
    now = Date.now(),
    startingReisForLevel = () => 185,
    waveBonusFor = () => 0,
  }) {
    this.code = code;
    this.createdAt = now;
    this.lastActivityAt = now;
    this.revision = 0;
    this.level = Math.max(1, Math.min(120, Math.round(level) || 1));
    this.phase = 'waiting'; // waiting | playing | victory | defeat
    this.isPublic = isPublic !== false;
    this.hostId = host.id;
    this.players = new Map(); // id -> {id, username, ready, connected, reis, kills}
    this.towers = new Map(); // towerKey -> {key,typeId,row,col,ownerId,level,specId,overchargeRank,invested}
    this._towerSeq = 0;
    this.wave = 0; // última onda iniciada
    this.activeWaves = new Set();
    this.completedWaves = new Set();
    this.endless = false;
    this.endlessWaves = 0;
    this.speed = 1;
    this.paused = false;
    this.pausedBy = null; // {id, username} de quem pausou (issue #92)
    this.lives = coopMapSpec(1).maxLives;
    this.maxLives = this.lives;
    this.spec = null;
    this.grid = null;
    this._reportedKills = new Set();
    this._reportedLeaks = new Set();
    this._waveEnemyCap = new Map(); // onda -> teto de relatos (anti-cheat)
    this._powerCooldownUntil = new Map();
    this._abilityCooldownUntil = new Map();
    this._socialCooldownUntil = new Map();
    this._rewardGranted = false;
    this.startingReisForLevel = startingReisForLevel;
    this.waveBonusFor = waveBonusFor;
    this.addPlayer(host, now);
  }

  get playerCount() {
    return this.players.size;
  }

  get waveActive() {
    return this.activeWaves.size > 0;
  }

  isExpired(now = Date.now()) {
    return now - this.createdAt > COOP_ROOM_TTL_MS || now - this.lastActivityAt > COOP_IDLE_TTL_MS;
  }

  _touch(now = Date.now()) {
    this.lastActivityAt = now;
    this.revision += 1;
  }

  addPlayer(user, now = Date.now()) {
    const existing = this.players.get(user.id);
    if (existing) {
      existing.connected = true;
      existing.username = user.username;
      this._touch(now);
      return ok({ type: 'player_reconnected', playerId: user.id });
    }
    if (this.phase !== 'waiting') return err('A partida já começou nesta sala.');
    if (this.players.size >= COOP_MAX_PLAYERS) return err('Sala cheia (máximo de 10 jogadores).');
    this.players.set(user.id, {
      id: user.id,
      username: user.username,
      ready: user.id === this.hostId,
      connected: true,
      reis: 0,
      kills: 0,
    });
    this._touch(now);
    return ok({ type: 'player_joined', playerId: user.id, username: user.username });
  }

  removePlayer(userId, now = Date.now()) {
    const player = this.players.get(userId);
    if (!player) return err('Jogador não está na sala.');
    this.players.delete(userId);
    this._touch(now);
    if (this.hostId === userId && this.players.size > 0) {
      this.hostId = this.players.keys().next().value;
      const host = this.players.get(this.hostId);
      if (host) host.ready = true;
    }
    return ok({
      type: 'player_left',
      playerId: userId,
      hostId: this.hostId,
      empty: this.players.size === 0,
    });
  }

  setConnected(userId, connected) {
    const player = this.players.get(userId);
    if (player && player.connected !== Boolean(connected)) {
      player.connected = Boolean(connected);
      this.revision += 1;
    }
  }

  setReady(userId, ready, now = Date.now()) {
    const player = this.players.get(userId);
    if (!player) return err('Jogador não está na sala.');
    if (this.phase !== 'waiting') return err('A partida já começou.');
    player.ready = userId === this.hostId ? true : Boolean(ready);
    this._touch(now);
    return ok({ type: 'player_ready', playerId: userId, ready: player.ready });
  }

  setLevel(userId, level, now = Date.now()) {
    if (userId !== this.hostId) return err('Só o dono da sala escolhe o nível.');
    if (this.phase !== 'waiting') return err('A partida já começou.');
    this.level = Math.max(1, Math.min(120, Math.round(Number(level)) || 1));
    this._touch(now);
    return ok({ type: 'level_changed', level: this.level });
  }

  /** Inicia a partida: trava o bando, mapa maior e vidas pela metade. */
  start(userId, now = Date.now()) {
    if (userId !== this.hostId) return err('Só o dono da sala inicia a partida.');
    if (this.phase !== 'waiting') return err('A partida já começou.');
    if (this.players.size < 1) return err('Sala vazia.');
    const notReady = [...this.players.values()].filter((p) => !p.ready);
    if (notReady.length > 0) {
      return err(`Aguardando pronto de: ${notReady.map((p) => p.username).join(', ')}.`);
    }
    const { spec, routes, villagePos, spawnPositions } = buildCoopRoutes(
      this.level,
      this.players.size
    );
    this.spec = spec;
    this.grid = buildPlacementGrid({
      routes,
      villagePos,
      spawnPositions,
      gridCols: spec.gridCols,
      gridRows: spec.gridRows,
      cellSize: spec.cellSize,
    });
    this.maxLives = spec.maxLives;
    this.lives = spec.maxLives;
    const startingReis = Math.max(0, Math.round(this.startingReisForLevel(this.level)));
    for (const player of this.players.values()) {
      player.reis = startingReis;
      player.kills = 0;
    }
    // Teto de relatos por onda: total escalado + cangaceiros dos bois.
    const scaled = scaleWavesForCoop(
      generateWavesForLevel(this.level, spec.entrances),
      this.players.size
    );
    for (const w of scaled) {
      const carts = w.groups
        .filter((g) => g.typeId === 'carro_boi')
        .reduce((acc, g) => acc + g.count, 0);
      const ev = waveEventFor({ seed: levelSeed(this.level, 0), level: this.level, wave: w.wave });
      this._waveEnemyCap.set(w.wave, w.totalEnemies + carts * 4 + 4 + waveEventExtraEnemies(ev));
    }
    this.phase = 'playing';
    this.wave = 0;
    this.activeWaves = new Set();
    this.completedWaves = new Set();
    this.paused = false;
    this.pausedBy = null;
    this._touch(now);
    return ok({
      type: 'match_started',
      level: this.level,
      players: this.playerCount,
      spec,
      maxLives: this.maxLives,
      startingReis,
    });
  }

  _player(userId) {
    return this.players.get(userId) || null;
  }

  _spend(player, cost) {
    if (player.reis < cost) return false;
    player.reis -= cost;
    return true;
  }

  placeTower(userId, { typeId, row, col } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player) return err('Jogador não está na sala.');
    if (this.phase !== 'playing') return err('A partida não está em andamento.');
    const def = COOP_TOWER_CATALOG[typeId];
    if (!def) return err('Personagem inválido.');
    const cell = this.grid?.[row]?.[col];
    if (!cell || !cell.buildable) return err('Célula inválida para construir.');
    for (const tower of this.towers.values()) {
      if (tower.row === row && tower.col === col)
        return err('Já existe um personagem nesta célula.');
    }
    if (def.maxPerMatch) {
      const count = [...this.towers.values()].filter((t) => t.typeId === typeId).length;
      if (count >= def.maxPerMatch) return err('Este herói é único na partida.');
    }
    if (!this._spend(player, def.cost)) return err('Réis insuficientes.');
    const key = `t${++this._towerSeq}`;
    const tower = {
      key,
      typeId,
      row,
      col,
      ownerId: userId,
      level: 1,
      specId: null,
      overchargeRank: 0,
      invested: def.cost,
      heroId: null,
      targetMode: 'first',
      manualTargetUid: null,
    };
    this.towers.set(key, tower);
    this._touch(now);
    return ok({ type: 'tower_placed', tower: { ...tower }, reis: player.reis, playerId: userId });
  }

  placeHero(userId, { heroId, row, col } = {}, { totalKills = 0 } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player) return err('Jogador não está na sala.');
    if (this.phase !== 'playing') return err('A partida não está em andamento.');
    const hero = HERO_DEFS.find((h) => h.id === heroId);
    if (!hero) return err('Herói inválido.');
    if (!heroUnlocked(hero, totalKills)) return err('Herói ainda bloqueado pelos abates.');
    if ([...this.towers.values()].some((t) => t.ownerId === userId && t.heroId)) {
      return err('Você já colocou seu herói nesta partida.');
    }
    const cell = this.grid?.[row]?.[col];
    if (!cell || !cell.buildable) return err('Célula inválida para construir.');
    for (const tower of this.towers.values()) {
      if (tower.row === row && tower.col === col)
        return err('Já existe um personagem nesta célula.');
    }
    if (!this._spend(player, hero.deployCost)) return err('Réis insuficientes.');
    const key = `t${++this._towerSeq}`;
    const tower = {
      key,
      typeId: hero.typeId,
      heroId: hero.id,
      row,
      col,
      ownerId: userId,
      level: 3,
      specId: null,
      overchargeRank: 0,
      invested: hero.deployCost,
      targetMode: 'first',
      manualTargetUid: null,
    };
    this.towers.set(key, tower);
    this._touch(now);
    return ok({ type: 'hero_placed', tower: { ...tower }, reis: player.reis, playerId: userId });
  }

  setTarget(userId, { key, targetMode, manualTargetUid } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const { tower, error } = this._ownedTower(userId, key);
    if (error) return err(error);
    if (targetMode !== undefined) {
      if (!['first', 'strong', 'close'].includes(targetMode)) return err('Modo de alvo inválido.');
      tower.targetMode = targetMode;
    }
    if (manualTargetUid !== undefined) {
      if (manualTargetUid === null) tower.manualTargetUid = null;
      else {
        const uid = String(manualTargetUid).slice(0, 80);
        const match = uid.match(/^w(\d+)s\d+(r\d+)?$/);
        if (!match || Number(match[1]) < 1 || Number(match[1]) > this.wave) {
          return err('Inimigo da mira manual inválido.');
        }
        tower.manualTargetUid = uid;
      }
    }
    this._touch(now);
    return ok({
      type: 'target_changed',
      key,
      targetMode: tower.targetMode,
      manualTargetUid: tower.manualTargetUid,
      playerId: userId,
      username: player.username,
    });
  }

  _ownedTower(userId, key) {
    const tower = this.towers.get(key);
    if (!tower) return { error: 'Personagem não encontrado.' };
    if (tower.ownerId !== userId) return { error: 'Só o dono mexe neste personagem.' };
    return { tower };
  }

  upgradeTower(userId, { key } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const { tower, error } = this._ownedTower(userId, key);
    if (error) return err(error);
    if (tower.heroId) return err('Herói não evolui.');
    const def = COOP_TOWER_CATALOG[tower.typeId];
    if (tower.level >= 3) return err('Personagem já está no nível máximo padrão.');
    const cost = def.upgradeCosts[tower.level - 1];
    if (!this._spend(player, cost)) return err('Réis insuficientes.');
    tower.level += 1;
    tower.invested += cost;
    this._touch(now);
    return ok({ type: 'tower_upgraded', tower: { ...tower }, reis: player.reis, playerId: userId });
  }

  specializeTower(userId, { key, specId } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const { tower, error } = this._ownedTower(userId, key);
    if (error) return err(error);
    if (tower.heroId) return err('Herói não especializa.');
    const def = COOP_TOWER_CATALOG[tower.typeId];
    if (tower.level !== 3 || tower.specId) return err('Especialização indisponível.');
    if (!def.specs.includes(specId)) return err('Especialização inválida.');
    if (!this._spend(player, def.specCost)) return err('Réis insuficientes.');
    tower.specId = specId;
    tower.level = 4;
    tower.invested += def.specCost;
    this._touch(now);
    return ok({
      type: 'tower_specialized',
      tower: { ...tower },
      reis: player.reis,
      playerId: userId,
    });
  }

  overchargeTower(userId, { key } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const { tower, error } = this._ownedTower(userId, key);
    if (error) return err(error);
    if (tower.heroId) return err('Herói não recebe sobrecarga.');
    const def = COOP_TOWER_CATALOG[tower.typeId];
    if (!tower.specId || tower.overchargeRank >= 5) return err('Sobrecarga indisponível.');
    const cost = Math.round(def.overchargeBaseCost * Math.pow(1.55, tower.overchargeRank));
    if (!this._spend(player, cost)) return err('Réis insuficientes.');
    tower.overchargeRank += 1;
    tower.invested += cost;
    this._touch(now);
    return ok({
      type: 'tower_overcharged',
      tower: { ...tower },
      reis: player.reis,
      playerId: userId,
    });
  }

  sellTower(userId, { key } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const { tower, error } = this._ownedTower(userId, key);
    if (error) return err(error);
    if (tower.heroId) return err('Herói não pode ser vendido.');
    const refund = Math.round(tower.invested * 0.7);
    player.reis += refund;
    this.towers.delete(key);
    this._touch(now);
    return ok({ type: 'tower_sold', key, refund, reis: player.reis, playerId: userId });
  }

  /** Poder: estoque é validado/baixado pelo servidor; aqui cooldown e alvo. */
  usePower(userId, { powerId, x, z } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const def = POWER_DEFS[powerId];
    if (!def) return err('Poder inválido.');
    const cdKey = `${userId}:${powerId}`;
    if ((this._powerCooldownUntil.get(cdKey) || 0) > now) return err('Poder recarregando.');
    let point = null;
    if (def.needsTarget) {
      const half = (this.spec?.mapSize || 26) / 2;
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > half || Math.abs(z) > half) {
        return err('Alvo do poder fora do mapa.');
      }
      point = { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) };
    }
    this._powerCooldownUntil.set(cdKey, now + def.cooldownSec * 1000);
    this._touch(now);
    return ok({ type: 'power_used', powerId, playerId: userId, username: player.username, point });
  }

  startWave(userId, now = Date.now(), { activeEnemies = 0, queuedEnemies = 0 } = {}) {
    if (this.phase !== 'playing') return err('A partida não está em andamento.');
    if (userId !== this.hostId) return err('Só o dono da sala chama a onda.');
    if (this.activeWaves.size >= 2) return err('Já há duas ondas em campo.');
    if (!this.endless && this.wave >= 10) return err('Todas as ondas já foram chamadas.');
    const earlyBonus =
      this.activeWaves.size > 0
        ? earlyCallBonus({
            level: this.level,
            activeEnemies: Math.max(0, Math.min(80, Math.round(Number(activeEnemies)) || 0)),
            queuedEnemies: Math.max(0, Math.min(80, Math.round(Number(queuedEnemies)) || 0)),
          })
        : 0;
    this.wave += 1;
    if (this.endless && !this._waveEnemyCap.has(this.wave)) {
      const w = scaleWavesForCoop(
        [generateEndlessWave(this.level, this.wave - 10, this.spec?.entrances || 2)],
        this.players.size
      )[0];
      const carts = w.groups
        .filter((g) => g.typeId === 'carro_boi')
        .reduce((acc, g) => acc + g.count, 0);
      this._waveEnemyCap.set(this.wave, w.totalEnemies + carts * 4 + 4);
    }
    this.activeWaves.add(this.wave);
    if (earlyBonus > 0) for (const player of this.players.values()) player.reis += earlyBonus;
    this.paused = false;
    this.pausedBy = null;
    this._touch(now);
    return ok({
      type: 'wave_started',
      wave: this.wave,
      endless: this.endless,
      endlessWave: this.endless ? this.wave - 10 : 0,
      waveEvent: this.endless
        ? null
        : waveEventFor({ seed: levelSeed(this.level, 0), level: this.level, wave: this.wave }),
      startedAt: now,
      earlyBonus,
      activeWaves: [...this.activeWaves],
    });
  }

  /**
   * Velocidade é do bando inteiro (issue #92): qualquer jogador muda e
   * o servidor retransmite — ninguém fica em velocidade diferente.
   */
  setSpeed(userId, speed, now = Date.now()) {
    const player = this._player(userId);
    if (!player) return err('Jogador não está na sala.');
    if (!ALLOWED_SPEEDS.includes(speed)) return err('Velocidade inválida.');
    const changed = this.speed !== speed;
    this.speed = speed;
    this._touch(now);
    return ok({
      type: 'speed_changed',
      changed,
      speed,
      playerId: userId,
      username: player.username,
    });
  }

  /**
   * Pausa global (issue #92): qualquer jogador pausa para TODOS e
   * qualquer um retoma. O estado vive no servidor/snapshot, então quem
   * volta de um tab ou reconecta já cai pausado junto com o bando.
   */
  setPaused(userId, paused, now = Date.now()) {
    const player = this._player(userId);
    if (!player) return err('Jogador não está na sala.');
    if (this.phase !== 'playing') return err('A partida não está em andamento.');
    const changed = this.paused !== Boolean(paused);
    this.paused = Boolean(paused);
    this.pausedBy = this.paused ? { id: userId, username: player.username } : null;
    this._touch(now);
    return ok({
      type: 'pause_changed',
      changed,
      paused: this.paused,
      pausedBy: this.pausedBy,
      playerId: userId,
      username: player.username,
    });
  }

  /**
   * Abate reportado por um cliente: deduplicado pelo id do inimigo,
   * Réis vão para o dono do personagem que abateu (ou quem usou o poder).
   * A recompensa é limitada a um teto plausível por inimigo.
   */
  _validEnemyUid(uid) {
    const match = String(uid || '').match(/^w(\d+)s\d+(r\d+)?$/);
    if (!match) return false;
    const wave = Number(match[1]);
    if (wave < 1 || wave > this.wave) return false;
    const cap = this._waveEnemyCap.get(wave) || 0;
    const reported = [...this._reportedKills, ...this._reportedLeaks].filter((u) =>
      u.startsWith(`w${wave}s`)
    ).length;
    return reported < cap;
  }

  reportKill(userId, { enemyUid, ownerId, reward } = {}, now = Date.now()) {
    if (!this._player(userId) || this.phase !== 'playing') return err('Partida inválida.');
    const uid = String(enemyUid || '').slice(0, 80);
    if (!this._validEnemyUid(uid)) return ok({ type: 'kill_duplicate', enemyUid: uid });
    if (!uid || this._reportedKills.has(uid) || this._reportedLeaks.has(uid)) {
      return ok({ type: 'kill_duplicate', enemyUid: uid });
    }
    const owner = this._player(ownerId) || this._player(userId);
    const amount = Math.max(0, Math.min(2000, Math.round(Number(reward) || 0)));
    this._reportedKills.add(uid);
    owner.reis += amount;
    owner.kills += 1;
    this._touch(now);
    return ok({
      type: 'kill_credited',
      enemyUid: uid,
      playerId: owner.id,
      reis: owner.reis,
      amount,
    });
  }

  /** Vazamento: desconta vidas uma única vez por inimigo. */
  reportLeak(userId, { enemyUid, damage } = {}, now = Date.now()) {
    if (!this._player(userId) || this.phase !== 'playing') return err('Partida inválida.');
    const uid = String(enemyUid || '').slice(0, 80);
    if (!this._validEnemyUid(uid) || this._reportedLeaks.has(uid) || this._reportedKills.has(uid)) {
      return ok({ type: 'leak_duplicate', enemyUid: uid, lives: this.lives });
    }
    const dmg = Math.max(1, Math.min(5, Math.round(Number(damage) || 1)));
    this._reportedLeaks.add(uid);
    this.lives = Math.max(0, this.lives - dmg);
    this._touch(now);
    if (this.lives <= 0) {
      this.phase = 'defeat';
      this.activeWaves.clear();
      return ok({
        type: 'match_defeat',
        enemyUid: uid,
        lives: 0,
        wave: this.wave,
        endless: this.endless,
        endlessWaves: this.endlessWaves,
      });
    }
    return ok({ type: 'village_damaged', enemyUid: uid, damage: dmg, lives: this.lives });
  }

  /**
   * Fim de onda reportado: o servidor só aceita a onda corrente e uma
   * única vez; bônus vai para todos e a vitória nasce do estado dele.
   */
  reportWaveComplete(userId, { wave } = {}, now = Date.now()) {
    if (!this._player(userId) || this.phase !== 'playing') return err('Partida inválida.');
    const waveNumber = Math.round(Number(wave));
    if (!this.activeWaves.has(waveNumber)) {
      return ok({ type: 'wave_complete_duplicate', wave: this.wave });
    }
    this.activeWaves.delete(waveNumber);
    this.completedWaves.add(waveNumber);
    const bonus = Math.max(
      0,
      Math.min(100000, Math.round(this.waveBonusFor(this.level, Math.min(10, waveNumber))))
    );
    for (const player of this.players.values()) player.reis += bonus;
    this._touch(now);
    if (this.endless) {
      this.endlessWaves = Math.max(this.endlessWaves, waveNumber - 10);
      return ok({
        type: 'wave_completed',
        wave: waveNumber,
        bonus,
        endless: true,
        endlessWaves: this.endlessWaves,
        lives: this.lives,
        activeWaves: [...this.activeWaves],
      });
    }
    if (this.wave >= 10 && this.activeWaves.size === 0) {
      this.phase = 'victory';
      const stars =
        this.lives >= this.maxLives * 0.9 ? 3 : this.lives >= this.maxLives * 0.5 ? 2 : 1;
      return ok({
        type: 'match_victory',
        wave: this.wave,
        bonus,
        lives: this.lives,
        maxLives: this.maxLives,
        stars,
        creditsEach: coopCreditsReward(this.level, this.playerCount, stars),
        players: this.playerCount,
        kills: [...this.players.values()].reduce((a, p) => a + (p.kills || 0), 0),
        weeklyScore: coopWeeklyScore({
          level: this.level,
          stars,
          players: this.playerCount,
          kills: [...this.players.values()].reduce((a, p) => a + (p.kills || 0), 0),
        }),
      });
    }
    return ok({
      type: 'wave_completed',
      wave: waveNumber,
      bonus,
      lives: this.lives,
      activeWaves: [...this.activeWaves],
    });
  }

  /** Sem limites coop após a vitória (dono decide, bando continua junto). */
  startEndless(userId, now = Date.now()) {
    if (userId !== this.hostId) return err('Só o dono da sala inicia o sem limites.');
    if (this.phase !== 'victory') return err('Vençam o nível antes do sem limites.');
    this.phase = 'playing';
    this.paused = false;
    this.pausedBy = null;
    this.endless = true;
    this.endlessWaves = 0;
    this.activeWaves = new Set();
    this.completedWaves = new Set();
    this._touch(now);
    return ok({ type: 'endless_started', lives: this.lives });
  }

  setPublic(userId, isPublic, now = Date.now()) {
    if (userId !== this.hostId) return err('Só o dono da sala muda a visibilidade.');
    if (this.phase !== 'waiting') return err('A partida já começou.');
    this.isPublic = Boolean(isPublic);
    this._touch(now);
    return ok({ type: 'visibility_changed', isPublic: this.isPublic });
  }
  useAbility(userId, { key } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const { tower, error } = this._ownedTower(userId, key);
    if (error) return err(error);
    const hero = tower.heroId ? HERO_DEFS.find((h) => h.id === tower.heroId) : null;
    const def = hero?.ability || ABILITY_DEFS[tower.typeId];
    if (!def) return err('Habilidade inválida.');
    if ((this._abilityCooldownUntil.get(key) || 0) > now) return err('Habilidade recarregando.');
    this._abilityCooldownUntil.set(key, now + def.cooldownSec * 1000);
    this._touch(now);
    return ok({
      type: 'ability_used',
      key,
      typeId: tower.typeId,
      playerId: userId,
      username: player.username,
      cooldownSec: def.cooldownSec,
    });
  }
  emote(userId, { emoteId } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player) return err('Jogador não está na sala.');
    const def = COOP_EMOTES.find((e) => e.id === emoteId);
    if (!def) return err('Emote inválido.');
    if ((this._socialCooldownUntil.get(userId) || 0) > now)
      return err('Aguarde para mandar outro emote.');
    this._socialCooldownUntil.set(userId, now + 1200);
    this._touch(now);
    return ok({
      type: 'emote',
      playerId: userId,
      username: player.username,
      emoteId: def.id,
      icon: def.icon,
      text: def.text,
      at: now,
    });
  }
  ping(userId, { kind, x, z } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player || this.phase !== 'playing') return err('A partida não está em andamento.');
    const def = COOP_PING_KINDS.find((e) => e.id === kind);
    if (!def) return err('Marcação inválida.');
    const half = (this.spec?.mapSize || 26) / 2;
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > half || Math.abs(z) > half)
      return err('Marcação fora do mapa.');
    if ((this._socialCooldownUntil.get(userId) || 0) > now)
      return err('Aguarde para marcar de novo.');
    this._socialCooldownUntil.set(userId, now + 1200);
    this._touch(now);
    return ok({
      type: 'map_ping',
      playerId: userId,
      username: player.username,
      kind: def.id,
      icon: def.icon,
      text: def.text,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      at: now,
    });
  }

  chat(userId, { phraseId } = {}, now = Date.now()) {
    const player = this._player(userId);
    if (!player) return err('Jogador não está na sala.');
    const phrase = COOP_QUICK_CHAT.find((p) => p.id === phraseId);
    if (!phrase) return err('Frase rápida inválida.');
    this._touch(now);
    return ok({
      type: 'chat',
      playerId: userId,
      username: player.username,
      phraseId: phrase.id,
      text: phrase.text,
      at: now,
    });
  }

  /** Cura da Curandeira reportada só pelo dono dela (teto: vidas máximas). */
  reportHeal(userId, { amount } = {}, now = Date.now()) {
    if (!this._player(userId) || this.phase !== 'playing') return err('Partida inválida.');
    const hasCurandeira = [...this.towers.values()].some(
      (t) => t.typeId === 'curandeira' && t.ownerId === userId
    );
    if (!hasCurandeira) return err('Só quem tem Curandeira em campo reporta cura.');
    const heal = Math.max(0, Math.min(2, Math.round(Number(amount) || 0)));
    if (heal <= 0 || this.lives >= this.maxLives) {
      return ok({ type: 'heal_noop', lives: this.lives });
    }
    this.lives = Math.min(this.maxLives, this.lives + heal);
    this._touch(now);
    return ok({ type: 'village_healed', amount: heal, lives: this.lives });
  }

  /** Marca recompensa como concedida (servidor paga uma vez por sala). */
  claimReward() {
    if (this._rewardGranted || this.phase !== 'victory') return false;
    this._rewardGranted = true;
    return true;
  }

  snapshot(forUserId = null) {
    return {
      code: this.code,
      level: this.level,
      phase: this.phase,
      hostId: this.hostId,
      isHost: forUserId === this.hostId,
      maxPlayers: COOP_MAX_PLAYERS,
      isPublic: this.isPublic,
      players: [...this.players.values()].map((p) => ({ ...p })),
      towers: [...this.towers.values()].map((t) => ({ ...t })),
      wave: this.wave,
      waveActive: this.waveActive,
      activeWaves: [...this.activeWaves],
      endless: this.endless,
      endlessWaves: this.endlessWaves,
      speed: this.speed,
      paused: this.paused,
      pausedBy: this.pausedBy,
      lives: this.lives,
      maxLives: this.maxLives,
      spec: this.spec,
      createdAt: this.createdAt,
      revision: this.revision,
    };
  }
}
