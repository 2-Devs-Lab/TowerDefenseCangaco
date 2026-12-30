import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  claimDailyReward,
  claimWeeklyMission,
  dailyRewardStatus,
  mergeRetentionStates,
  normalizeRetentionState,
  recordRetentionEvent,
  weekKeyForDate,
  weeklyMissionStatus,
} from '../src/core/Retention.js';
import { BIOME_GAMEPLAY, biomeDamageMultiplier, synergyBonusFor } from '../src/core/Depth.js';
import { ENEMY_BASE_STATS, computeEnemyStats } from '../src/campaign/BalanceCurves.js';
import { generateLevelConfig } from '../src/campaign/LevelGenerator.js';
import { generateWavesForLevel } from '../src/campaign/WaveGenerator.js';
import { sanitizeProgressInput } from '../server/security.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const day1 = new Date('2026-12-28T15:00:00Z'); // segunda em SP
const day2 = new Date('2026-12-29T15:00:00Z');
const day4 = new Date('2026-12-31T15:00:00Z');

// Recompensa diária: sequência sobe, não repete no dia, quebra ao pular.
let claimed = claimDailyReward(null, day1);
assert.equal(claimed.streak, 1);
assert.equal(claimDailyReward(claimed.state, day1), null);
claimed = claimDailyReward(claimed.state, day2);
assert.equal(claimed.streak, 2);
assert.ok(claimed.credits > 15);
assert.equal(dailyRewardStatus(claimed.state, day4).nextStreak, 1, 'pulou dia, sequência quebra');

// Semana começa na segunda e missões pagam uma vez.
assert.equal(weekKeyForDate('2026-12-30'), '2026-12-28');
let state = claimed.state;
for (let i = 0; i < 3; i++) {
  state = recordRetentionEvent(
    state,
    { type: 'victory', stars: 3, kills: 200, bosses: 2 },
    day2
  ).state;
}
const missions = weeklyMissionStatus(state, day2);
assert.ok(missions.find((m) => m.id === 'vencer-3').done);
assert.ok(missions.find((m) => m.id === 'abater-500').done);
const missionClaim = claimWeeklyMission(state, 'vencer-3', day2);
assert.equal(missionClaim.credits, 60);
assert.equal(claimWeeklyMission(missionClaim.state, 'vencer-3', day2), null);
assert.ok(state.week.score > 0, 'ranking semanal pontua');

// Anti-cheat: futuro/semana velha/tetos cortados no servidor.
const dirty = sanitizeProgressInput({
  retention: {
    daily: { lastClaimDate: '2999-01-01', streak: 99999, totalClaims: 999999 },
    week: {
      weekKey: '2000-01-03',
      score: 999999999,
      metrics: { kills: 999999999 },
      claimedMissions: ['hack'],
    },
  },
});
assert.equal(dirty.retention.daily.lastClaimDate, null);
assert.equal(dirty.retention.week.score, 0);
assert.deepEqual(dirty.retention.week.claimedMissions, []);
assert.ok(normalizeRetentionState(state, day2).week.score <= 100_000);
assert.equal(mergeRetentionStates(state, null, day2).week.score, state.week.score);

// Biomas com identidade jogável nos 5 blocos.
assert.equal(Object.keys(BIOME_GAMEPLAY).length, 5);
for (const level of [1, 25, 45, 65, 85]) {
  const cfg = generateLevelConfig(level);
  assert.ok(cfg.biomeGameplay.description.length > 10, `bioma nível ${level} jogável`);
}
assert.ok(generateLevelConfig(45).terrainZones.some((z) => z.type === 'mud'));
assert.ok(biomeDamageMultiplier('pedra_serido', 'explosive') > 1);
assert.ok(biomeDamageMultiplier('fortaleza_sertao', 'pierce') > 1);

// Inimigos que forçam estratégia aparecem e têm fraqueza legível.
assert.ok(ENEMY_BASE_STATS.couraceiro.damageResist.ballistic > 0.4);
assert.ok(ENEMY_BASE_STATS.couraceiro.damageVuln.explosive > 1);
assert.ok(ENEMY_BASE_STATS.corredor_polvora.slowVulnerability > 1);
assert.ok(ENEMY_BASE_STATS.meizinheiro.healAura.radius > 0);
const waves90 = generateWavesForLevel(90).flatMap((w) => w.groups.map((g) => g.typeId));
for (const typeId of ['couraceiro', 'corredor_polvora', 'meizinheiro']) {
  assert.ok(waves90.includes(typeId), `${typeId} nas ondas altas`);
  assert.ok(computeEnemyStats(typeId, 90, 10).maxHp > 0);
}

// Sinergias por proximidade, sem bônus longe.
const near = [
  { typeId: 'sanfoneiro', x: 0, z: 0 },
  { typeId: 'curandeira', x: 1, z: 0 },
  { typeId: 'luneta', x: 1, z: 1 },
  { typeId: 'volante', x: 9, z: 9 },
  { typeId: 'lampiao', x: 9, z: 8 },
];
assert.equal(synergyBonusFor(near[1], near).healMultiplier, 1.5);
assert.ok(synergyBonusFor(near[2], near).damageMultiplier > 1);
assert.ok(synergyBonusFor(near[3], near).fireRateMultiplier > 1);
assert.equal(synergyBonusFor({ typeId: 'curandeira', x: 20, z: 20 }, near).healMultiplier, 1);

// Fiação: acampamento, servidor, migration e ranking semanal.
assert.match(read('src/ui/CampMenu.js'), /data-claim-daily/);
assert.match(read('src/ui/CampMenu.js'), /data-claim-mission/);
assert.match(read('server.mjs'), /\/api\/ranking\/weekly/);
assert.match(read('db/migrations/009_retention.sql'), /retention_json/);
assert.match(read('src/systems/CombatSystem.js'), /synergyBonusFor/);
assert.match(read('src/entities/Enemy.js'), /healAura/);

console.log('test-retencao-profundidade: ok');
