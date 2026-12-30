import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ABILITY_DEFS,
  CHAPTER_TWO_MAPS,
  COSMETICS,
  TALENTS,
  bossPhaseForHp,
  bossProfile,
  chapterTwoMap,
  coopWeeklyScore,
  mergeProgressionStates,
  normalizeProgressionState,
  publicRoomSummary,
  talentBonuses,
  waveEventFor,
} from '../src/core/Expansion.js';
import { generateLevelConfig } from '../src/campaign/LevelGenerator.js';
import { generateWavesForLevel } from '../src/campaign/WaveGenerator.js';
import { CoopRoom } from '../src/core/Coop.js';
import { sanitizeProgressInput } from '../server/security.mjs';
import {
  fullDefense,
  levelReisBudget,
  simulateWave,
  threeMaxTowers,
} from './balance-simulation.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// Habilidades: 10 personagens, cooldown longo.
assert.equal(Object.keys(ABILITY_DEFS).length, 10);
for (const def of Object.values(ABILITY_DEFS))
  assert.ok(def.cooldownSec >= 35 && def.name && def.description);

// Eventos determinísticos e só a partir da onda 3.
assert.equal(waveEventFor({ seed: 42, level: 10, wave: 1 }), null);
const events = new Set();
for (let seed = 1; seed < 300; seed++) {
  const a = waveEventFor({ seed, level: 20, wave: 6 });
  assert.deepEqual(a, waveEventFor({ seed, level: 20, wave: 6 }));
  if (a) events.add(a.id);
}
assert.ok(events.size >= 3, `eventos variados: ${[...events]}`);

// Chefes nomeados com fases.
const boss = bossProfile({ level: 100, wave: 10 });
assert.ok(boss.name.length > 2);
assert.equal(bossPhaseForHp(boss, 900, 1000), null);
assert.equal(bossPhaseForHp(boss, 600, 1000).id, 'furia');
assert.equal(bossPhaseForHp(boss, 200, 1000).id, 'ultima_resistencia');
const bossWave = generateWavesForLevel(100, 2)[9];
assert.ok(
  bossWave.groups.some((g) => g.stats.isBoss && g.bossTitle && !g.bossTitle.includes('Nível'))
);

// Capítulo 2: 20 mapas autorais, rotas íntegras, nomes próprios.
assert.equal(CHAPTER_TWO_MAPS.length, 20);
for (let level = 101; level <= 120; level++) {
  const cfg = generateLevelConfig(level);
  assert.equal(cfg.chapter, 2);
  assert.equal(cfg.title, chapterTwoMap(level).name);
  assert.deepEqual(cfg.routes, chapterTwoMap(level).routes);
  assert.equal(generateWavesForLevel(level, cfg.routes.length).length, 10);
}
assert.equal(generateLevelConfig(999).level, 120);

// Balanceamento capítulo 2: extremo mas justo na simulação de referência.
for (const level of [110, 120]) {
  assert.ok(
    simulateWave(level, 10, threeMaxTowers()).leakedDamage >= 20,
    `3 no máximo perdem no ${level}`
  );
  const full = simulateWave(level, 10, fullDefense(level));
  assert.ok(
    full.leakedDamage < 20 && full.leakedDamage > 0,
    `defesa completa vence com esforço no ${level}: ${full.leakedDamage}`
  );
  assert.ok(full.investment <= levelReisBudget(level) * 1.05);
}

// Talentos: pré-requisito, bônus modestos, merge sem regredir.
assert.equal(TALENTS.length, 9);
assert.deepEqual(normalizeProgressionState({ talents: ['olho_longo'] }).talents, []);
const bonuses = talentBonuses({ talents: ['mira_fina', 'gatilho_leve', 'bolsa_cheia'] });
assert.ok(bonuses.damageMultiplier > 1 && bonuses.damageMultiplier < 1.1);
assert.equal(bonuses.startingReis, 40);
const merged = mergeProgressionStates({ talents: ['mira_fina'] }, { talents: ['bolsa_cheia'] });
assert.deepEqual(merged.talents.sort(), ['bolsa_cheia', 'mira_fina']);

// Cosméticos só com conquista.
assert.ok(COSMETICS.length >= 8);
assert.equal(
  normalizeProgressionState({ cosmetics: { equippedHat: 'chapeu_rei' } }, {}).cosmetics.equippedHat,
  null
);
assert.equal(
  normalizeProgressionState({ cosmetics: { equippedHat: 'chapeu_rei' } }, { 'nivel-100': 'x' })
    .cosmetics.equippedHat,
  'chapeu_rei'
);

// Anti-cheat servidor: capítulo, estrelas e progressão filtrados.
const stars = {};
for (let i = 1; i <= 120; i++) stars[i] = 3;
const sanitized = sanitizeProgressInput({
  unlockedLevel: 120,
  currentLevel: 120,
  starsByLevel: { ...stars, 121: 3 },
  achievements: { unlocked: { 'nivel-100': new Date().toISOString() }, stats: {} },
  progression: {
    talents: ['mira_fina', 'hack'],
    cosmetics: { equippedHat: 'chapeu_rei', equippedSkin: 'skin_lenda' },
  },
});
assert.equal(sanitized.unlockedLevel, 120);
assert.equal(sanitized.totalStars, 360);
assert.deepEqual(sanitized.progression.talents, ['mira_fina']);
assert.equal(sanitized.progression.cosmetics.equippedHat, 'chapeu_rei');
assert.equal(sanitized.progression.cosmetics.equippedSkin, null);

// Coop: lobby público, emote, ping, habilidade autoritativa e score semanal.
const room = new CoopRoom({
  code: 'SERTAO-TEST',
  host: { id: 1, username: 'host' },
  level: 110,
  isPublic: true,
  startingReisForLevel: () => 5000,
  waveBonusFor: () => 10,
});
assert.equal(publicRoomSummary(room).level, 110);
assert.equal(room.setPublic(2, false).ok, false);
assert.equal(room.setPublic(1, false).ok, true);
assert.equal(publicRoomSummary(room), null);
room.setPublic(1, true);
room.addPlayer({ id: 2, username: 'guest' });
room.setReady(2, true);
assert.equal(room.start(1).ok, true);
const cell = room.grid.flat().find((c) => c.buildable);
const placed = room.placeTower(1, { typeId: 'volante', row: cell.row, col: cell.col });
assert.equal(placed.ok, true);
assert.equal(
  room.useAbility(2, { key: placed.event.tower.key }).ok,
  false,
  'só dono usa habilidade'
);
assert.equal(room.useAbility(1, { key: placed.event.tower.key }).ok, true);
assert.equal(
  room.useAbility(1, { key: placed.event.tower.key }).ok,
  false,
  'cooldown autoritativo'
);
assert.equal(room.emote(2, { emoteId: 'boa' }).ok, true);
assert.equal(room.emote(2, { emoteId: 'hack' }).ok, false);
assert.equal(room.ping(2, { kind: 'perigo', x: 0, z: 0 }, Date.now() + 2000).ok, true);
assert.equal(room.ping(2, { kind: 'perigo', x: 999, z: 0 }, Date.now() + 5000).ok, false);
assert.ok(
  coopWeeklyScore({ level: 110, stars: 3, players: 4, kills: 500 }) >
    coopWeeklyScore({ level: 10, stars: 1, players: 1, kills: 10 })
);

// Fiação na UI/servidor/migração.
assert.match(read('src/ui/TowerMenu.js'), /ins-ability/);
assert.match(read('src/ui/CampMenu.js'), /Árvore de Talentos/);
assert.match(read('src/ui/CampMenu.js'), /Coleção de Chapéus e Skins/);
assert.match(read('src/ui/CoopPanel.js'), /Salas abertas/);
assert.match(read('src/ui/CoopPanel.js'), /Ranking coop da semana/);
assert.match(read('server.mjs'), /\/api\/coop\/ranking\/weekly/);
assert.match(read('db/migrations/010_expansion.sql'), /progression_json/);
assert.match(read('db/migrations/010_expansion.sql'), /coop_weekly_results/);

console.log('test-expansao: ok');
