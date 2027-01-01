import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ctxStub = new Proxy(
  {},
  {
    get: (_t, k) =>
      k === 'canvas'
        ? {}
        : k === 'createLinearGradient' || k === 'createRadialGradient'
          ? () => ({ addColorStop() {} })
          : () => {},
    set: () => true,
  }
);
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }),
};
globalThis.window = { matchMedia: () => ({ matches: false }) };

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { Tower, TOWER_LIST } = await import('../src/entities/Tower.js');
const { Enemy } = await import('../src/entities/Enemy.js');
const { countRenderMeshes } = await import('../src/scene/ToonMaterials.js');
const { ROAD_VISUAL_HALF_WIDTH, ROAD_INK_HALF_WIDTH } = await import('../src/scene/MapBuilder.js');
const { ROAD_PLACEMENT_CLEARANCE } = await import('../src/core/Coop.js');
const { VfxSystem } = await import('../src/systems/VfxSystem.js');
const { getRoadTexture, getCharacterAtlasTexture } =
  await import('../src/scene/ProceduralTextures.js');

// Estrada visual não ocupa a base do boneco na célula mais próxima.
assert.equal(ROAD_PLACEMENT_CLEARANCE, 1.92);
assert.ok(ROAD_VISUAL_HALF_WIDTH <= ROAD_PLACEMENT_CLEARANCE - 0.87, 'fita fora da base');
assert.ok(ROAD_INK_HALF_WIDTH < ROAD_PLACEMENT_CLEARANCE - 0.8, 'nanquim fora do boneco');
assert.ok(getRoadTexture('#e6d3a3', '#faf0d2'));
assert.ok(getCharacterAtlasTexture('volante', '#b06a28'));

const cell = { x: 0, z: 0, row: 0, col: 0, buildable: true, tower: null };
let towerMeshes = 0;
for (const def of TOWER_LIST) {
  const tower = new Tower({ typeId: def.id, cell });
  tower.updateVisual(0.05);
  const count = countRenderMeshes(tower.mesh);
  towerMeshes += count;
  assert.ok(count <= 42, `${def.id}: merge/contorno seletivo (${count} meshes)`);
  assert.ok(tower._hatGroup && tower._headGroup && tower._scarfTail, `${def.id}: vida secundária`);
}
const heroTower = new Tower({
  typeId: 'volante',
  cell,
  cosmetic: { hatColor: 0x123456, skinColor: 0x654321 },
  heroDef: {
    id: 'ze',
    name: 'Zé',
    cssColor: '#ffa812',
    deployCost: 100,
    statMultipliers: {},
    ability: null,
  },
});
assert.ok(countRenderMeshes(heroTower.mesh) <= 42, 'herói/skin com merge');

let enemyMeshes = 0;
for (const typeId of [
  'cabra',
  'coiteiro',
  'rifle',
  'couraceiro',
  'corredor_polvora',
  'meizinheiro',
  'chefe_bando',
  'chefe_regiao',
  'carro_boi',
]) {
  const enemy = new Enemy({
    typeId,
    stats: { hp: 100, speed: 1, armor: 0, reward: 1, damage: 1 },
    routeIndex: 0,
  });
  const count = countRenderMeshes(enemy.mesh);
  enemyMeshes += count;
  assert.ok(count <= 55, `${typeId}: merge de mob (${count} meshes)`);
}

const scene = {
  children: [],
  add(o) {
    this.children.push(o);
  },
  remove(o) {
    this.children = this.children.filter((c) => c !== o);
  },
};
const vfx = new VfxSystem(scene);
vfx.spawnExplosion(0, 0, 1.5);
vfx.spawnFootDust(0, 0);
vfx.spawnMuzzleFlash(0, 1, 0);
assert.ok(
  scene.children.some((o) => o.isSprite),
  'VFX em sprites cartoon em pool'
);
vfx.update(1);

const mapBuilder = read('src/scene/MapBuilder.js');
for (const token of [
  'road_ribbon',
  'road_margin_stones_instanced',
  'road_margin_tufts_instanced',
  'fence_posts_instanced',
  'ROAD_PLACEMENT_CLEARANCE',
]) {
  assert.ok(mapBuilder.includes(token), `mapa tem ${token}`);
}
const toon = read('src/scene/ToonMaterials.js');
assert.ok(toon.includes('mergeStaticChildren') && toon.includes('toonRim'), 'merge + shader toon');
assert.ok(read('index.html').includes('v0.3.5 · estrada definida'), 'marcador novo');
assert.ok((mapBuilder.match(/THREE\.DoubleSide/g) || []).length >= 3, 'estrada nunca some por face');
assert.ok(!mapBuilder.includes('Rio seco cortando') && !mapBuilder.includes('Rachaduras discretas'), 'sem faixa esfumaçada nem riscos pretos');
const roadTex = read('src/scene/ProceduralTextures.js');
assert.ok(roadTex.includes("grad.addColorStop(0, '#3a2110')"), 'borda escura grossa na textura');
assert.ok(read('src/ui/styles/cordel.css').includes('v0.3.5: HUD/cartas sempre dentro da viewport'), 'HUD contido');
console.log(
  `test-visual-mockup: estrada fora da base, bonecos/mobs legíveis, VFX sprites OK (torres ${towerMeshes} meshes/10, mobs ${enemyMeshes} meshes/9)`
);
