/**
 * Catálogo e lógica pura das conquistas do Lampião Defense (issue #75).
 *
 * Sem dependências de DOM/Three: o mesmo módulo é usado pelo cliente,
 * pelos testes e pela validação anti-cheat do servidor.
 */

export const ACHIEVEMENT_CATEGORIES = Object.freeze([
  { id: 'campanha', label: 'Campanha', icon: '🗺️' },
  { id: 'combate', label: 'Combate', icon: '⚔️' },
  { id: 'economia', label: 'Economia e Armaria', icon: '🎖️' },
  { id: 'torres', label: 'Personagens', icon: '🤠' },
  { id: 'sessao', label: 'Sessão', icon: '🌵' },
  { id: 'desafio', label: 'Desafio Diário', icon: '📅' },
  { id: 'coop', label: 'Coop', icon: '👥' },
]);

const TOWER_IDS = [
  'volante',
  'bacamarte',
  'lacador',
  'canhao',
  'luneta',
  'cisterna',
  'arrependido',
  'sanfoneiro',
  'curandeira',
  'lampiao',
];
const TOWER_TIERS = ['lvl3', 'spec', 'overcharge'];
const VILLAGE_CAPS = { village_hp: 3, starting_reis: 3, sell_refund: 2 };

export const ACHIEVEMENT_STATS_CAPS = Object.freeze({
  totalCreditsEarned: 5_000_000,
  shopPurchases: 10_000,
  perfectVictories: 100_000,
  victoriesAtSpeed4: 100_000,
  towersBuilt: 1_000_000,
  maxTowerLevel: 4,
  specializations: 100_000,
  maxOverchargeRank: 5,
  dailyChallengesPlayed: 100_000,
  dailyChallengesWon: 100_000,
  maxDailyStreak: 3650,
  powersPurchased: 100_000,
  powersUsed: 100_000,
  coopMatchesPlayed: 100_000,
  coopVictories: 100_000,
  coopMaxPlayers: 10,
  coopEndlessBestWaves: 2000,
});

export const ACHIEVEMENTS = Object.freeze([
  // Campanha
  {
    id: 'primeira-vitoria',
    category: 'campanha',
    icon: '🌅',
    title: 'Primeira Defesa',
    description: 'Vença seu primeiro nível.',
    metric: 'levelsCompleted',
    target: 1,
  },
  {
    id: 'nivel-10',
    category: 'campanha',
    icon: '🧭',
    title: 'Rumo ao Interior',
    description: 'Conclua o nível 10.',
    metric: 'highestLevelCleared',
    target: 10,
  },
  {
    id: 'nivel-25',
    category: 'campanha',
    icon: '🐎',
    title: 'Volante Experiente',
    description: 'Conclua o nível 25.',
    metric: 'highestLevelCleared',
    target: 25,
  },
  {
    id: 'nivel-50',
    category: 'campanha',
    icon: '🔥',
    title: 'Metade do Sertão',
    description: 'Conclua o nível 50.',
    metric: 'highestLevelCleared',
    target: 50,
  },
  {
    id: 'nivel-35',
    category: 'campanha',
    icon: '🪗',
    title: 'Forró no Acampamento',
    description: 'Conclua o nível 35 e libere o Sanfoneiro.',
    metric: 'highestLevelCleared',
    target: 35,
  },
  {
    id: 'nivel-65',
    category: 'campanha',
    icon: '🌿',
    title: 'Chá de Ervas',
    description: 'Conclua o nível 65 e libere a Curandeira.',
    metric: 'highestLevelCleared',
    target: 65,
  },
  {
    id: 'nivel-85',
    category: 'campanha',
    icon: '👑',
    title: 'O Rei Chegou',
    description: 'Conclua o nível 85 e libere Lampião, Rei do Cangaço.',
    metric: 'highestLevelCleared',
    target: 85,
  },
  {
    id: 'nivel-100',
    category: 'campanha',
    icon: '🏆',
    title: 'Sertão Salvo',
    description: 'Conclua o nível 100 e abra o Capítulo 2.',
    metric: 'highestLevelCleared',
    target: 100,
  },
  {
    id: 'nivel-120',
    category: 'campanha',
    icon: '👑',
    title: 'Última Fortaleza',
    description: 'Conclua o nível 120 e feche o Capítulo 2.',
    metric: 'highestLevelCleared',
    target: 120,
  },
  {
    id: 'estrelas-30',
    category: 'campanha',
    icon: '⭐',
    title: 'Constelação do Sertão',
    description: 'Acumule 30 estrelas na campanha.',
    metric: 'totalStars',
    target: 30,
  },
  {
    id: 'estrelas-100',
    category: 'campanha',
    icon: '🌟',
    title: 'Céu de Cordel',
    description: 'Acumule 100 estrelas na campanha.',
    metric: 'totalStars',
    target: 100,
  },
  {
    id: 'estrelas-300',
    category: 'campanha',
    icon: '✨',
    title: 'Lenda das Três Estrelas',
    description: 'Acumule 300 estrelas na campanha.',
    metric: 'totalStars',
    target: 300,
  },
  {
    id: 'vila-intacta',
    category: 'campanha',
    icon: '🛡️',
    title: 'Vila Intacta',
    description: 'Vença um nível sem perder nenhuma vida.',
    metric: 'perfectVictories',
    target: 1,
  },
  {
    id: 'vila-intacta-10',
    category: 'campanha',
    icon: '🏡',
    title: 'Guardião do Poço',
    description: 'Vença 10 níveis sem perder nenhuma vida.',
    metric: 'perfectVictories',
    target: 10,
  },

  // Combate
  {
    id: 'abates-100',
    category: 'combate',
    icon: '🎯',
    title: 'Pontaria de Volante',
    description: 'Abata 100 inimigos no total.',
    metric: 'totalKills',
    target: 100,
  },
  {
    id: 'abates-1000',
    category: 'combate',
    icon: '💥',
    title: 'Fogo Cruzado',
    description: 'Abata 1.000 inimigos no total.',
    metric: 'totalKills',
    target: 1000,
  },
  {
    id: 'abates-10000',
    category: 'combate',
    icon: '☠️',
    title: 'Terror do Bando',
    description: 'Abata 10.000 inimigos no total.',
    metric: 'totalKills',
    target: 10000,
  },
  {
    id: 'chefes-1',
    category: 'combate',
    icon: '💀',
    title: 'Primeiro Chefe',
    description: 'Derrote seu primeiro chefe.',
    metric: 'totalBossesDefeated',
    target: 1,
  },
  {
    id: 'chefes-10',
    category: 'combate',
    icon: '👑',
    title: 'Caçador de Chefes',
    description: 'Derrote 10 chefes no total.',
    metric: 'totalBossesDefeated',
    target: 10,
  },
  {
    id: 'chefes-50',
    category: 'combate',
    icon: '⚜️',
    title: 'Fim dos Coronéis',
    description: 'Derrote 50 chefes no total.',
    metric: 'totalBossesDefeated',
    target: 50,
  },

  // Economia / Armaria
  {
    id: 'primeira-compra',
    category: 'economia',
    icon: '🏪',
    title: 'Cliente da Armaria',
    description: 'Faça sua primeira compra permanente.',
    metric: 'shopPurchases',
    target: 1,
  },
  {
    id: 'torre-completa',
    category: 'economia',
    icon: '🔓',
    title: 'Arsenal Completo',
    description: 'Desbloqueie os três patamares de um mesmo personagem.',
    metric: 'maxTowerTiersUnlocked',
    target: 3,
  },
  {
    id: 'armaria-completa',
    category: 'economia',
    icon: '🧰',
    title: 'Armaria Completa',
    description: 'Desbloqueie todos os itens permanentes da Armaria.',
    metric: 'shopItemsOwned',
    target: 38,
  },
  {
    id: 'creditos-1000',
    category: 'economia',
    icon: '🎖️',
    title: 'Cofre Cheio',
    description: 'Acumule 1.000 Créditos ganhos em vitórias.',
    metric: 'totalCreditsEarned',
    target: 1000,
  },
  {
    id: 'creditos-5000',
    category: 'economia',
    icon: '💰',
    title: 'Tesouro do Sertão',
    description: 'Acumule 5.000 Créditos ganhos em vitórias.',
    metric: 'totalCreditsEarned',
    target: 5000,
  },

  // Personagens (ids legados 'torres' mantidos para não quebrar saves)
  {
    id: 'torre-nivel-3',
    category: 'torres',
    icon: '💪',
    title: 'Couro Curtido',
    description: 'Evolua um personagem até o nível 3.',
    metric: 'maxTowerLevel',
    target: 3,
  },
  {
    id: 'especializacao',
    category: 'torres',
    icon: '⭐',
    title: 'Especialista',
    description: 'Especialize um personagem no nível 4.',
    metric: 'specializations',
    target: 1,
  },
  {
    id: 'sobrecarga-1',
    category: 'torres',
    icon: '⚡',
    title: 'Primeira Patente',
    description: 'Aplique uma sobrecarga em um personagem.',
    metric: 'maxOverchargeRank',
    target: 1,
  },
  {
    id: 'sobrecarga-5',
    category: 'torres',
    icon: '🌩️',
    title: 'Patente Máxima',
    description: 'Leve um personagem à sobrecarga ★5.',
    metric: 'maxOverchargeRank',
    target: 5,
  },
  {
    id: 'quatro-torres',
    category: 'torres',
    icon: '🤠',
    title: 'Bando Completo',
    description: 'Posicione os seis personagens ao longo da campanha.',
    metric: 'distinctTowerTypesBuilt',
    target: 6,
  },
  {
    id: 'torres-50',
    category: 'torres',
    icon: '🌵',
    title: 'Coronel do Sertão',
    description: 'Posicione 50 personagens no total.',
    metric: 'towersBuilt',
    target: 50,
  },

  // Sessão
  {
    id: 'vitoria-4x',
    category: 'sessao',
    icon: '⏩',
    title: 'Sem Respirar',
    description: 'Vença um nível jogando na velocidade 4x ou mais.',
    metric: 'victoriesAtSpeed4',
    target: 1,
  },
  // Desafio Diário
  {
    id: 'desafio-primeiro',
    category: 'desafio',
    icon: '📅',
    title: 'Primeiro Amanhecer',
    description: 'Conclua seu primeiro Desafio do Dia.',
    metric: 'dailyChallengesPlayed',
    target: 1,
  },
  {
    id: 'desafio-vitoria',
    category: 'desafio',
    icon: '🌄',
    title: 'Sol Nasceu pra Volante',
    description: 'Vença um Desafio do Dia.',
    metric: 'dailyChallengesWon',
    target: 1,
  },
  {
    id: 'desafio-3-dias',
    category: 'desafio',
    icon: '🔥',
    title: 'Três Dias de Poeira',
    description: 'Conclua o Desafio do Dia em 3 dias seguidos.',
    metric: 'maxDailyStreak',
    target: 3,
  },

  {
    id: 'bando-dez',
    category: 'torres',
    icon: '🌵',
    title: 'Bando dos Dez',
    description: 'Posicione os dez personagens ao longo da campanha.',
    metric: 'distinctTowerTypesBuilt',
    target: 10,
  },
  {
    id: 'primeiro-poder',
    category: 'economia',
    icon: '🧨',
    title: 'Pavio Aceso',
    description: 'Use um poder comprado com Créditos em batalha.',
    metric: 'powersUsed',
    target: 1,
  },
  {
    id: 'poderes-25',
    category: 'economia',
    icon: '🌪️',
    title: 'Tempestade do Sertão',
    description: 'Use 25 poderes em batalha no total.',
    metric: 'powersUsed',
    target: 25,
  },
  {
    id: 'sem-limites-10',
    category: 'campanha',
    icon: '♾️',
    title: 'Sem Limites',
    description: 'Sobreviva a 10 ondas no modo sem limites após vencer um nível.',
    metric: 'endlessBestWaves',
    target: 10,
  },
  {
    id: 'sem-limites-25',
    category: 'campanha',
    icon: '🌵',
    title: 'Lenda do Sertão',
    description: 'Sobreviva a 25 ondas no modo sem limites e ganhe um poder de prêmio.',
    metric: 'endlessBestWaves',
    target: 25,
  },
  {
    id: 'coop-primeira',
    category: 'coop',
    icon: '👥',
    title: 'Bando Reunido',
    description: 'Jogue sua primeira partida coop em sala.',
    metric: 'coopMatchesPlayed',
    target: 1,
  },
  {
    id: 'coop-vitoria',
    category: 'coop',
    icon: '🏆',
    title: 'Vitória do Bando',
    description: 'Vença um nível em coop com metade das vidas.',
    metric: 'coopVictories',
    target: 1,
  },
  {
    id: 'coop-dez',
    category: 'coop',
    icon: '🌵',
    title: 'Volante Inteira',
    description: 'Jogue coop com a sala cheia: 10 jogadores.',
    metric: 'coopMaxPlayers',
    target: 10,
  },
  {
    id: 'coop-sem-limites-25',
    category: 'coop',
    icon: '♾️',
    title: 'Horda Sem Fim, Bando Sem Fim',
    description: 'Sobreviva a 25 ondas no sem limites coop.',
    metric: 'coopEndlessBestWaves',
    target: 25,
  },
  {
    id: 'veterano-50',
    category: 'sessao',
    icon: '🤠',
    title: 'Veterano da Volante',
    description: 'Vença 50 níveis no total, contando repetições.',
    metric: 'levelsCompleted',
    target: 50,
  },
]);

export const ACHIEVEMENT_IDS = Object.freeze(ACHIEVEMENTS.map((a) => a.id));

function clampInt(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Normaliza o estado persistido das conquistas: só ids conhecidos, datas
 * válidas (nunca no futuro além de uma folga de relógio) e contadores
 * dentro dos tetos. Usado pelo cliente e pelo servidor.
 */
export function normalizeAchievementState(input, now = Date.now()) {
  const raw = isPlainObject(input) ? input : {};
  const rawUnlocked = isPlainObject(raw.unlocked) ? raw.unlocked : {};
  const unlocked = {};
  for (const id of ACHIEVEMENT_IDS) {
    const value = rawUnlocked[id];
    if (typeof value !== 'string') continue;
    const time = Date.parse(value);
    if (!Number.isFinite(time) || time < 0 || time > now + 24 * 60 * 60 * 1000) continue;
    unlocked[id] = new Date(time).toISOString();
  }

  const rawStats = isPlainObject(raw.stats) ? raw.stats : {};
  const stats = {};
  for (const [key, cap] of Object.entries(ACHIEVEMENT_STATS_CAPS)) {
    stats[key] = clampInt(rawStats[key], 0, cap);
  }
  const builtTypes = Array.isArray(rawStats.towerTypesBuilt) ? rawStats.towerTypesBuilt : [];
  stats.towerTypesBuilt = [...new Set(builtTypes.filter((id) => TOWER_IDS.includes(id)))];

  return { unlocked, stats };
}

export function emptyAchievementState() {
  return normalizeAchievementState({});
}

/**
 * Semeia contadores a partir de um save antigo (retroativo): compras e
 * créditos já existentes contam como piso, nunca como teto.
 */
export function seedAchievementStatsFromSave(save) {
  const state = normalizeAchievementState(save?.achievements);
  const shop = save?.shopUnlocks || {};
  const towerUnlockCount = Object.values(shop.towers || {}).filter(Boolean).length;
  const villageRanks = Object.values(shop.village || {}).reduce(
    (acc, rank) => acc + (Number(rank) || 0),
    0
  );
  state.stats.shopPurchases = Math.max(state.stats.shopPurchases, towerUnlockCount + villageRanks);
  state.stats.totalCreditsEarned = Math.max(
    state.stats.totalCreditsEarned,
    clampInt(save?.credits, 0, ACHIEVEMENT_STATS_CAPS.totalCreditsEarned)
  );
  // Vitória perfeita já registrada no histórico recente também conta.
  const perfectInHistory = (Array.isArray(save?.recentMatches) ? save.recentMatches : []).filter(
    (m) => m?.result === 'victory' && Number(m.livesRemaining) > 0 && Number(m.stars) === 3
  ).length;
  state.stats.perfectVictories = Math.max(state.stats.perfectVictories, perfectInHistory);
  return state;
}

/** Deriva todas as métricas das conquistas a partir do save. */
export function computeAchievementMetrics(save) {
  const starsByLevel = isPlainObject(save?.starsByLevel) ? save.starsByLevel : {};
  const clearedLevels = Object.entries(starsByLevel)
    .filter(([, stars]) => Number(stars) > 0)
    .map(([level]) => Number(level))
    .filter((level) => Number.isInteger(level) && level >= 1 && level <= 120);
  const totalStars = Object.values(starsByLevel).reduce(
    (acc, stars) => acc + clampInt(stars, 0, 3),
    0
  );

  const shop = save?.shopUnlocks || {};
  let maxTowerTiersUnlocked = 0;
  let towerUnlockCount = 0;
  for (const towerId of TOWER_IDS) {
    const tiers = TOWER_TIERS.filter((tier) => shop.towers?.[`tower:${towerId}:${tier}`] === true);
    towerUnlockCount += tiers.length;
    maxTowerTiersUnlocked = Math.max(maxTowerTiersUnlocked, tiers.length);
  }
  const villageRanks = Object.entries(VILLAGE_CAPS).reduce(
    (acc, [itemId, cap]) => acc + clampInt(shop.village?.[itemId], 0, cap),
    0
  );

  const stats = normalizeAchievementState(save?.achievements).stats;
  return {
    levelsCompleted: clampInt(save?.stats?.levelsCompleted, 0, 100_000),
    highestLevelCleared: clearedLevels.length ? Math.max(...clearedLevels) : 0,
    totalStars,
    totalKills: clampInt(save?.stats?.totalKills, 0, 5_000_000),
    totalBossesDefeated: clampInt(save?.stats?.totalBossesDefeated, 0, 100_000),
    shopPurchases: stats.shopPurchases,
    maxTowerTiersUnlocked,
    shopItemsOwned: towerUnlockCount + villageRanks,
    totalCreditsEarned: stats.totalCreditsEarned,
    perfectVictories: stats.perfectVictories,
    victoriesAtSpeed4: stats.victoriesAtSpeed4,
    towersBuilt: stats.towersBuilt,
    distinctTowerTypesBuilt: stats.towerTypesBuilt.length,
    maxTowerLevel: stats.maxTowerLevel,
    specializations: stats.specializations,
    maxOverchargeRank: stats.maxOverchargeRank,
    dailyChallengesPlayed: stats.dailyChallengesPlayed,
    dailyChallengesWon: stats.dailyChallengesWon,
    maxDailyStreak: stats.maxDailyStreak,
    powersPurchased: stats.powersPurchased,
    powersUsed: stats.powersUsed,
    endlessBestWaves: clampInt(save?.endlessRecord?.bestWaves, 0, 2000),
    coopMatchesPlayed: stats.coopMatchesPlayed,
    coopVictories: stats.coopVictories,
    coopMaxPlayers: stats.coopMaxPlayers,
    coopEndlessBestWaves: stats.coopEndlessBestWaves,
  };
}

/**
 * Avalia o catálogo contra o save.
 * Retorna a lista com progresso de cada conquista e os ids recém-atingidos
 * que ainda não constam como desbloqueados.
 */
export function evaluateAchievements(save) {
  const metrics = computeAchievementMetrics(save);
  const unlocked = normalizeAchievementState(save?.achievements).unlocked;
  const items = ACHIEVEMENTS.map((def) => {
    const value = metrics[def.metric] ?? 0;
    const unlockedAt = unlocked[def.id] || null;
    return {
      ...def,
      value: Math.min(value, def.target),
      rawValue: value,
      progress: Math.min(1, value / def.target),
      unlocked: Boolean(unlockedAt),
      unlockedAt,
      reached: value >= def.target,
    };
  });
  return {
    items,
    metrics,
    newlyReached: items.filter((item) => item.reached && !item.unlocked),
    unlockedCount: items.filter((item) => item.unlocked).length,
    total: items.length,
  };
}

/** Mescla dois estados sem regredir: data mais antiga vence, contadores pelo máximo. */
export function mergeAchievementStates(a, b) {
  const left = normalizeAchievementState(a);
  const right = normalizeAchievementState(b);
  const unlocked = { ...left.unlocked };
  for (const [id, date] of Object.entries(right.unlocked)) {
    if (!unlocked[id] || date < unlocked[id]) unlocked[id] = date;
  }
  const stats = {};
  for (const key of Object.keys(ACHIEVEMENT_STATS_CAPS)) {
    stats[key] = Math.max(left.stats[key], right.stats[key]);
  }
  stats.towerTypesBuilt = [
    ...new Set([...left.stats.towerTypesBuilt, ...right.stats.towerTypesBuilt]),
  ];
  return { unlocked, stats };
}
