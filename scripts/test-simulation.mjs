import assert from 'node:assert/strict';
import { EventBus, GameState } from '../src/core/index.js';
import { EconomySystem } from '../src/systems/EconomySystem.js';
import { SaveManager } from '../src/storage/SaveManager.js';
import { TOWER_DEFS, MAX_OVERCHARGE_RANK } from '../src/entities/Tower.js';
import { computeEnemyStats } from '../src/campaign/BalanceCurves.js';
import { MODIFIERS } from '../src/campaign/Modifiers.js';

// 1. Economia em Réis e venda 70%
const bus = new EventBus();
const state = new GameState(bus);
state.resetForLevel({ level: 1, lives: 20, reis: 200 });
const eco = new EconomySystem({ gameState: state, eventBus: bus, soundManager: null });

assert.equal(eco.purchase(60), true);
assert.equal(state.reis, 140);
assert.equal(eco.purchase(500), false);
assert.equal(state.reis, 140);

const fakeTower = {
  totalInvested: 60 + 75,
  getSellValue() {
    return Math.round(this.totalInvested * 0.7);
  },
};
const refund = eco.refundTowerSale(fakeTower);
assert.equal(refund, Math.round(135 * 0.7));
assert.equal(state.reis, 140 + refund);

// 2. Definições de torres: todas possuem 2 especializações válidas e sobrecarga
for (const def of Object.values(TOWER_DEFS)) {
  const specs = Object.values(def.specs);
  assert.equal(specs.length, 2, `Torre ${def.id} deve ter 2 especializações`);
  assert.ok(def.cost > 0 && def.upgradeCosts.length === 2);
  assert.ok(def.specCost > 0 && def.overchargeBaseCost > 0);
}
assert.equal(MAX_OVERCHARGE_RANK, 5);

// 3. Modificador Couro Curtido aplica 25% de resistência balística
const statsNormal = computeEnemyStats('cabra', 40, 5, null);
const statsResist = computeEnemyStats('cabra', 40, 5, MODIFIERS.ballistic_resist);
assert.equal(statsNormal.ballisticResist, 0);
assert.equal(statsResist.ballisticResist, 0.25);

// 4. SaveManager com mock de localStorage (progresso, estrelas sem regressão, reset)
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};

const save = new SaveManager();
assert.equal(save.getUnlockedLevel(), 1);
assert.equal(save.getTotalStars(), 0);

save.recordVictory({ level: 1, stars: 3, kills: 42, bossKills: 2 });
assert.equal(save.getUnlockedLevel(), 2);
assert.equal(save.getStars(1), 3);

// Rejogar com menos estrelas não pode regredir o recorde
save.recordVictory({ level: 1, stars: 1, kills: 10, bossKills: 1 });
assert.equal(save.getStars(1), 3, 'Estrelas não podem regredir ao rejogar nível');

// Reload do localStorage preserva tudo
const saveReloaded = new SaveManager();
assert.equal(saveReloaded.getUnlockedLevel(), 2);
assert.equal(saveReloaded.getStars(1), 3);
assert.equal(saveReloaded.data.stats.totalKills, 52);

// Modo livre desbloqueia os 100 níveis
saveReloaded.updateSettings({ freePlayUnlocked: true });
assert.equal(saveReloaded.getUnlockedLevel(), 100);

saveReloaded.resetAll();
assert.equal(saveReloaded.getUnlockedLevel(), 1);
assert.equal(saveReloaded.getTotalStars(), 0);

console.log('✓ Testes de simulação, economia, torres e SaveManager passaram com sucesso!');
