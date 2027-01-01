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
const { HERO_DEFS } = await import('../src/core/Expansion.js');
const { VfxSystem } = await import('../src/systems/VfxSystem.js');
const { getRoadTexture, getCharacterAtlasTexture } =
  await import('../src/scene/ProceduralTextures.js');

// Estrada visual não ocupa a base do boneco na célula mais próxima.
assert.equal(ROAD_PLACEMENT_CLEARANCE, 1.92);
assert.ok(ROAD_VISUAL_HALF_WIDTH <= ROAD_PLACEMENT_CLEARANCE - 0.64, 'fita fora da base');
assert.ok(ROAD_INK_HALF_WIDTH < ROAD_PLACEMENT_CLEARANCE - 0.64, 'nanquim fora do boneco');
assert.ok(getRoadTexture('#e6d3a3', '#faf0d2'));
assert.ok(getCharacterAtlasTexture('volante', '#b06a28'));

const cell = { x: 0, z: 0, row: 0, col: 0, buildable: true, tower: null };
let towerMeshes = 0;
for (const def of TOWER_LIST) {
  const tower = new Tower({ typeId: def.id, cell });
  tower.updateVisual(0.05);
  const count = countRenderMeshes(tower.mesh);
  towerMeshes += count;
  assert.ok(count <= 12, `${def.id}: sprite desenhado enxuto (${count} meshes)`);
  assert.ok(tower._drawnSprite?.plane?.name === 'drawn_character_plane', `${def.id}: boneco desenhado`);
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
assert.ok(countRenderMeshes(heroTower.mesh) <= 12 && heroTower._drawnSprite, 'herói/skin desenhado');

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
  assert.ok(count <= 8 && enemy._drawnSprite, `${typeId}: mob desenhado (${count} meshes)`);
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
assert.ok(read('index.html').includes('v0.3.23 · inimigos diferentes'), 'marcador novo');
assert.ok((mapBuilder.match(/THREE\.DoubleSide/g) || []).length >= 3, 'estrada nunca some por face');
assert.ok(!mapBuilder.includes('Rio seco cortando') && !mapBuilder.includes('Rachaduras discretas'), 'sem faixa esfumaçada nem riscos pretos');
const roadTex = read('src/scene/ProceduralTextures.js');
assert.ok(roadTex.includes('road_flagstones_v4') && roadTex.includes('lajes grandes'), 'estrada de lajes grandes de pedra');
assert.ok(read('src/ui/styles/cordel.css').includes('v0.3.5: HUD/cartas sempre dentro da viewport'), 'HUD contido');
// Frames, flip pela mira/marcha e morte desenhada.
{
  const t = new Tower({ typeId: 'volante', cell });
  assert.ok(Math.abs(t._drawnSprite.plane.scale.x) <= 2.1, 'Volante cabe na célula sem invadir a pedra');
  assert.ok(t._drawnSprite.plane.scale.y <= 3.63, 'altura do Volante proporcional à célula');
  const v = new Tower({ typeId: 'lacador', cell });
  assert.equal(Math.abs(v._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Vaqueiro no mesmo tamanho do Volante aprovado');
  assert.equal(v._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura do Vaqueiro igual à do Volante');
  v.triggerRecoil();
  v.updateVisual(0.016);
  assert.equal(v._drawnSprite.frame, 'shoot', 'frame de laço do Vaqueiro');
  const b = new Tower({ typeId: 'bacamarte', cell });
  assert.equal(Math.abs(b._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Bacamarte no mesmo tamanho dos aprovados');
  assert.equal(b._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura do Bacamarte igual à dos aprovados');
  b.triggerRecoil();
  b.updateVisual(0.016);
  assert.equal(b._drawnSprite.frame, 'shoot', 'frame de tiro do Bacamarte');
  const r = new Tower({ typeId: 'arrependido', cell });
  assert.equal(Math.abs(r._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Rebelde no mesmo tamanho dos aprovados');
  assert.equal(r._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura do Rebelde igual à dos aprovados');
  r.triggerRecoil();
  r.updateVisual(0.016);
  assert.equal(r._drawnSprite.frame, 'shoot', 'frame de tiro do Rebelde');
  const be = new Tower({ typeId: 'cisterna', cell });
  assert.equal(Math.abs(be._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Beato no mesmo tamanho dos aprovados');
  assert.equal(be._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura do Beato igual à dos aprovados');
  be.triggerRecoil();
  be.updateVisual(0.016);
  assert.equal(be._drawnSprite.frame, 'shoot', 'frame de cajado do Beato');
  const sa = new Tower({ typeId: 'sanfoneiro', cell });
  assert.equal(Math.abs(sa._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Sanfona no mesmo tamanho dos aprovados');
  assert.equal(sa._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura da Sanfona igual à dos aprovados');
  sa._animTime = 0;
  sa.updateVisual(0.016);
  assert.equal(sa._drawnSprite.frame, 'idle0', 'fole da Sanfona fechando');
  sa._animTime = 0.55;
  sa.updateVisual(0.016);
  assert.equal(sa._drawnSprite.frame, 'idle2', 'fole da Sanfona abrindo');
  sa.triggerRecoil();
  sa.updateVisual(0.016);
  assert.equal(sa._drawnSprite.frame, 'shoot', 'frame de sanfona aberta no tiro');
  const ca = new Tower({ typeId: 'canhao', cell });
  assert.equal(Math.abs(ca._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Canhão no mesmo tamanho dos aprovados');
  assert.equal(ca._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura do Canhão igual à dos aprovados');
  ca.triggerRecoil();
  ca.updateVisual(0.016);
  assert.equal(ca._drawnSprite.frame, 'shoot', 'frame de tiro do Canhão');
  const cu = new Tower({ typeId: 'curandeira', cell });
  assert.equal(Math.abs(cu._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Curandeira no mesmo tamanho dos aprovados');
  assert.equal(cu._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura da Curandeira igual à dos aprovados');
  cu.triggerRecoil();
  cu.updateVisual(0.016);
  assert.equal(cu._drawnSprite.frame, 'shoot', 'frame de cura da Curandeira');
  const lu = new Tower({ typeId: 'luneta', cell });
  assert.equal(Math.abs(lu._drawnSprite.plane.scale.x), Math.abs(t._drawnSprite.plane.scale.x), 'Luneta no mesmo tamanho dos aprovados');
  assert.equal(lu._drawnSprite.plane.scale.y, t._drawnSprite.plane.scale.y, 'altura da Luneta igual à dos aprovados');
  lu.triggerRecoil();
  lu.updateVisual(0.016);
  assert.equal(lu._drawnSprite.frame, 'shoot', 'frame de tiro da Luneta');
  const la = new Tower({ typeId: 'lampiao', cell });
  assert.ok(Math.abs(la._drawnSprite.plane.scale.x) >= Math.abs(t._drawnSprite.plane.scale.x) * 1.2, 'Lampião bem maior que os aprovados');
  assert.ok(la._drawnSprite.plane.scale.y >= t._drawnSprite.plane.scale.y * 1.25, 'Lampião bem mais alto que os aprovados');
  assert.equal(la._auraRadius, 0.8, 'aura dourada única maior no Lampião');
  assert.ok(la._auraRadius * 1.04 < ROAD_PLACEMENT_CLEARANCE - ROAD_INK_HALF_WIDTH, 'aura do Lampião pulsando sem entrar na pedra');
  la._animTime = 0;
  la.updateVisual(0.016);
  assert.equal(la._drawnSprite.frame, 'idle0', 'chama do lampião num balanço');
  la._animTime = 0.4;
  la.updateVisual(0.016);
  assert.equal(la._drawnSprite.frame, 'idle2', 'chama do lampião tremulando');
  la.triggerRecoil();
  la.updateVisual(0.016);
  assert.equal(la._drawnSprite.frame, 'shoot', 'frame de tiro do Lampião');
  // Heróis: mesmo padrão detalhado, cada um identificável, um pouco
  // maiores que o personagem correspondente e fora da pedra.
  for (const hero of HERO_DEFS) {
    const h = new Tower({ typeId: hero.typeId, cell, heroDef: hero });
    const finalWidth = Math.abs(h._drawnSprite.plane.scale.x) * h.mesh.scale.x * h._heroBaseScale.x;
    const finalHeight = h._drawnSprite.plane.scale.y * h.mesh.scale.y * h._heroBaseScale.y;
    assert.equal(h._drawnSprite.group.name, `drawn_sprite_tower_${hero.id}`, `${hero.id}: sprite próprio`);
    assert.ok(finalWidth > Math.abs(t._drawnSprite.plane.scale.x), `${hero.id}: herói maior que o comum`);
    assert.ok(finalHeight > t._drawnSprite.plane.scale.y, `${hero.id}: herói mais alto que o comum`);
    assert.ok(h._auraRadius <= 0.8, `${hero.id}: aura contida`);
    assert.ok(h._auraRadius * 1.04 < ROAD_PLACEMENT_CLEARANCE - ROAD_INK_HALF_WIDTH, `${hero.id}: aura pulsando fora da pedra`);
    h._animTime = hero.id === 'lampiao_lendario' ? 0.4 : 0.3;
    h.updateVisual(0.016);
    assert.equal(h._drawnSprite.frame, 'idle2', `${hero.id}: aura/assinatura respirando`);
    h.triggerRecoil();
    h.updateVisual(0.016);
    assert.equal(h._drawnSprite.frame, 'shoot', `${hero.id}: frame de tiro/cura`);
    if (hero.id === 'lampiao_lendario') {
      assert.ok(finalWidth > Math.abs(la._drawnSprite.plane.scale.x), 'Lendário maior que o Lampião comum');
      assert.ok(finalHeight > la._drawnSprite.plane.scale.y, 'Lendário mais alto que o Lampião comum');
    }
  }
  t.triggerRecoil();
  t.updateVisual(0.016);
  assert.equal(t._drawnSprite.frame, 'shoot', 'frame de tiro');
  t._turret.rotation.y = -1.4;
  t.updateVisual(0.3);
  assert.ok(t._drawnSprite.plane.scale.x < 0, 'flip mirando para a esquerda');
  const e = new Enemy({ typeId: 'cabra', stats: { hp: 10, speed: 1, armor: 0, reward: 1 }, routeIndex: 0 });
  e.beginDeathVisual();
  assert.equal(e._drawnSprite.frame, 'death', 'frame de morte');
  assert.equal(e.updateDeathVisual(0.6), false, 'cadáver some sozinho');
  // Mobs no padrão novo: cada tipo identificável, marcha/dano/morte,
  // chefes maiores que o mob comum e carro de boi bem maior/largo.
  const mobSizes = {};
  for (const typeId of ['cabra','coiteiro','rifle','couraceiro','corredor_polvora','meizinheiro','chefe_bando','chefe_regiao','carro_boi']) {
    const m = new Enemy({ typeId, stats: { hp: 100, speed: 1, armor: 0, reward: 1, isBoss: typeId.startsWith('chefe'), isRegionalBoss: typeId === 'chefe_regiao' }, routeIndex: 0 });
    mobSizes[typeId] = [Math.abs(m._drawnSprite.plane.scale.x), m._drawnSprite.plane.scale.y];
    assert.equal(m._drawnSprite.group.name, `drawn_sprite_enemy_${typeId}`, `${typeId}: sprite próprio`);
    assert.ok(mobSizes[typeId][0] > 1.7 && mobSizes[typeId][1] > 3.2, `${typeId}: mob grande legível`);
    m._drawnSprite.setFrame('walk0'); assert.equal(m._drawnSprite.frame, 'walk0', `${typeId}: marcha 0`);
    m._drawnSprite.setFrame('walk1'); assert.equal(m._drawnSprite.frame, 'walk1', `${typeId}: marcha 1`);
    m._drawnSprite.setFrame('hit'); assert.equal(m._drawnSprite.frame, 'hit', `${typeId}: dano`);
    m.beginDeathVisual(); assert.equal(m._drawnSprite.frame, 'death', `${typeId}: morte`);
  }
  assert.ok(mobSizes.chefe_bando[1] > mobSizes.cabra[1], 'chefe de bando maior que mob comum');
  assert.ok(mobSizes.chefe_regiao[1] > mobSizes.chefe_bando[1], 'chefe de região maior que chefe de bando');
  assert.ok(mobSizes.carro_boi[0] > mobSizes.chefe_regiao[0], 'carro de boi mais largo que chefe');
  assert.ok(mobSizes.couraceiro[1] > mobSizes.cabra[1], 'couraceiro mais parrudo que cabra');
  assert.ok(mobSizes.coiteiro[1] < mobSizes.cabra[1], 'coiteiro menor/veloz');
  const drawn = read('src/scene/DrawnSprites.js');
  for (const token of ['Chapéu meia-lua azul-marinho', 'Cartucheiras cruzadas', 'Laço grande fora do corpo', 'Bacamarte grande fora do corpo', 'Revólveres grandes fora do corpo', 'Cajado grande fora do corpo', 'Sanfona grande fora do corpo', 'Canhão bem maior e legível à frente', 'Ervas e frasco grandes fora do corpo', 'Animação de cura', 'Rifle de luneta grande fora do corpo', 'Lampião aceso enorme brilhando fora do corpo', 'aura dourada única', 'Óculos redondos enormes', 'chama tremulando', 'drawOxCart', 'setFacingYaw', 'Medalha de estrela laranja', 'Flor grande no chapéu', 'Raio enorme no peito', 'Rosário com cruz', 'Pena de gavião alta', 'Coroa dourada sobre o chapéu', 'Peixeira grande fora do corpo', 'Máscara escura de jagunço', 'Escudo de couraça enorme', 'Dinamite grande fora do corpo', 'manto escuro rasgado', 'Estandarte do bando', 'sem estrela e sem borlas', 'Armas inimigas próprias', 'garrucha curta do Coiteiro', 'machado enorme do Chefe de Região', 'Inimigos com identidade oposta', 'faixa vermelha', 'Carro de Boi em alto detalhe', 'Rodas grandes raiadas girando na marcha']) {
    assert.ok(drawn.includes(token), `sprite tem ${token}`);
  }
}
console.log(
  `test-visual-mockup: estrada fora da base, bonecos/mobs legíveis, VFX sprites OK (torres ${towerMeshes} meshes/10, mobs ${enemyMeshes} meshes/9)`
);
