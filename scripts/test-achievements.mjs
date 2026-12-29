import assert from 'node:assert/strict';

const {
  ACHIEVEMENTS,
  evaluateAchievements,
  mergeAchievementStates,
  normalizeAchievementState,
  seedAchievementStatsFromSave,
} = await import('../src/core/Achievements.js');
const { sanitizeAchievements, sanitizeProgressInput } = await import('../server/security.mjs');
const { TOWER_DEFS, TOWER_LIST } = await import('../src/entities/Tower.js');
const { TOWER_SHOP_TIERS } = await import('../src/campaign/ShopConfig.js');

// Catálogo: pelo menos 18 conquistas, ids únicos, categorias cobertas
assert.ok(ACHIEVEMENTS.length >= 18, `Catálogo com ${ACHIEVEMENTS.length} conquistas`);
assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
for (const category of ['campanha', 'combate', 'economia', 'torres', 'sessao']) {
  assert.ok(
    ACHIEVEMENTS.some((a) => a.category === category),
    `Categoria ${category} sem conquistas`
  );
}

// Torres novas: desbloqueáveis por conquista, com loja e especializações
assert.equal(TOWER_LIST.length, 10);
for (const id of ['luneta', 'cisterna']) {
  const def = TOWER_DEFS[id];
  assert.ok(def.unlockAchievementId, `${id} precisa de conquista de desbloqueio`);
  assert.ok(
    ACHIEVEMENTS.some((a) => a.id === def.unlockAchievementId),
    `Conquista ${def.unlockAchievementId} existe no catálogo`
  );
  assert.equal(Object.keys(def.specs).length, 2);
  assert.equal(TOWER_SHOP_TIERS[id].length, 3, `${id} precisa de patamares na Armaria`);
}
assert.ok(TOWER_DEFS.luneta.baseStats.range > TOWER_DEFS.canhao.baseStats.range);
assert.ok(TOWER_DEFS.luneta.baseStats.fireRate < TOWER_DEFS.volante.baseStats.fireRate);
assert.ok(TOWER_DEFS.cisterna.baseStats.aoeRadius > TOWER_DEFS.lacador.baseStats.aoeRadius);
assert.ok(TOWER_DEFS.cisterna.baseStats.slowFactor > TOWER_DEFS.lacador.baseStats.slowFactor);

// Progresso e desbloqueio pela métrica
const save = {
  credits: 300,
  starsByLevel: { 1: 3, 10: 3, 25: 2 },
  stats: { totalKills: 150, totalBossesDefeated: 1, levelsCompleted: 12 },
  shopUnlocks: {
    towers: {
      'tower:volante:lvl3': true,
      'tower:volante:spec': true,
      'tower:volante:overcharge': true,
    },
    village: { village_hp: 1, starting_reis: 0, sell_refund: 0 },
  },
  achievements: seedAchievementStatsFromSave({
    credits: 300,
    shopUnlocks: {
      towers: {
        'tower:volante:lvl3': true,
        'tower:volante:spec': true,
        'tower:volante:overcharge': true,
      },
      village: { village_hp: 1, starting_reis: 0, sell_refund: 0 },
    },
    achievements: { unlocked: {}, stats: {} },
  }),
};
const evaluated = evaluateAchievements(save);
const reachedIds = evaluated.newlyReached.map((a) => a.id);
for (const id of [
  'primeira-vitoria',
  'nivel-10',
  'nivel-25',
  'abates-100',
  'chefes-1',
  'primeira-compra',
  'torre-completa',
]) {
  assert.ok(reachedIds.includes(id), `${id} deveria estar atingida`);
}
assert.ok(!reachedIds.includes('nivel-50'), 'Nível 50 ainda não foi concluído');
const kills = evaluated.items.find((a) => a.id === 'abates-1000');
assert.equal(kills.value, 150);
assert.equal(kills.target, 1000);
assert.ok(Math.abs(kills.progress - 0.15) < 0.001);

// Já desbloqueada não volta como nova
save.achievements.unlocked['nivel-25'] = '2026-12-29T12:00:00.000Z';
const again = evaluateAchievements(save);
assert.ok(!again.newlyReached.some((a) => a.id === 'nivel-25'));
assert.equal(again.items.find((a) => a.id === 'nivel-25').unlocked, true);

// Normalização: ids desconhecidos, datas absurdas e contadores estourados caem
const normalized = normalizeAchievementState({
  unlocked: {
    'nivel-25': '2026-12-29T12:00:00.000Z',
    hack: '2026-12-29T12:00:00.000Z',
    'nivel-50': '2999-01-01T00:00:00.000Z',
    'nivel-10': 'não é data',
  },
  stats: {
    totalCreditsEarned: 10 ** 12,
    shopPurchases: -5,
    maxTowerLevel: 99,
    towerTypesBuilt: ['volante', 'luneta', 'hack', 'volante'],
  },
});
assert.deepEqual(Object.keys(normalized.unlocked), ['nivel-25']);
assert.ok(normalized.stats.totalCreditsEarned <= 5_000_000);
assert.equal(normalized.stats.shopPurchases, 0);
assert.equal(normalized.stats.maxTowerLevel, 4);
assert.deepEqual(normalized.stats.towerTypesBuilt, ['volante', 'luneta']);

// Merge sem regressão: data mais antiga e maior contador vencem
const merged = mergeAchievementStates(
  { unlocked: { 'nivel-25': '2026-12-20T00:00:00.000Z' }, stats: { towersBuilt: 10 } },
  {
    unlocked: { 'nivel-25': '2026-12-29T00:00:00.000Z', 'nivel-50': '2026-12-29T00:00:00.000Z' },
    stats: { towersBuilt: 4, specializations: 2 },
  }
);
assert.equal(merged.unlocked['nivel-25'], '2026-12-20T00:00:00.000Z');
assert.ok(merged.unlocked['nivel-50']);
assert.equal(merged.stats.towersBuilt, 10);
assert.equal(merged.stats.specializations, 2);

// Servidor: whitelist e tetos também no payload de progresso
const sanitized = sanitizeAchievements({
  unlocked: { 'nivel-50': '2026-12-29T12:00:00.000Z', admin: '2026-12-29T12:00:00.000Z' },
  stats: { victoriesAtSpeed4: 10 ** 9 },
});
assert.deepEqual(Object.keys(sanitized.unlocked), ['nivel-50']);
assert.ok(sanitized.stats.victoriesAtSpeed4 <= 100_000);

const progress = sanitizeProgressInput({
  unlockedLevel: 51,
  currentLevel: 51,
  credits: 100,
  starsByLevel: { 50: 3 },
  shopUnlocks: {
    towers: { 'tower:luneta:lvl3': true, 'tower:cisterna:spec': true, 'tower:hack:lvl3': true },
    village: {},
  },
  achievements: { unlocked: { 'nivel-50': '2026-12-29T12:00:00.000Z' }, stats: {} },
});
assert.equal(progress.shopUnlocks.towers['tower:luneta:lvl3'], true);
assert.equal(progress.shopUnlocks.towers['tower:cisterna:spec'], true);
assert.equal(progress.shopUnlocks.towers['tower:hack:lvl3'], undefined);
assert.ok(progress.achievements.unlocked['nivel-50']);

// SaveManager: retroativo, Modo Livre isolado e torre bloqueada/liberada
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};
const { SaveManager } = await import('../src/storage/SaveManager.js');

store.set(
  'volante_sertao_save_v1',
  JSON.stringify({
    version: 2,
    unlockedLevel: 26,
    currentLevel: 26,
    credits: 500,
    starsByLevel: { 1: 3, 25: 3 },
    shopUnlocks: { towers: {}, village: { village_hp: 0, starting_reis: 0, sell_refund: 0 } },
    settings: { autoCall: false, defaultSpeed: 1, muted: false, freePlayUnlocked: false },
    stats: { totalKills: 2000, totalBossesDefeated: 12, levelsCompleted: 25 },
    recentMatches: [],
  })
);
const retro = new SaveManager();
assert.ok(retro.retroactiveAchievements.length >= 4, 'Save antigo desbloqueia retroativo');
assert.equal(retro.isTowerUnlocked(TOWER_DEFS.luneta), true, 'Nível 25 libera a Luneta');
assert.equal(retro.isTowerUnlocked(TOWER_DEFS.cisterna), false, 'Cisterna segue bloqueada');
assert.ok(retro.takeRetroactiveAchievements().length >= 4);
assert.equal(retro.takeRetroactiveAchievements().length, 0, 'Resumo retroativo só aparece uma vez');

const victory = retro.recordVictory({
  level: 50,
  stars: 3,
  kills: 100,
  bossKills: 2,
  livesRemaining: 20,
  maxLives: 20,
  speed: 4,
});
assert.ok(victory.newAchievements.some((a) => a.id === 'nivel-50'));
assert.ok(victory.newAchievements.some((a) => a.id === 'vila-intacta'));
assert.ok(victory.newAchievements.some((a) => a.id === 'vitoria-4x'));
assert.equal(retro.isTowerUnlocked(TOWER_DEFS.cisterna), true, 'Nível 50 libera a Cisterna');

retro.updateSettings({ freePlayUnlocked: true });
const beforeFree = JSON.stringify(retro.data.achievements);
assert.deepEqual(retro.noteTowerBuilt('cisterna'), []);
assert.equal(JSON.stringify(retro.data.achievements), beforeFree, 'Modo Livre não grava conquista');
assert.equal(retro.isTowerUnlocked(TOWER_DEFS.cisterna), true, 'Modo Livre usa tudo');

const cloud = retro.exportForCloud();
assert.ok(cloud.achievements.unlocked['nivel-50'], 'Conquistas vão para a nuvem');
assert.equal(cloud.settings.freePlayUnlocked, false);

console.log(
  `✓ Conquistas validadas: catálogo de ${ACHIEVEMENTS.length}, retroativo, Modo Livre, torres Luneta/Cisterna e validação do servidor.`
);
