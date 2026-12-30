import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Canvas 2D mínimo para texturas procedurais em Node.
const ctxStub = new Proxy(
  {},
  {
    get: (_t, k) => (k === 'canvas' ? {} : () => ({ addColorStop() {} })),
    set: () => true,
  }
);
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }),
};
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { TOWER_DEFS, TOWER_LIST, computeTowerStats } = await import('../src/entities/Tower.js');
const { POWER_DEFS, POWER_LIST, POWER_STOCK_CAP, normalizePowerStock, mergePowerStocks } =
  await import('../src/core/Powers.js');
const { SaveManager } = await import('../src/storage/SaveManager.js');
const { sanitizeProgressInput } = await import('../server/security.mjs');
const { ACHIEVEMENTS } = await import('../src/core/Achievements.js');
const { GameState, GAME_PHASE } = await import('../src/core/GameState.js');
const { EventBus } = await import('../src/core/EventBus.js');
const { CombatSystem } = await import('../src/systems/CombatSystem.js');

// 10 personagens, atalhos 1-9 e 0, liberação progressiva visível.
assert.equal(TOWER_LIST.length, 10);
assert.deepEqual(
  TOWER_LIST.map((d) => d.shortcut),
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
);
assert.equal(TOWER_DEFS.arrependido.unlockAchievementId, 'nivel-10');
assert.equal(TOWER_DEFS.sanfoneiro.unlockAchievementId, 'nivel-35');
assert.equal(TOWER_DEFS.curandeira.unlockAchievementId, 'nivel-65');
assert.equal(TOWER_DEFS.lampiao.unlockAchievementId, 'nivel-85');
assert.equal(TOWER_DEFS.lampiao.maxPerMatch, 1, 'Lampião único por partida');
assert.ok(TOWER_DEFS.lampiao.cost >= 400, 'herói caríssimo');
for (const def of TOWER_LIST.filter((d) => d.unlockAchievementId))
  assert.ok(def.unlockLabel, `${def.id} mostra requisito`);

// Papéis novos: buff, cura e herói.
const buff = computeTowerStats(TOWER_DEFS.sanfoneiro, 3, 'forro_pesado');
assert.ok(buff.buffFireRate >= 0.3, 'sanfoneiro buffa cadência');
const heal = computeTowerStats(TOWER_DEFS.curandeira, 3, 'reza_forte');
assert.ok(heal.healPerSec >= 0.1, 'curandeira recupera vidas');
assert.ok(computeTowerStats(TOWER_DEFS.arrependido, 1).fireRate >= 3, 'dois revólveres rápidos');

// Poderes: catálogo, preços em créditos e cooldowns.
assert.equal(POWER_LIST.length, 5);
for (const def of POWER_LIST) {
  assert.ok(def.creditCost >= 25 && def.creditCost <= 60, `${def.id} preço são`);
  assert.ok(def.cooldownSec >= 10 && def.cooldownSec <= 35, `${def.id} cooldown são`);
}
assert.equal(POWER_DEFS.dinamite.needsTarget, true);
assert.equal(POWER_DEFS.fogueira_sao_joao.needsTarget, true);
assert.equal(POWER_DEFS.chuva_de_balas.needsTarget, false);

// Estoque: normalização anti-cheat e merge sem regredir.
assert.deepEqual(normalizePowerStock({ dinamite: 99, hack: 5, poeira_do_sertao: -2 }), {
  chuva_de_balas: 0,
  poeira_do_sertao: 0,
  reforco_volante: 0,
  dinamite: POWER_STOCK_CAP,
  fogueira_sao_joao: 0,
});
assert.equal(mergePowerStocks({ dinamite: 2 }, { dinamite: 5 }).dinamite, 5);

// Compra/consumo com créditos; Modo Livre não gasta.
const save = new SaveManager();
save.data.credits = 100;
assert.equal(save.buyPower('dinamite'), true);
assert.equal(save.getCredits(), 100 - POWER_DEFS.dinamite.creditCost);
assert.equal(save.getPowerStock('dinamite'), 1);
assert.equal(save.consumePower('dinamite'), true);
assert.equal(save.getPowerStock('dinamite'), 0);
assert.equal(save.consumePower('dinamite'), false, 'sem estoque não usa');
save.data.settings.freePlayUnlocked = true;
assert.equal(save.consumePower('dinamite'), true, 'Modo Livre libera sem gastar');
assert.equal(save.getPowerStock('dinamite'), 0);
save.data.settings.freePlayUnlocked = false;
save.data.credits = 0;
assert.equal(save.buyPower('chuva_de_balas'), false, 'sem créditos não compra');
assert.equal(save.exportForCloud().powerStock.dinamite, 0);

// Anti-cheat do servidor aceita novos ids e limita estoque.
const sanitized = sanitizeProgressInput({
  powerStock: { dinamite: 500, invasor: 9 },
  shopUnlocks: { towers: { 'tower:lampiao:lvl3': true, 'tower:sanfoneiro:spec': true, 'tower:hack:lvl3': true } },
});
assert.equal(sanitized.powerStock.dinamite, POWER_STOCK_CAP);
assert.equal(sanitized.powerStock.invasor, undefined);
assert.equal(sanitized.shopUnlocks.towers['tower:lampiao:lvl3'], true);
assert.equal(sanitized.shopUnlocks.towers['tower:hack:lvl3'], undefined);

// Conquistas novas existem.
for (const id of ['nivel-35', 'nivel-65', 'nivel-85', 'bando-dez', 'primeiro-poder', 'poderes-25']) {
  assert.ok(ACHIEVEMENTS.some((d) => d.id === id), `conquista ${id}`);
}

// Combate: chuva fere todos, poeira congela, dinamite mira, fogueira queima,
// reforço atira, curandeira cura e sanfoneiro acelera aliado.
function fakeEnemy(x, z, hp = 1000) {
  return {
    hp,
    maxHp: hp,
    alive: true,
    isBoss: false,
    reachedVillage: false,
    progress: x,
    mesh: { position: { x, y: 0, z } },
    stunned: 0,
    slowed: 0,
    burned: 0,
    takeDamage(dmg) {
      this.hp -= dmg;
      return { dealt: dmg, killed: this.hp <= 0 };
    },
    applyStun(s) {
      this.stunned = s;
    },
    applySlow(f, s) {
      this.slowed = Math.max(this.slowed, f * s);
    },
    applyBurn(dps, s) {
      this.burned = dps * s;
    },
  };
}
const eventBus = new EventBus();
const gameState = new GameState(eventBus);
gameState.setPhase(GAME_PHASE.PLAYING);
gameState.lives = 10;
gameState.maxLives = 20;
const combat = new CombatSystem({
  scene: { add() {} },
  soundManager: { playPower() {}, playShoot() {} },
  vfxSystem: {
    spawnExplosion() {},
    spawnRing() {},
    spawnHitSpark() {},
    spawnMuzzleFlash() {},
  },
  floatingTextSystem: { spawn() {} },
  economySystem: { rewardKill: () => 0 },
  eventBus,
  gameState,
});
const enemies = [fakeEnemy(0, 0), fakeEnemy(5, 5)];
assert.equal(combat.applyPower(POWER_DEFS.chuva_de_balas, enemies, 40, null), 2);
assert.ok(enemies.every((e) => e.hp < 1000), 'chuva fere a horda toda');
combat.applyPower(POWER_DEFS.poeira_do_sertao, enemies, 40, null);
assert.ok(enemies.every((e) => e.stunned > 0 && e.slowed > 0), 'poeira congela e atrasa');
const hpBefore = enemies[0].hp;
combat.applyPower(POWER_DEFS.dinamite, enemies, 40, { x: 0, z: 0 });
assert.ok(enemies[0].hp < hpBefore - 200, 'dinamite explode onde tocou');
combat.applyPower(POWER_DEFS.fogueira_sao_joao, enemies, 40, { x: 0, z: 0 });
combat.update(0.6, [], enemies);
assert.ok(enemies[0].burned > 0, 'fogueira queima a área');
combat.applyPower(POWER_DEFS.reforco_volante, enemies, 40, null);
const hpReinforce = enemies[1].hp;
for (let i = 0; i < 10; i++) combat.update(0.4, [], enemies);
assert.ok(enemies[1].hp < hpReinforce, 'reforço da volante atira sozinho');

// Curandeira cura a vila aos poucos; sanfoneiro buffa aliado no alcance.
const healer = {
  typeId: 'curandeira',
  x: 0,
  z: 0,
  stats: computeTowerStats(TOWER_DEFS.curandeira, 3, 'reza_forte'),
  cooldown: 999,
  updateVisual() {},
  setTarget() {},
};
for (let i = 0; i < 20; i++) combat.update(0.5, [healer], []);
assert.ok(gameState.lives > 10, `vila recuperou vidas (${gameState.lives})`);
assert.ok(gameState.lives <= 20, 'cura não passa do máximo');

// Menu/batalha limpa: estrutura presente no HTML/CSS/fluxo.
const html = read('index.html');
const css = read('src/ui/styles/cordel.css');
const main = read('src/main.js');
const camp = read('src/ui/CampMenu.js');
assert.match(html, /id="camp-menu"/, 'tela do acampamento');
assert.match(html, /id="btn-exit-camp"/, 'sair para o menu na lateral');
assert.match(html, /id="btn-speed-cycle"/, 'velocidade na lateral');
assert.match(html, /id="btn-pause-side"/, 'pausa na lateral');
assert.match(html, /id="power-bar"/, 'poderes em estoque na lateral');
assert.match(html, /id="btn-result-camp"/, 'resultado volta ao acampamento');
assert.match(html, /1–0: Personagens/, 'dica com 10 atalhos');
assert.match(css, /prefers-reduced-motion/, 'animação respeita reduced motion');
assert.match(css, /\.camp-flame/, 'fogueira animada');
assert.match(css, /#game-root\.in-camp/, 'acampamento esconde HUD da batalha');
assert.match(main, /showCamp\(initialLevel\)/, 'abrir o jogo cai no acampamento');
assert.match(main, /startBattleLevel/, 'iniciar nível sai do menu');
assert.match(main, /maxPerMatch/, 'limite do Lampião imposto');
assert.match(camp, /data-camp-shop/, 'feitiços compram na Armaria, botão no acampamento');
assert.match(camp, /prévia|inimigos/, 'prévia da horda no menu');

console.log('✓ Testes do acampamento, 10 personagens e poderes passaram com sucesso!');
