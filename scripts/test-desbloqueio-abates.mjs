import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;
globalThis.document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () =>
      new Proxy({}, { get: (_t, k) => (k === 'canvas' ? {} : () => ({ addColorStop() {} })) }),
    style: {},
  }),
};

const { TOWER_DEFS, TOWER_LIST } = await import('../src/entities/Tower.js');
const { CHARACTER_UNLOCK_KILL_COSTS, killBalance, normalizeKillsSpent } =
  await import('../src/core/CharacterUnlocks.js');
const { SaveManager } = await import('../src/storage/SaveManager.js');
const { sanitizeProgressInput } = await import('../server/security.mjs');
const { COOP_TOWER_CATALOG } = await import('../src/core/Coop.js');
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Tabela escalando, exemplo do Ramon: 1.000 / 3.000 / 5.000…
assert.deepEqual(CHARACTER_UNLOCK_KILL_COSTS, {
  arrependido: 1000,
  luneta: 3000,
  sanfoneiro: 5000,
  cisterna: 8000,
  curandeira: 12000,
  lampiao: 20000,
});
for (const [id, cost] of Object.entries(CHARACTER_UNLOCK_KILL_COSTS)) {
  assert.equal(TOWER_DEFS[id].unlockKillCost, cost, `${id} custo em abates na def`);
  assert.equal(COOP_TOWER_CATALOG[id].unlockKillCost, cost, `${id} custo em abates no coop`);
  assert.ok(TOWER_DEFS[id].unlockCreditCost > 0, `${id} mantém alternativa em créditos`);
}

// Nomes curtos legíveis: no máximo 10 caracteres, sem partir na carta.
for (const def of TOWER_LIST) {
  assert.ok(def.shortName.length <= 10, `${def.id}: nome curto "${def.shortName}" cabe na carta`);
  assert.ok(!def.shortName.includes(' '), `${def.id}: nome curto sem espaço`);
}
const css = read('src/ui/styles/cordel.css');
assert.match(
  css,
  /\.tower-name,\s*\.camp-hero-name \{[^}]*white-space: nowrap/,
  'nome sem quebrar'
);
assert.match(css, /word-break: normal/, 'sem partir palavra');

// Saldo = total - gastos; gasto nunca acima do total.
assert.equal(killBalance(4500, 1000), 3500);
assert.equal(killBalance(100, 99999), 0);
assert.equal(normalizeKillsSpent(-5, 100), 0);
assert.equal(normalizeKillsSpent(99999, 100), 100);

// Fluxo: 1.000 abates libera o Rebelde e consome; total/ranking intactos.
store.clear();
const save = new SaveManager();
save.data.stats.totalKills = 4500;
assert.equal(save.getKillBalance(), 4500);
let result = save.unlockCharacterWithKills('arrependido');
assert.equal(result.ok, true);
assert.equal(result.balance, 3500);
assert.equal(save.data.stats.totalKills, 4500, 'total histórico não cai');
assert.equal(save.data.stats.killsSpent, 1000);
assert.equal(save.isTowerUnlocked(TOWER_DEFS.arrependido), true);
result = save.unlockCharacterWithKills('arrependido');
assert.equal(result.reason, 'already-unlocked', 'não cobra duplicado');
assert.equal(save.getKillBalance(), 3500);
result = save.unlockCharacterWithKills('luneta');
assert.equal(result.ok, true, '3.000 libera a Luneta');
assert.equal(save.getKillBalance(), 500);
result = save.unlockCharacterWithKills('sanfoneiro');
assert.equal(result.reason, 'insufficient-kills');
assert.equal(result.missing, 4500);
assert.equal(save.unlockCharacterWithKills('volante').reason, 'not-purchasable');
assert.equal(save.unlockCharacterWithKills('hack').reason, 'not-purchasable');

// Quem já liberou por conquista não paga abates.
save.data.stats.totalKills = 50000;
save.data.achievements.unlocked['nivel-85'] = new Date().toISOString();
assert.equal(save.unlockCharacterWithKills('lampiao').reason, 'already-unlocked');

// Abates de desafio e coop entram no saldo; Modo Livre não.
const before = save.getKillBalance();
save.recordDailyResult({
  date: '2026-12-29',
  result: 'victory',
  wavesCleared: 10,
  stars: 3,
  livesRemaining: 10,
  kills: 321,
  durationSec: 300,
});
assert.equal(save.getKillBalance(), before + 321, 'desafio soma abates');
save.noteCoopMatch({ players: 2, victory: true, kills: 654 });
assert.equal(save.getKillBalance(), before + 321 + 654, 'coop soma abates');
save.data.settings.freePlayUnlocked = true;
save.noteCoopMatch({ players: 2, victory: true, kills: 999 });
save.recordDailyResult({
  date: '2026-12-28',
  result: 'victory',
  wavesCleared: 10,
  stars: 3,
  livesRemaining: 10,
  kills: 999,
  durationSec: 300,
});
assert.equal(save.getKillBalance(), before + 321 + 654, 'Modo Livre não soma');
save.data.settings.freePlayUnlocked = false;

// Nuvem: gasto monotônico, saldo não ressuscita; anti-cheat corta gasto > total.
store.clear();
const cloudSave = new SaveManager();
cloudSave.applyCloudProgress({
  stats: { totalKills: 4500, killsSpent: 4000 },
  shopUnlocks: { characters: { arrependido: true, luneta: true } },
});
assert.equal(cloudSave.getKillBalance(), 500, 'merge nuvem mantém saldo gasto');
const sanitized = sanitizeProgressInput({ stats: { totalKills: 2000, killsSpent: 999999 } });
assert.equal(sanitized.killsSpent, 2000, 'servidor corta killsSpent acima do total');
assert.equal(sanitizeProgressInput({ stats: { totalKills: 2000, killsSpent: -3 } }).killsSpent, 0);
assert.match(read('db/migrations/008_kills_spent.sql'), /kills_spent/, 'migration idempotente');
assert.match(read('server.mjs'), /kills_spent = LEAST\(GREATEST/, 'servidor nunca regride gasto');

// Na fase só cadeado/bloqueado; detalhe e botões só no acampamento.
const dock = read('src/ui/TowerMenu.js');
assert.ok(dock.includes('🔒 Bloqueado'), 'carta da fase só bloqueado');
assert.ok(
  !dock.includes('unlockKillCost') && !dock.includes('unlockCreditCost'),
  'sem custo na fase'
);
assert.ok(!dock.includes('unlockLabel'), 'sem meta na fase');
const camp = read('src/ui/CampMenu.js');
assert.ok(camp.includes('data-unlock-kills'), 'botão de abates no acampamento');
assert.ok(camp.includes('abates p/ liberar'), 'saldo na carteira do acampamento');
assert.ok(camp.includes('data-buy-character'), 'alternativa em créditos continua');
assert.match(read('src/main.js'), /insufficient-kills/, 'aviso de abates faltando');

console.log('✓ Desbloqueio por abates, nomes curtos e carta limpa na fase OK');
