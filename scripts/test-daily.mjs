import assert from 'node:assert/strict';
import {
  addDailyDays,
  buildDailyShareText,
  computeDailyStreak,
  dailyChallengeUrl,
  dailySeed,
  formatDailyCountdown,
  getDailyChallenge,
  getDailyDateString,
  isBetterDailyResult,
  isValidDailyDateString,
  msUntilNextDaily,
  normalizeDailyResults,
  parseDailyChallengeParam,
} from '../src/core/DailyChallenge.js';
import { generateLevelConfig } from '../src/campaign/LevelGenerator.js';
import { generateWavesForLevel } from '../src/campaign/WaveGenerator.js';
import { sanitizeDailyCounterInput, summarizeDailyCounterRows } from '../server/security.mjs';

// Data civil em America/Sao_Paulo (UTC-3): 02:30 UTC ainda é ontem em SP.
assert.equal(getDailyDateString(new Date('2026-12-29T02:30:00Z')), '2026-12-28');
assert.equal(getDailyDateString(new Date('2026-12-29T03:30:00Z')), '2026-12-29');
assert.equal(getDailyDateString(new Date('2026-12-29T15:00:00Z')), '2026-12-29');

// Validação de datas reais.
assert.equal(isValidDailyDateString('2026-12-29'), true);
assert.equal(isValidDailyDateString('2026-02-30'), false);
assert.equal(isValidDailyDateString('29/12/2026'), false);
assert.equal(isValidDailyDateString('2026-13-01'), false);
assert.equal(addDailyDays('2026-12-31', 1), '2027-01-01');
assert.equal(addDailyDays('2026-03-01', -1), '2026-02-28');

// Link ?desafio=: hoje e histórico valem, futuro e lixo não.
const now = new Date('2026-12-29T15:00:00Z');
assert.deepEqual(parseDailyChallengeParam('?desafio=2026-12-29', now), {
  date: '2026-12-29',
  isToday: true,
});
assert.deepEqual(parseDailyChallengeParam('?desafio=2026-12-20', now), {
  date: '2026-12-20',
  isToday: false,
});
assert.equal(parseDailyChallengeParam('?desafio=2026-12-30', now), null);
assert.equal(parseDailyChallengeParam('?desafio=amanhã', now), null);
assert.equal(parseDailyChallengeParam('', now), null);
assert.equal(parseDailyChallengeParam(null, now), null);

// Mesma data, mesmo desafio para todo mundo; datas vizinhas diferem.
const a = getDailyChallenge('2026-12-29');
const b = getDailyChallenge('2026-12-29');
assert.deepEqual(a, b);
assert.equal(a.seed, dailySeed('2026-12-29'));
assert.notEqual(dailySeed('2026-12-29'), dailySeed('2026-12-30'));
assert.ok(a.equivalentLevel >= 20 && a.equivalentLevel <= 70);
assert.ok(
  ['dust_storm', 'bifurcated_path', 'mud_gravel', 'ballistic_resist'].includes(a.modifierId)
);
assert.equal(getDailyChallenge('2026-02-30'), null);

// Mapa e ondas gerados da seed são idênticos entre execuções.
const cfgA = generateLevelConfig(a.equivalentLevel, {
  seed: a.seed,
  modifierId: a.modifierId,
  title: 'Desafio',
});
const cfgB = generateLevelConfig(b.equivalentLevel, {
  seed: b.seed,
  modifierId: b.modifierId,
  title: 'Desafio',
});
assert.deepEqual(cfgA.routes, cfgB.routes);
assert.equal(cfgA.modifier.id, a.modifierId);
const wavesA = generateWavesForLevel(a.equivalentLevel, cfgA.routes.length, {
  seed: a.seed,
  densityMultiplier: a.densityMultiplier,
  intervalMultiplier: a.intervalMultiplier,
});
const wavesB = generateWavesForLevel(b.equivalentLevel, cfgB.routes.length, {
  seed: b.seed,
  densityMultiplier: b.densityMultiplier,
  intervalMultiplier: b.intervalMultiplier,
});
assert.deepEqual(
  wavesA.map((w) => w.groups.map((g) => [g.typeId, g.count])),
  wavesB.map((w) => w.groups.map((g) => [g.typeId, g.count]))
);
assert.equal(wavesA.length, 10);
// Campanha sem opções continua determinística como antes.
assert.deepEqual(generateLevelConfig(10).routes, generateLevelConfig(10).routes);

// Contagem regressiva até a meia-noite de SP.
assert.equal(msUntilNextDaily(new Date('2026-12-29T03:00:00Z')), 24 * 60 * 60 * 1000);
assert.equal(msUntilNextDaily(new Date('2026-12-30T02:00:00Z')), 60 * 60 * 1000);
assert.equal(formatDailyCountdown(3661000), '01:01:01');
assert.equal(formatDailyCountdown(0), '00:00:00');

// Melhor resultado e sequência de dias.
const defeat = {
  date: '2026-12-29',
  result: 'defeat',
  wavesCleared: 7,
  stars: 0,
  livesRemaining: 0,
};
const victory = {
  date: '2026-12-29',
  result: 'victory',
  wavesCleared: 10,
  stars: 2,
  livesRemaining: 9,
};
assert.equal(isBetterDailyResult(victory, defeat), true);
assert.equal(isBetterDailyResult(defeat, victory), false);
assert.equal(isBetterDailyResult(defeat, null), true);
const results = normalizeDailyResults({
  '2026-12-27': { result: 'defeat', wavesCleared: 4 },
  '2026-12-28': { result: 'victory', wavesCleared: 10, stars: 3 },
  '2026-12-29': { result: 'defeat', wavesCleared: 8 },
  '2026-12-31': { result: 'victory', wavesCleared: 10, stars: 1 },
  lixo: { result: 'victory', wavesCleared: 10 },
});
assert.equal(Object.keys(results).length, 4);
assert.equal(computeDailyStreak(results), 3);
assert.equal(computeDailyStreak({}), 0);

// Texto de compartilhamento em cordel com link.
const url = dailyChallengeUrl('https://volante.example', '2026-12-29');
assert.equal(url, 'https://volante.example/?desafio=2026-12-29');
const shareVictory = buildDailyShareText({ date: '2026-12-29', result: 'victory', stars: 2, url });
assert.ok(shareVictory.includes('29/12/2026'));
assert.ok(shareVictory.includes('★★☆'));
assert.ok(shareVictory.includes(url));
const shareDefeat = buildDailyShareText({
  date: '2026-12-29',
  result: 'defeat',
  wavesCleared: 6,
  url,
});
assert.ok(shareDefeat.includes('onda 7 de 10'));

// Validação do servidor: sem identificador, sem data futura, coerência ondas/resultado.
assert.deepEqual(
  sanitizeDailyCounterInput(
    {
      date: '2026-12-29',
      result: 'victory',
      wavesCleared: 10,
      stars: 9,
      durationSec: 999999,
      userId: 7,
    },
    now
  ),
  { date: '2026-12-29', result: 'victory', wavesCleared: 10, stars: 3, durationSec: 6 * 60 * 60 }
);
assert.equal(
  sanitizeDailyCounterInput({ date: '2026-12-30', result: 'victory', wavesCleared: 10 }, now),
  null
);
assert.equal(
  sanitizeDailyCounterInput({ date: '2026-12-29', result: 'victory', wavesCleared: 7 }, now),
  null
);
assert.equal(
  sanitizeDailyCounterInput({ date: '2026-12-29', result: 'defeat', wavesCleared: 10 }, now),
  null
);
assert.equal(
  sanitizeDailyCounterInput({ date: 'x', result: 'victory', wavesCleared: 10 }, now),
  null
);
assert.equal(sanitizeDailyCounterInput(null, now), null);

// Resumo público agregado por data, mais recente primeiro.
const summary = summarizeDailyCounterRows([
  {
    challenge_date: '2026-12-28',
    result: 'victory',
    event_count: '3',
    total_waves_cleared: '30',
    total_duration_sec: '900',
  },
  {
    challenge_date: '2026-12-29',
    result: 'victory',
    event_count: 4,
    total_waves_cleared: 40,
    total_duration_sec: 1200,
  },
  {
    challenge_date: '2026-12-29',
    result: 'defeat',
    event_count: 6,
    total_waves_cleared: 36,
    total_duration_sec: 900,
  },
  {
    challenge_date: 'lixo',
    result: 'victory',
    event_count: 99,
    total_waves_cleared: 990,
    total_duration_sec: 1,
  },
]);
assert.deepEqual(summary, [
  {
    date: '2026-12-29',
    attempts: 10,
    victories: 4,
    defeats: 6,
    winRate: 0.4,
    avgWavesCleared: 7.6,
    avgDurationSec: 210,
  },
  {
    date: '2026-12-28',
    attempts: 3,
    victories: 3,
    defeats: 0,
    winRate: 1,
    avgWavesCleared: 10,
    avgDurationSec: 300,
  },
]);
assert.deepEqual(summarizeDailyCounterRows([]), []);

console.log('✓ Testes do Desafio Diário (seed, link, streak, compartilhar e contadores) passaram!');
