import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
globalThis.window = { localStorage: globalThis.localStorage };

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const {
  endlessScaling,
  generateEndlessWave,
  endlessCreditsEntitlement,
  isEndlessMilestone,
  chooseMilestonePower,
  normalizeEndlessRecord,
  mergeEndlessRecords,
} = await import('../src/core/EndlessMode.js');
const { POWER_LIST, POWER_STOCK_CAP } = await import('../src/core/Powers.js');
const { SaveManager } = await import('../src/storage/SaveManager.js');
const { sanitizeProgressInput } = await import('../server/security.mjs');

// Escala: HP/quantidade/velocidade/armadura crescem, com tetos legíveis.
const s1 = endlessScaling(1);
const s10 = endlessScaling(10);
const s50 = endlessScaling(50);
assert.ok(s10.hpMultiplier > s1.hpMultiplier * 3, 'HP escala forte');
assert.ok(s50.hpMultiplier > s10.hpMultiplier * 10, 'HP continua escalando');
assert.ok(s10.countBonus > s1.countBonus && s50.countBonus <= 26, 'quantidade com teto');
assert.ok(s50.speedMultiplier <= 1.35, 'velocidade com teto');
assert.ok(s50.armorBonus <= 0.18, 'armadura com teto');
assert.equal(endlessScaling(5).bossCount, 1, 'chefe a cada 5');
assert.equal(endlessScaling(10).bossCount, 2, 'dois chefes a cada 10');
assert.equal(endlessScaling(25).regionalBoss, true, 'líder a cada 25');
assert.ok(endlessScaling(30).cartCount > endlessScaling(1).cartCount, 'comboio de bois cresce');

// Onda gerada no formato da campanha, numerada 10+n, com bois e chefes.
const w1 = generateEndlessWave(20, 1);
const w25 = generateEndlessWave(20, 25);
assert.equal(w1.wave, 11);
assert.equal(w25.wave, 35);
assert.ok(w1.groups.some((g) => g.typeId === 'carro_boi'), 'carro de boi presente');
assert.ok(w25.groups.some((g) => g.typeId === 'chefe_regiao'), 'líder na onda 25');
const total = (w) => w.groups.reduce((acc, g) => acc + g.count, 0);
assert.ok(total(w25) > total(w1), 'horda engrossa');
const hp = (w) => w.groups.find((g) => g.typeId === 'cabra').stats.maxHp;
assert.ok(hp(w25) > hp(w1) * 5, 'HP dos inimigos escala na onda gerada');
assert.ok(w1.groups.every((g) => g.stats.armor <= 0.58), 'armadura nunca passa do teto');

// Recompensa anti-farm: proporcional, sublinear e com teto por corrida.
assert.equal(endlessCreditsEntitlement(50, 0), 0);
const c10 = endlessCreditsEntitlement(50, 10);
const c25 = endlessCreditsEntitlement(50, 25);
const c100 = endlessCreditsEntitlement(50, 100);
assert.ok(c10 > 0 && c25 > c10 && c100 > c25, 'mais ondas, mais créditos');
assert.ok((c100 - c25) / 75 < (c25 - c10) / 15, 'rendimento por onda diminui (anti-farm)');
assert.ok(endlessCreditsEntitlement(100, 5000) <= 180, 'teto por corrida');
assert.ok(endlessCreditsEntitlement(100, 25) > endlessCreditsEntitlement(1, 25), 'nível pesa');

// Prêmio a cada 25: escolha pelo menor estoque; cheio vira null.
assert.equal(isEndlessMilestone(25), true);
assert.equal(isEndlessMilestone(50), true);
assert.equal(isEndlessMilestone(24), false);
assert.equal(isEndlessMilestone(0), false);
const stock = Object.fromEntries(POWER_LIST.map((d) => [d.id, 3]));
stock.dinamite = 0;
assert.equal(chooseMilestonePower(stock, () => 0).id, 'dinamite', 'prêmio vai ao menor estoque');
const full = Object.fromEntries(POWER_LIST.map((d) => [d.id, POWER_STOCK_CAP]));
assert.equal(chooseMilestonePower(full), null, 'tudo cheio: sem poder (vira créditos)');

// Recorde: normalização anti-cheat e merge sem regredir.
assert.deepEqual(normalizeEndlessRecord({ bestWaves: 99999, bestLevel: 500, runs: -3 }), {
  bestWaves: 2000,
  bestLevel: 120,
  runs: 0,
  totalWaves: 0,
});
const merged = mergeEndlessRecords(
  { bestWaves: 30, bestLevel: 20, runs: 2, totalWaves: 50 },
  { bestWaves: 12, bestLevel: 80, runs: 5, totalWaves: 40 }
);
assert.equal(merged.bestWaves, 30);
assert.equal(merged.bestLevel, 20, 'nível do recorde acompanha o melhor');
assert.equal(merged.runs, 5);

// Save: onda paga delta, marco de 25 concede poder, recorde grava.
const save = new SaveManager();
save.data.credits = 0;
const run = { level: 50, wavesSurvived: 0, creditsAwarded: 0 };
for (let wave = 1; wave <= 25; wave++) {
  run.wavesSurvived = wave;
  const reward = save.recordEndlessWave(run, () => 0);
  if (wave === 25) assert.ok(reward.milestonePower, 'prêmio de poder na onda 25');
  else assert.equal(reward.milestonePower, null);
}
assert.equal(save.getCredits(), endlessCreditsEntitlement(50, 25), 'créditos = entitlement');
assert.equal(
  POWER_LIST.reduce((acc, d) => acc + save.getPowerStock(d.id), 0),
  1,
  'exatamente 1 poder de prêmio'
);
const { record, isNewRecord } = save.recordEndlessRun({ level: 50, wavesSurvived: 25 });
assert.equal(isNewRecord, true);
assert.equal(record.bestWaves, 25);
assert.equal(save.exportForCloud().endlessRecord.bestWaves, 25, 'recorde vai para a nuvem');
const again = save.recordEndlessRun({ level: 10, wavesSurvived: 3 });
assert.equal(again.isNewRecord, false);
assert.equal(again.record.bestWaves, 25, 'recorde não regride');
assert.equal(again.record.runs, 2);

// Modo Livre: entra, mas não grava recorde, créditos nem prêmio.
save.data.settings.freePlayUnlocked = true;
const creditsBefore = save.getCredits();
const freeRun = { level: 50, wavesSurvived: 25, creditsAwarded: 0 };
const freeReward = save.recordEndlessWave(freeRun, () => 0);
assert.equal(freeReward.creditsDelta, 0);
assert.equal(freeReward.milestonePower, null);
assert.equal(save.getCredits(), creditsBefore);
assert.equal(save.recordEndlessRun({ level: 50, wavesSurvived: 99 }).record.bestWaves, 25);

// Anti-cheat do servidor limita o recorde.
const sanitized = sanitizeProgressInput({
  endlessRecord: { bestWaves: 999999, bestLevel: 999, runs: 99999999, totalWaves: 99999999 },
});
assert.equal(sanitized.endlessRecord.bestWaves, 2000);
assert.equal(sanitized.endlessRecord.bestLevel, 120);

// Fluxo na UI: botão na vitória, derrota com recorde, acampamento mostra.
const html = read('index.html');
const main = read('src/main.js');
const hud = read('src/ui/HudController.js');
const wave = read('src/systems/WaveSystem.js');
assert.match(html, /id="btn-result-endless"/, 'opção sem limites ao vencer');
assert.match(main, /startEndless/, 'orquestrador inicia sem limites');
assert.match(main, /endless:waveCompleted/, 'prêmio a cada onda sobrevivida');
assert.match(hud, /Fim da corrida sem limites/, 'derrota mostra o fim da corrida');
assert.match(wave, /enableEndless/, 'ondas infinitas sob demanda');

console.log('✓ Testes do modo sem limites (escala, prêmio a cada 25, recorde) passaram!');
