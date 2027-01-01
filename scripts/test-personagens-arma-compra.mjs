import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Canvas/localStorage mínimos para importar o jogo em Node.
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
globalThis.window = globalThis;

const THREE = await import('three');
const { TOWER_DEFS, TOWER_LIST, Tower, getCharacterRigSpec } =
  await import('../src/entities/Tower.js');
const {
  CHARACTER_UNLOCK_CREDIT_COSTS,
  PURCHASABLE_CHARACTER_IDS,
  normalizePurchasedCharacters,
  mergePurchasedCharacters,
} = await import('../src/core/CharacterUnlocks.js');
const { SaveManager } = await import('../src/storage/SaveManager.js');
const { sanitizeProgressInput, mergeShopUnlocks } = await import('../server/security.mjs');
const { COOP_TOWER_CATALOG } = await import('../src/core/Coop.js');
const { CoopService } = await import('../server/coop.mjs');
const { RateLimiter } = await import('../server/security.mjs');

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// --- Geometria/pegada dos 10: arma fora do corpo em evolução e recoil ---
for (const def of TOWER_LIST) {
  const rig = getCharacterRigSpec(def.id);
  assert.ok(rig.weaponRearZ > rig.bodyFrontZ + 0.08, `${def.id}: folga arma-corpo no rig`);
  for (const grip of rig.grips) {
    assert.ok(grip[2] > rig.bodyFrontZ + 0.15, `${def.id}: pegada à frente do corpo`);
  }
  for (const evolved of [false, true]) {
    const hero = new Tower({ typeId: def.id, cell: { x: 0, z: 0 } });
    if (evolved) {
      hero.upgrade();
      hero.upgrade();
      hero.specialize(Object.keys(def.specs)[0]);
      hero.overcharge();
    }
    hero.triggerRecoil();
    for (let i = 0; i < 45; i++) hero.updateVisual(1 / 60);
    hero.mesh.updateMatrixWorld(true);
    const weaponBox = new THREE.Box3().setFromObject(hero._weapon);
    assert.ok(
      weaponBox.min.z > rig.bodyFrontZ + 0.04,
      `${def.id} ${evolved ? 'evoluído' : 'nível 1'}: arma fora do corpo (${weaponBox.min.z.toFixed(3)} > ${rig.bodyFrontZ})`
    );
    hero._hands.forEach((hand, i) => {
      assert.ok(
        hand.position.distanceTo(hero._currentGrips[i]) < 0.001,
        `${def.id}: mão ${i} exatamente na pegada`
      );
      assert.ok(hand.position.z > rig.bodyFrontZ + 0.12, `${def.id}: mão à frente do torso`);
    });
    let nodes = 0;
    hero.mesh.traverse(() => nodes++);
    assert.ok(nodes <= 90, `${def.id}: nós sob controle (${nodes})`);
  }
}

// Canhão à frente e artilheiro atrás; laço acima/à frente, longe da cabeça.
const cannon = new Tower({ typeId: 'canhao', cell: { x: 0, z: 0 } });
assert.ok(cannon._body.position.z < -0.12, 'artilheiro recuado atrás do canhão');
assert.ok(cannon._weapon.position.z > 0.75, 'canhão bem à frente');
const vaqueiro = new Tower({ typeId: 'lacador', cell: { x: 0, z: 0 } });
vaqueiro.mesh.updateMatrixWorld(true);
const lassoBox = new THREE.Box3().setFromObject(vaqueiro._lassoRing);
assert.ok(lassoBox.min.y > 1.35, 'laço acima da cabeça, não nela');
assert.ok(lassoBox.min.z > 0.38, 'laço à frente do corpo');
assert.ok(vaqueiro._currentGrips[1].y > 1.0, 'mão direita levantada segurando o laço');

// Recoil elástico assenta e mira suave está no combate.
const shooter = new Tower({ typeId: 'volante', cell: { x: 0, z: 0 } });
shooter.triggerRecoil();
let peak = 0;
for (let i = 0; i < 180; i++) {
  shooter.updateVisual(1 / 60);
  peak = Math.max(peak, shooter._recoil);
}
assert.ok(peak > 0.2 && peak < 0.75, `recoil visível e limitado (${peak.toFixed(2)})`);
assert.ok(Math.abs(shooter._recoil) < 0.02, 'recoil assenta');
assert.match(read('src/systems/CombatSystem.js'), /1 - Math\.exp\(-dt \* 11\)/, 'mira suave');

// --- Preços altos, escalando com poder/nível ---
assert.deepEqual(CHARACTER_UNLOCK_CREDIT_COSTS, {
  arrependido: 650,
  luneta: 1100,
  sanfoneiro: 1400,
  cisterna: 1900,
  curandeira: 2400,
  lampiao: 4200,
});
for (const id of PURCHASABLE_CHARACTER_IDS) {
  assert.equal(TOWER_DEFS[id].unlockCreditCost, CHARACTER_UNLOCK_CREDIT_COSTS[id]);
  assert.equal(COOP_TOWER_CATALOG[id].unlockCreditCost, CHARACTER_UNLOCK_CREDIT_COSTS[id]);
}

// --- Compra: saldo, duplicidade, conquista grátis e Modo Livre ---
store.clear();
const save = new SaveManager();
save.data.credits = 649;
let result = save.buyCharacter('arrependido');
assert.equal(result.ok, false);
assert.equal(result.reason, 'insufficient-credits');
assert.equal(result.missing, 1);
assert.equal(save.getCredits(), 649, 'sem saldo não cobra');
assert.equal(save.isTowerUnlocked(TOWER_DEFS.arrependido), false);

save.data.credits = 650;
result = save.buyCharacter('arrependido');
assert.equal(result.ok, true);
assert.equal(save.getCredits(), 0);
assert.equal(save.isTowerUnlocked(TOWER_DEFS.arrependido), true);
result = save.buyCharacter('arrependido');
assert.equal(result.reason, 'already-unlocked');
assert.equal(save.getCredits(), 0, 'não cobra duplicado');

save.data.credits = 5000;
save.data.achievements.unlocked['nivel-25'] = new Date().toISOString();
result = save.buyCharacter('luneta');
assert.equal(result.reason, 'already-unlocked', 'conquista libera grátis');
assert.equal(save.getCredits(), 5000);
save.data.settings.freePlayUnlocked = true;
assert.equal(save.isTowerUnlocked(TOWER_DEFS.lampiao), true, 'Modo Livre libera tudo');
assert.equal(save.buyCharacter('lampiao').reason, 'already-unlocked');
assert.equal(save.getCredits(), 5000, 'Modo Livre não compra');
save.data.settings.freePlayUnlocked = false;
assert.equal(save.buyCharacter('volante').reason, 'not-purchasable');
assert.equal(save.buyCharacter('hack').reason, 'not-purchasable');

// Persistência local, exportação e merge com nuvem sem regredir.
const exported = save.exportForCloud();
assert.equal(exported.shopUnlocks.characters.arrependido, true);
const reloaded = new SaveManager();
assert.equal(reloaded.isTowerUnlocked(TOWER_DEFS.arrependido), true, 'compra persiste local');
reloaded.applyCloudProgress({
  shopUnlocks: { characters: { lampiao: true, hack: true } },
});
assert.equal(reloaded.hasPurchasedCharacter('arrependido'), true, 'merge não perde compra');
assert.equal(reloaded.hasPurchasedCharacter('lampiao'), true, 'compra da nuvem entra');
assert.equal(reloaded.hasPurchasedCharacter('hack'), false, 'id inválido fora');
assert.deepEqual(normalizePurchasedCharacters({ lampiao: true, volante: true, x: true }), {
  lampiao: true,
});
assert.deepEqual(mergePurchasedCharacters({ luneta: true }, { lampiao: true }), {
  luneta: true,
  lampiao: true,
});

// --- Servidor: whitelist, merge e coop reconhece compra no banco ---
const sanitized = sanitizeProgressInput({
  shopUnlocks: {
    characters: { lampiao: true, volante: true, hack: true, luneta: 'sim' },
  },
});
assert.deepEqual(sanitized.shopUnlocks.characters, { lampiao: true });
const merged = mergeShopUnlocks(
  { characters: { arrependido: true }, village: { village_hp: 2 } },
  { characters: { lampiao: true }, village: { village_hp: 1 } }
);
assert.deepEqual(merged.characters, { arrependido: true, lampiao: true });
assert.equal(merged.village.village_hp, 2);

const limiter = () => new RateLimiter({ windowMs: 60_000, max: 100 });
const service = new CoopService({
  query: async () => ({
    rows: [
      {
        achievements_json: {},
        shop_unlocks_json: { characters: { lampiao: true, hack: true } },
        power_stock_json: {},
        unlocked_level: 1,
      },
    ],
  }),
  isDbReady: () => true,
  createLimiter: limiter(),
  joinLimiter: limiter(),
  actionLimiter: limiter(),
});
assert.equal(await service._validateTowerUnlock('u1', 'lampiao'), true, 'coop aceita comprado');
assert.equal(await service._validateTowerUnlock('u1', 'curandeira'), false, 'coop barra bloqueado');
assert.equal(await service._validateTowerUnlock('u1', 'volante'), true, 'básico livre no coop');

// UI mostra preço e requisito; saldo insuficiente avisa no fluxo principal.
assert.match(read('src/ui/CampMenu.js'), /data-buy-character/, 'botão de compra no acampamento');
assert.ok(!read('src/ui/TowerMenu.js').includes('unlockCreditCost'), 'na fase só cadeado, sem preço');
assert.match(read('src/main.js'), /insufficient-credits/, 'aviso de saldo insuficiente');
assert.match(read('src/ui/styles/cordel.css'), /\.camp-hero-buy/, 'botão de compra estilizado');

console.log('✓ Personagens: arma fora do corpo, pegadas, fluidez e compra com créditos OK');
