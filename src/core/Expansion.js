/**
 * Expansão Diversão + Coop/Social + Progressão.
 * Lógica pura compartilhada por cliente, servidor e testes.
 */
export const MAX_CAMPAIGN_LEVEL = 120;
export const CHAPTER_TWO_START = 101;

export const ABILITY_DEFS = Object.freeze({
  volante: {
    id: 'volante',
    name: 'Volante em Forma',
    icon: '🤠',
    cooldownSec: 35,
    description: 'Rajadas em todos os inimigos no alcance.',
  },
  bacamarte: {
    id: 'bacamarte',
    name: 'Bacamarte de Festa',
    icon: '💥',
    cooldownSec: 45,
    description: 'Explosão enorme no inimigo mais avançado.',
  },
  lacador: {
    id: 'lacador',
    name: 'Laço de Rodeio',
    icon: '🪢',
    cooldownSec: 40,
    description: 'Imobiliza e desacelera todos no alcance.',
  },
  canhao: {
    id: 'canhao',
    name: 'Salva da Fortaleza',
    icon: '💣',
    cooldownSec: 55,
    description: 'Bombardeia os inimigos mais avançados.',
  },
  luneta: {
    id: 'luneta',
    name: 'Tiro de Misericórdia',
    icon: '🔭',
    cooldownSec: 50,
    description: 'Dano massivo no alvo mais forte.',
  },
  cisterna: {
    id: 'cisterna',
    name: 'Enxurrada do Beato',
    icon: '💧',
    cooldownSec: 45,
    description: 'Água benta causa dano e lentidão em área.',
  },
  arrependido: {
    id: 'arrependido',
    name: 'Fúria do Rebelde',
    icon: '🔫',
    cooldownSec: 40,
    durationSec: 8,
    description: 'Cadência dobrada por alguns segundos.',
  },
  sanfoneiro: {
    id: 'sanfoneiro',
    name: 'Forró Acelerado',
    icon: '🪗',
    cooldownSec: 50,
    durationSec: 8,
    description: 'Acelera todo o bando temporariamente.',
  },
  curandeira: {
    id: 'curandeira',
    name: 'Reza da Curandeira',
    icon: '🌿',
    cooldownSec: 55,
    description: 'Cura a vila e desacelera a horda.',
  },
  lampiao: {
    id: 'lampiao',
    name: 'Chuva do Rei do Cangaço',
    icon: '👑',
    cooldownSec: 75,
    description: 'Chuva de balas em todos os inimigos.',
  },
});
export const ABILITY_LIST = Object.freeze(Object.values(ABILITY_DEFS));

export const WAVE_EVENTS = Object.freeze({
  poeira: {
    id: 'poeira',
    name: 'Poeira na Trilha',
    icon: '🌪️',
    description: 'Alcance do bando reduzido nesta onda.',
    rangeMultiplier: 0.82,
  },
  feira: {
    id: 'feira',
    name: 'Dia de Feira',
    icon: '🪙',
    description: 'A feira rende Réis extras ao chamar a onda.',
    reisBonusPerLevel: 2,
  },
  emboscada: {
    id: 'emboscada',
    name: 'Emboscada do Bando',
    icon: '⚠️',
    description: 'Cangaceiros extras surgem na trilha.',
    extraEnemies: 6,
  },
  chuva_benta: {
    id: 'chuva_benta',
    name: 'Chuva Benta',
    icon: '🌧️',
    description: 'A vila recupera 1 vida e a horda desacelera.',
    heal: 1,
    slowFactor: 0.25,
    slowDuration: 6,
  },
});
const EVENT_IDS = Object.keys(WAVE_EVENTS);
function hash32(n) {
  let x = (Number(n) || 0) >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}
/** Evento determinístico: mesma seed/onda em solo e coop. */
export function waveEventFor({ seed = 1, level = 1, wave = 1 } = {}) {
  const w = Math.round(Number(wave) || 0);
  if (w < 3) return null;
  const h = hash32((seed >>> 0) ^ Math.imul(level, 2654435761) ^ Math.imul(w, 40503));
  if (h % 100 >= 28) return null;
  return WAVE_EVENTS[EVENT_IDS[Math.floor(h / 100) % EVENT_IDS.length]];
}
export function waveEventExtraEnemies(event) {
  return event?.id === 'emboscada' ? event.extraEnemies : 0;
}

const BOSS_NAMES = [
  'Zé do Chapéu',
  'Maria Bonita do Sertão',
  'Corisco Bravo',
  'Dadá da Serra',
  'Volta Seca',
  'Labareda',
  'Mergulhão',
  'Cajazeira',
  'Pinga-Fogo',
  'Serra Pelada',
  'Beija-Flor',
  'Jararaca',
  'Gavião Real',
  'Onça Pintada',
  'Trovão do Cariri',
  'Estrela do Norte',
  'Cobra Coral',
  'Fumaça',
  'Relâmpago',
  'Rei da Caatinga',
];
export function bossProfile({ level = 1, wave = 10, typeId = 'chefe_bando' } = {}) {
  const idx =
    Math.abs(level * 7 + wave * 3 + (typeId === 'chefe_regiao' ? 5 : 0)) % BOSS_NAMES.length;
  return Object.freeze({
    name: BOSS_NAMES[idx],
    title: typeId === 'chefe_regiao' ? 'Chefe de Região' : 'Chefe de Bando',
    phases: Object.freeze([
      { at: 0.66, id: 'furia', name: 'Fúria', speedBonus: 0.18, armorBonus: 0.04 },
      {
        at: 0.33,
        id: 'ultima_resistencia',
        name: 'Última Resistência',
        speedBonus: 0.28,
        armorBonus: 0.08,
        shieldFraction: 0.08,
      },
    ]),
  });
}
export function bossPhaseForHp(profile, hp, maxHp) {
  if (!profile || maxHp <= 0) return null;
  const ratio = hp / maxHp;
  let current = null;
  for (const p of profile.phases) if (ratio <= p.at) current = p;
  return current;
}

/**
 * Heróis escolhidos antes da partida: um padrão liberado e os demais por
 * total histórico grande de abates (não consome o saldo de personagens).
 * Em campo é uma unidade única, colocada manualmente por Réis, já em
 * patamar de nível 3, sem evolução/venda e com habilidade própria.
 * `typeId` reaproveita modelo/arma do personagem correspondente.
 */
const HERO_DEFS_BY_VALUE = [
  {
    id: 'ze_do_rifle',
    name: 'Zé do Rifle',
    shortName: 'Zé',
    icon: '🤠',
    typeId: 'volante',
    unlockKills: 0,
    deployCost: 250,
    cssColor: '#d98a2b',
    description: 'Herói padrão: rifle equilibrado, alcance bom e presença constante.',
    statMultipliers: { damage: 1.35, range: 1.08, fireRate: 1.12 },
    ability: {
      name: 'Rajadas do Zé',
      icon: '🤠',
      cooldownSec: 38,
      multiplier: 1.15,
      description: 'Rajadas em todos os inimigos no alcance.',
    },
  },
  {
    id: 'maria_bonita',
    name: 'Maria Bonita',
    shortName: 'Maria',
    icon: '🔫',
    typeId: 'arrependido',
    unlockKills: 5000,
    deployCost: 350,
    cssColor: '#c23a6b',
    description: 'Dois revólveres e coragem de sobra: cadência altíssima de perto.',
    statMultipliers: { damage: 1.25, range: 1.12, fireRate: 1.28 },
    ability: {
      name: 'Fúria da Maria',
      icon: '🔥',
      cooldownSec: 42,
      multiplier: 1.2,
      description: 'Cadência dobrada por alguns segundos.',
    },
  },
  {
    id: 'corisco',
    name: 'Corisco Bravo',
    shortName: 'Corisco',
    icon: '💥',
    typeId: 'bacamarte',
    unlockKills: 15000,
    deployCost: 450,
    cssColor: '#f0441e',
    description: 'Bacamarte de festa contra grupos: explosão larga e dano pesado.',
    statMultipliers: { damage: 1.45, range: 1.1, fireRate: 1.12, aoeRadius: 1.2 },
    ability: {
      name: 'Trovão do Corisco',
      icon: '⚡',
      cooldownSec: 48,
      multiplier: 1.3,
      description: 'Explosão enorme no inimigo mais avançado.',
    },
  },
  {
    id: 'dada',
    name: 'Dadá da Serra',
    shortName: 'Dadá',
    icon: '🌿',
    typeId: 'curandeira',
    unlockKills: 35000,
    deployCost: 500,
    cssColor: '#3d7a1e',
    description: 'Reza, chá e cuidado: cura a vila enquanto segura a horda.',
    statMultipliers: { damage: 1.6, range: 1.15, fireRate: 1.15, healPerSec: 1.8, aoeRadius: 1.25 },
    ability: {
      name: 'Reza da Dadá',
      icon: '🙏',
      cooldownSec: 52,
      multiplier: 1.25,
      description: 'Cura a vila e desacelera a horda.',
    },
  },
  {
    id: 'volta_seca',
    name: 'Volta Seca',
    shortName: 'Volta',
    icon: '🔭',
    typeId: 'luneta',
    unlockKills: 70000,
    deployCost: 650,
    cssColor: '#2e6ea8',
    description: 'Olho de gavião: alcance enorme e tiro que derruba alvo valioso.',
    statMultipliers: { damage: 1.5, range: 1.18, fireRate: 1.18 },
    ability: {
      name: 'Tiro Sem Volta',
      icon: '🎯',
      cooldownSec: 50,
      multiplier: 1.35,
      description: 'Dano massivo no alvo mais forte.',
    },
  },
  {
    id: 'lampiao_lendario',
    name: 'Lampião Lendário',
    shortName: 'Lampião',
    icon: '👑',
    typeId: 'lampiao',
    unlockKills: 120000,
    deployCost: 900,
    cssColor: '#b8860b',
    description: 'O Rei do Cangaço em pessoa: dano absurdo e chuva de balas.',
    statMultipliers: { damage: 1.35, range: 1.1, fireRate: 1.15 },
    ability: {
      name: 'Chuva do Rei',
      icon: '👑',
      cooldownSec: 70,
      multiplier: 1.3,
      description: 'Chuva de balas em todos os inimigos.',
    },
  },
];
export function compareHeroesByValue(a, b) {
  return (
    a.unlockKills - b.unlockKills ||
    a.deployCost - b.deployCost ||
    a.name.localeCompare(b.name, 'pt-BR')
  );
}
/** Heróis do menor requisito/custo ao maior; o padrão continua primeiro. */
export const HERO_DEFS = Object.freeze([...HERO_DEFS_BY_VALUE].sort(compareHeroesByValue));
export const HERO_IDS = Object.freeze(HERO_DEFS.map((h) => h.id));
export const DEFAULT_HERO_ID = HERO_DEFS[0].id;
export function heroDef(heroId) {
  return HERO_DEFS.find((h) => h.id === heroId) || HERO_DEFS[0];
}
export function heroUnlocked(def, totalKills, freePlay = false) {
  if (!def) return false;
  if (freePlay) return true;
  return Math.max(0, Number(totalKills) || 0) >= def.unlockKills;
}
export function normalizeHeroState(raw, totalKills = null) {
  const knownKills = Number.isFinite(Number(totalKills)) && totalKills !== null;
  const kills = knownKills ? Math.max(0, Math.round(Number(totalKills)) || 0) : null;
  const claimed = new Set(
    Array.isArray(raw?.unlockedIds) ? raw.unlockedIds.filter((id) => HERO_IDS.includes(id)) : []
  );
  const unlockedIds = HERO_DEFS.filter((def) =>
    knownKills ? kills >= def.unlockKills : def.unlockKills === 0 || claimed.has(def.id)
  ).map((def) => def.id);
  const selectedId = unlockedIds.includes(raw?.selectedId) ? raw.selectedId : DEFAULT_HERO_ID;
  return {
    selectedId,
    unlockedIds,
    updatedAt: Math.max(0, Math.min(4102444800000, Number(raw?.updatedAt) || 0)),
  };
}
export function mergeHeroStates(a, b, totalKills = null) {
  const left = normalizeHeroState(a, totalKills);
  const right = normalizeHeroState(b, totalKills);
  const winner = right.updatedAt > left.updatedAt ? right : left;
  return normalizeHeroState(
    {
      selectedId: winner.selectedId,
      unlockedIds: [...new Set([...left.unlockedIds, ...right.unlockedIds])],
      updatedAt: Math.max(left.updatedAt, right.updatedAt),
    },
    totalKills
  );
}

export const TALENTS = Object.freeze([
  {
    id: 'mira_fina',
    branch: 'Combate',
    tier: 1,
    name: 'Mira Fina',
    icon: '🎯',
    cost: 250,
    requires: null,
    description: '+4% de dano do bando.',
    bonus: { damageMultiplier: 1.04 },
  },
  {
    id: 'gatilho_leve',
    branch: 'Combate',
    tier: 2,
    name: 'Gatilho Leve',
    icon: '⚡',
    cost: 500,
    requires: 'mira_fina',
    description: '+5% de cadência.',
    bonus: { fireRateMultiplier: 1.05 },
  },
  {
    id: 'olho_longo',
    branch: 'Combate',
    tier: 3,
    name: 'Olho Longo',
    icon: '🔭',
    cost: 900,
    requires: 'gatilho_leve',
    description: '+5% de alcance.',
    bonus: { rangeMultiplier: 1.05 },
  },
  {
    id: 'bolsa_cheia',
    branch: 'Vila',
    tier: 1,
    name: 'Bolsa Cheia',
    icon: '🪙',
    cost: 250,
    requires: null,
    description: '+40 Réis ao iniciar.',
    bonus: { startingReis: 40 },
  },
  {
    id: 'muralha_viva',
    branch: 'Vila',
    tier: 2,
    name: 'Muralha Viva',
    icon: '🧱',
    cost: 550,
    requires: 'bolsa_cheia',
    description: '+2 vidas da vila no solo.',
    bonus: { bonusLives: 2 },
  },
  {
    id: 'feira_boa',
    branch: 'Vila',
    tier: 3,
    name: 'Feira Boa',
    icon: '🏪',
    cost: 900,
    requires: 'muralha_viva',
    description: 'Venda devolve +10%.',
    bonus: { sellRefundBonus: 0.1 },
  },
  {
    id: 'reza_rapida',
    branch: 'Poderes',
    tier: 1,
    name: 'Reza Rápida',
    icon: '🙏',
    cost: 300,
    requires: null,
    description: 'Poderes e habilidades recarregam 10% mais rápido.',
    bonus: { cooldownMultiplier: 0.9 },
  },
  {
    id: 'polvora_seca',
    branch: 'Poderes',
    tier: 2,
    name: 'Pólvora Seca',
    icon: '🧨',
    cost: 600,
    requires: 'reza_rapida',
    description: '+8% de dano de habilidades.',
    bonus: { abilityDamageMultiplier: 1.08 },
  },
  {
    id: 'bando_lendario',
    branch: 'Poderes',
    tier: 3,
    name: 'Bando Lendário',
    icon: '👑',
    cost: 1200,
    requires: 'polvora_seca',
    description: '+4% dano, +4% cadência e +20 Réis iniciais.',
    bonus: { damageMultiplier: 1.04, fireRateMultiplier: 1.04, startingReis: 20 },
  },
]);
export const TALENT_IDS = Object.freeze(TALENTS.map((t) => t.id));
export function compareTalentsByCost(a, b) {
  return a.cost - b.cost || a.tier - b.tier || a.name.localeCompare(b.name, 'pt-BR');
}
/** Exibição dos talentos por valor, sem alterar pré-requisitos dos ramos. */
export const TALENTS_BY_COST = Object.freeze([...TALENTS].sort(compareTalentsByCost));

export const COSMETICS = Object.freeze([
  {
    id: 'chapeu_couro',
    kind: 'hat',
    name: 'Chapéu de Couro',
    icon: '🤠',
    achievementId: 'primeira-vitoria',
    progressionValue: 1,
    color: 0x8a4e18,
  },
  {
    id: 'chapeu_dourado',
    kind: 'hat',
    name: 'Chapéu Dourado',
    icon: '👑',
    achievementId: 'nivel-50',
    progressionValue: 3,
    color: 0xd49b1a,
  },
  {
    id: 'chapeu_noite',
    kind: 'hat',
    name: 'Chapéu da Noite',
    icon: '🌙',
    achievementId: 'desafio-vitoria',
    progressionValue: 2,
    color: 0x2b2d5c,
  },
  {
    id: 'chapeu_rei',
    kind: 'hat',
    name: 'Chapéu do Rei',
    icon: '⭐',
    achievementId: 'nivel-100',
    progressionValue: 4,
    color: 0x7a1f1f,
  },
  {
    id: 'skin_caatinga',
    kind: 'skin',
    name: 'Gibão da Caatinga',
    icon: '🌵',
    achievementId: 'abates-1000',
    progressionValue: 1,
    color: 0x4e7a2e,
  },
  {
    id: 'skin_festa',
    kind: 'skin',
    name: 'Gibão de Festa',
    icon: '🎉',
    achievementId: 'bando-dez',
    progressionValue: 2,
    color: 0xc23a6b,
  },
  {
    id: 'skin_coop',
    kind: 'skin',
    name: 'Gibão do Bando Coop',
    icon: '👥',
    achievementId: 'coop-vitoria',
    progressionValue: 3,
    color: 0x2e6ea8,
  },
  {
    id: 'skin_lenda',
    kind: 'skin',
    name: 'Gibão Lendário',
    icon: '🏆',
    achievementId: 'estrelas-300',
    progressionValue: 4,
    color: 0x5e2440,
  },
]);
export const COSMETIC_IDS = Object.freeze(COSMETICS.map((c) => c.id));
const COSMETIC_KIND_ORDER = { hat: 0, skin: 1 };
export function compareCosmeticsByValue(a, b) {
  return (
    COSMETIC_KIND_ORDER[a.kind] - COSMETIC_KIND_ORDER[b.kind] ||
    a.progressionValue - b.progressionValue ||
    a.name.localeCompare(b.name, 'pt-BR')
  );
}
/** Chapéus e skins agrupados, cada grupo do desbloqueio mais cedo ao mais raro. */
export const COSMETICS_BY_VALUE = Object.freeze([...COSMETICS].sort(compareCosmeticsByValue));

export function emptyProgressionState() {
  return {
    talents: [],
    cosmetics: { equippedHat: null, equippedSkin: null, updatedAt: 0 },
    heroes: normalizeHeroState(null, 0),
  };
}
export function normalizeProgressionState(raw, achievementsUnlocked = null, totalKills = null) {
  const ownedTalents = new Set(
    Array.isArray(raw?.talents) ? raw.talents.filter((id) => TALENT_IDS.includes(id)) : []
  );
  // Pré-requisitos sempre presentes: talento sem base é descartado.
  for (const t of TALENTS)
    if (ownedTalents.has(t.id) && t.requires && !ownedTalents.has(t.requires))
      ownedTalents.delete(t.id);
  const unlocked =
    achievementsUnlocked && typeof achievementsUnlocked === 'object' ? achievementsUnlocked : null;
  const validCosmetic = (id, kind) => {
    const def = COSMETICS.find((c) => c.id === id && c.kind === kind);
    if (!def) return null;
    if (unlocked && !unlocked[def.achievementId]) return null;
    return def.id;
  };
  return {
    talents: TALENT_IDS.filter((id) => ownedTalents.has(id)),
    cosmetics: {
      equippedHat: validCosmetic(raw?.cosmetics?.equippedHat, 'hat'),
      equippedSkin: validCosmetic(raw?.cosmetics?.equippedSkin, 'skin'),
      // Marca da última escolha equipar/desequipar: sem ela, o merge com a
      // nuvem ressuscitaria um cosmético que o jogador acabou de tirar.
      updatedAt: Math.max(0, Math.min(4102444800000, Number(raw?.cosmetics?.updatedAt) || 0)),
    },
    heroes: normalizeHeroState(raw?.heroes, totalKills),
  };
}
export function mergeProgressionStates(a, b, achievementsUnlocked = null, totalKills = null) {
  const left = normalizeProgressionState(a, achievementsUnlocked, totalKills);
  const right = normalizeProgressionState(b, achievementsUnlocked, totalKills);
  return normalizeProgressionState(
    {
      talents: [...new Set([...left.talents, ...right.talents])],
      // Escolha mais recente vence inteira (inclusive desequipar = null).
      // Empate/legado sem marca: mantém o comportamento antigo.
      cosmetics:
        right.cosmetics.updatedAt > left.cosmetics.updatedAt
          ? right.cosmetics
          : left.cosmetics.updatedAt > right.cosmetics.updatedAt
            ? left.cosmetics
            : {
                equippedHat: right.cosmetics.equippedHat || left.cosmetics.equippedHat,
                equippedSkin: right.cosmetics.equippedSkin || left.cosmetics.equippedSkin,
                updatedAt: right.cosmetics.updatedAt,
              },
      heroes: mergeHeroStates(left.heroes, right.heroes, totalKills),
    },
    achievementsUnlocked,
    totalKills
  );
}
export function talentBonuses(state) {
  const owned = new Set(normalizeProgressionState(state).talents);
  const out = {
    damageMultiplier: 1,
    fireRateMultiplier: 1,
    rangeMultiplier: 1,
    startingReis: 0,
    bonusLives: 0,
    sellRefundBonus: 0,
    cooldownMultiplier: 1,
    abilityDamageMultiplier: 1,
  };
  for (const t of TALENTS) {
    if (!owned.has(t.id)) continue;
    for (const [k, v] of Object.entries(t.bonus)) {
      if (k.endsWith('Multiplier')) out[k] *= v;
      else out[k] += v;
    }
  }
  return out;
}
export function cosmeticUnlocked(def, achievementsUnlocked) {
  return Boolean(def && achievementsUnlocked?.[def.achievementId]);
}

export const COOP_EMOTES = Object.freeze([
  { id: 'ola', icon: '🤠', text: 'Bora!' },
  { id: 'ajuda', icon: '🆘', text: 'Ajuda aqui!' },
  { id: 'boa', icon: '👏', text: 'Boa!' },
  { id: 'chefe', icon: '💀', text: 'Chefe!' },
  { id: 'poder', icon: '🧨', text: 'Poder agora!' },
  { id: 'gg', icon: '🏆', text: 'GG!' },
  { id: 'quase', icon: '😬', text: 'Quase!' },
  { id: 'fogo', icon: '🔥', text: 'Fogo!' },
]);
export const COOP_PING_KINDS = Object.freeze([
  { id: 'defender', icon: '🛡️', text: 'Defender aqui' },
  { id: 'atacar', icon: '⚔️', text: 'Foco aqui' },
  { id: 'construir', icon: '🏗️', text: 'Construir aqui' },
  { id: 'perigo', icon: '⚠️', text: 'Perigo aqui' },
]);
export function coopWeeklyScore({ level = 1, stars = 1, players = 1, kills = 0 } = {}) {
  return Math.max(
    0,
    Math.round(level * 10 + stars * 100 + players * 25 + Math.min(5000, kills) / 10)
  );
}
export function publicRoomSummary(room) {
  if (!room || room.phase !== 'waiting' || room.isPublic === false) return null;
  const players = [...(room.players?.values?.() || room.players || [])];
  if (players.length >= 10) return null;
  const host = players.find((p) => p.id === room.hostId) || players[0];
  return {
    code: room.code,
    level: room.level,
    host: host?.username || 'Bando',
    players: players.length,
    maxPlayers: 10,
    createdAt: room.createdAt || 0,
  };
}

/** Capítulo 2 (101–120): rotas desenhadas à mão, sem jitter. */
const R = (name, routes) => ({ name, routes });
export const CHAPTER_TWO_MAPS = Object.freeze([
  R('Portal da Caatinga', [
    [
      [-9.6, -4],
      [-6, -4],
      [-6, 3],
      [-2, 3],
      [-2, -4],
      [3, -4],
      [3, 4],
      [8.8, 4],
    ],
  ]),
  R('Curva do Rio Seco', [
    [
      [-9.6, 5],
      [-4, 5],
      [-4, -1],
      [1, -1],
      [1, -5],
      [6, -5],
      [6, 1],
      [8.8, 1],
    ],
  ]),
  R('Encruzilhada dos Tropeiros', [
    [
      [-9.6, 0],
      [-5, 0],
      [-5, -5],
      [0, -5],
      [0, 5],
      [5, 5],
      [5, 0],
      [8.8, 0],
    ],
    [
      [-9.6, 6],
      [-3, 6],
      [-3, 2],
      [3, 2],
      [8.8, 0],
    ],
  ]),
  R('Lajedo Partido', [
    [
      [-9.6, -6],
      [-2, -6],
      [-2, 0],
      [4, 0],
      [4, 6],
      [8.8, 6],
    ],
  ]),
  R('Vereda das Pedras', [
    [
      [-9.6, 2],
      [-7, -3],
      [-3, 3],
      [1, -3],
      [5, 3],
      [8.8, -1],
    ],
  ]),
  R('Boqueirão Estreito', [
    [
      [-9.6, -1],
      [-4, -1],
      [-4, 4],
      [2, 4],
      [2, -4],
      [8.8, -4],
    ],
  ]),
  R('Trilha do Juazeiro', [
    [
      [-9.6, 6],
      [-6, 1],
      [-1, 6],
      [3, 1],
      [6, 6],
      [8.8, 2],
    ],
  ]),
  R('Cânion do Eco', [
    [
      [-9.6, -5],
      [5, -5],
      [5, 0],
      [-4, 0],
      [-4, 5],
      [8.8, 5],
    ],
  ]),
  R('Passagem da Onça', [
    [
      [-9.6, 4],
      [-5, 4],
      [-5, -4],
      [0, -4],
      [0, 2],
      [5, 2],
      [5, -2],
      [8.8, -2],
    ],
  ]),
  R('Fortaleza do Amanhecer', [
    [
      [-9.6, 0],
      [-6, -5],
      [0, -5],
      [0, 0],
      [6, 0],
      [6, 5],
      [8.8, 5],
    ],
    [
      [-9.6, 6],
      [-2, 6],
      [-2, 2],
      [4, 2],
      [8.8, 5],
    ],
  ]),
  R('Serra do Relâmpago', [
    [
      [-9.6, -6],
      [-5, -1],
      [-1, -6],
      [3, -1],
      [7, -6],
      [8.8, -2],
    ],
  ]),
  R('Poço Fundo', [
    [
      [-9.6, 3],
      [-3, 3],
      [-3, -3],
      [3, -3],
      [3, 3],
      [8.8, 3],
    ],
  ]),
  R('Estrada do Cordel', [
    [
      [-9.6, -3],
      [-6, 3],
      [-2, -3],
      [2, 3],
      [6, -3],
      [8.8, 1],
    ],
  ]),
  R('Vale do Mandacaru', [
    [
      [-9.6, 6],
      [6, 6],
      [6, -2],
      [-5, -2],
      [-5, -6],
      [8.8, -6],
    ],
  ]),
  R('Portão de Ferro', [
    [
      [-9.6, 0],
      [-4, 0],
      [-4, 5],
      [2, 5],
      [2, -5],
      [7, -5],
      [8.8, 0],
    ],
  ]),
  R('Riacho da Lua', [
    [
      [-9.6, -5],
      [-4, 0],
      [0, -5],
      [4, 0],
      [8.8, -3],
    ],
  ]),
  R('Chapada Vermelha', [
    [
      [-9.6, 5],
      [-7, -4],
      [-2, 4],
      [3, -4],
      [7, 4],
      [8.8, 0],
    ],
  ]),
  R('Cerco das Duas Entradas', [
    [
      [-9.6, -6],
      [-3, -6],
      [-3, 0],
      [4, 0],
      [8.8, 0],
    ],
    [
      [-9.6, 6],
      [-3, 6],
      [-3, 0],
      [4, 0],
      [8.8, 0],
    ],
  ]),
  R('Trono de Pedra', [
    [
      [-9.6, -2],
      [-6, 4],
      [-1, -2],
      [4, 4],
      [8.8, 0],
    ],
  ]),
  R('Última Fortaleza do Sertão', [
    [
      [-9.6, 6],
      [-6, 6],
      [-6, -5],
      [0, -5],
      [0, 5],
      [6, 5],
      [6, -2],
      [8.8, -2],
    ],
    [
      [-9.6, -6],
      [-2, -6],
      [-2, 0],
      [5, 0],
      [8.8, -2],
    ],
  ]),
]);
export function chapterTwoMap(level) {
  const idx = Math.round(Number(level)) - CHAPTER_TWO_START;
  if (idx < 0 || idx >= CHAPTER_TWO_MAPS.length) return null;
  const map = CHAPTER_TWO_MAPS[idx];
  return { name: map.name, routes: map.routes.map((route) => route.map(([x, z]) => ({ x, z }))) };
}
