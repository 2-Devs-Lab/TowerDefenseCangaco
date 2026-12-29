import assert from 'node:assert/strict';
import { compareRankingRows, countAchievements, rankingScore } from '../server/ranking.mjs';

// Contagem derivada só de ids conhecidos validados (nunca número solto).
assert.equal(
  countAchievements({
    unlocked: {
      'primeira-vitoria': '2026-12-29T10:00:00.000Z',
      'nivel-25': '2026-12-29T10:00:00.000Z',
      'conquista-inventada': '2026-12-29T10:00:00.000Z',
      'nivel-100': 'data-absurda',
    },
    stats: {},
  }),
  2
);
assert.equal(countAchievements({ achievementsCount: 9999 }), 0);
assert.equal(countAchievements(null), 0);

// Pontuação documentada: nível×40 + estrelas×10 + conquistas×30 + fases×5.
assert.equal(
  rankingScore({
    unlocked_level: 50,
    total_stars: 120,
    achievements_count: 10,
    levels_completed: 49,
  }),
  50 * 40 + 120 * 10 + 10 * 30 + 49 * 5
);

// Conquistas e 3 estrelas podem passar quem só avançou de nível.
const rusher = {
  username: 'apressado',
  unlocked_level: 60,
  total_stars: 70,
  achievements_count: 4,
  levels_completed: 59,
  total_kills: 9000,
  updated_at: '2026-12-01',
};
const completionist = {
  username: 'completista',
  unlocked_level: 50,
  total_stars: 150,
  achievements_count: 20,
  levels_completed: 49,
  total_kills: 3000,
  updated_at: '2026-12-02',
};
assert.ok(compareRankingRows(completionist, rusher) < 0, 'Completista deve ficar à frente');

// Desempate por abates e depois por quem alcançou primeiro.
const a = {
  unlocked_level: 10,
  total_stars: 30,
  achievements_count: 5,
  levels_completed: 9,
  total_kills: 100,
  updated_at: '2026-12-02',
};
const b = { ...a, total_kills: 200, updated_at: '2026-12-03' };
assert.ok(compareRankingRows(b, a) < 0);
const c = { ...a, updated_at: '2026-12-01' };
assert.ok(compareRankingRows(c, a) < 0);

console.log(
  '✓ Ranking validado: conquistas contam via whitelist, pontuação e desempates conferem.'
);
