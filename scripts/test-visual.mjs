import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Canvas 2D mínimo para texturas procedurais rodarem em Node.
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

const { PALETTE, ARCHETYPE_COLORS, ENEMY_COLORS, CARTOON_STYLE, cssColor, contrastRatio } =
  await import('../src/scene/Palette.js');
const { AdaptiveQuality, QUALITY_PRESETS, QUALITY_LEVELS } =
  await import('../src/core/AdaptiveQuality.js');
const { elasticOut, popScale } = await import('../src/utils/Juice.js');
const { TOWER_LIST, Tower } = await import('../src/entities/Tower.js');
const { BIOMES } = await import('../src/scene/BiomeConfig.js');

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('src/ui/styles/cordel.css');
const main = read('src/main.js');
const sceneManager = read('src/scene/SceneManager.js');
const mapBuilder = read('src/scene/MapBuilder.js');
const hud = read('src/ui/HudController.js');

// --- Paleta fechada: tokens válidos e contraste de leitura ---
for (const [name, value] of Object.entries(PALETTE)) {
  assert.ok(Number.isInteger(value) && value >= 0 && value <= 0xffffff, `token ${name} válido`);
  assert.match(cssColor(value), /^#[0-9a-f]{6}$/);
}
assert.ok(contrastRatio(PALETTE.ink, PALETTE.parchment) >= 7, 'texto ink sobre pergaminho legível');
assert.ok(
  contrastRatio(PALETTE.cream, PALETTE.terracotta) >= 3,
  'texto cream sobre acento legível'
);
assert.ok(contrastRatio(PALETTE.ink, PALETTE.sandLight) >= 7, 'caminho claro com contorno legível');

// Arquétipos: 10 cores distintas, vindas da paleta, aplicadas nas defs.
const archetypeValues = Object.values(ARCHETYPE_COLORS);
assert.equal(archetypeValues.length, 10);
assert.equal(new Set(archetypeValues).size, 10, 'cada personagem tem cor própria');
for (const def of TOWER_LIST) {
  assert.equal(def.auraColor, ARCHETYPE_COLORS[def.id], `${def.id} usa a cor da paleta`);
  assert.match(def.cssColor, /^#[0-9a-f]{6}$/i, `${def.id} cssColor válido`);
}
for (const color of Object.values(ENEMY_COLORS)) {
  assert.ok(Number.isInteger(color), 'cor de mob válida');
}

// Biomas harmonizados: caminho sempre claro (miolo mais claro que o solo).
for (const biome of BIOMES) {
  const road = parseInt(biome.roadInner.slice(1), 16);
  const ground = parseInt(biome.groundCenter.slice(1), 16);
  assert.ok(contrastRatio(road, ground) > 1.15, `${biome.id}: caminho se destaca do solo`);
  assert.ok(biome.atmosphere.fogDensity <= 0.007, `${biome.id}: névoa leve não apaga o mapa`);
}

// CSS espelha a paleta e tem a curva elástica + reduced-motion.
for (const token of ['--ink: #241105', '--gold: #ffa812', '--terracotta: #f0441e', '--ease-pop']) {
  assert.ok(css.includes(token), `CSS tem ${token}`);
}
assert.ok(css.includes('prefers-reduced-motion'), 'reduced-motion respeitado');
assert.ok(css.includes('@keyframes chipPop'), 'pulso de réis/vidas');
assert.ok(css.includes('.damage-flash'), 'flash de dano na vila');
assert.ok(css.includes('@keyframes modalPop'), 'modal entra com pop');
assert.ok(hud.includes('pop-gain') && hud.includes('pop-hurt'), 'HUD dispara os pulsos');

// --- Juice: pop nasce menor, estoura e assenta em 1 ---
assert.equal(elasticOut(0), 0);
assert.equal(elasticOut(1), 1);
assert.ok(popScale(0) < 1, 'pop nasce menor');
assert.ok(Math.max(...[0.1, 0.15, 0.2, 0.25].map((a) => popScale(a))) > 1.05, 'pop estoura');
assert.equal(popScale(1), 1, 'pop assenta');

// Personagem tem sombra redonda de contato e pop ao evoluir.
const cell = { x: 0, z: 0, row: 0, col: 0, buildable: true, tower: null };
const tower = new Tower({ typeId: 'volante', cell });
const shadowCount = tower.mesh.children.filter(
  (c) => c.isMesh && c.material?.transparent && c.scale.x > 0.5
).length;
assert.ok(shadowCount >= 1, 'personagem com sombra/aura no chão');
tower.updateVisual(0.05);
const popMid = tower._turret.scale.y;
tower.updateVisual(1);
assert.ok(
  Math.abs(tower._turret.scale.y - tower._heroBaseScale.y) < 0.001,
  'escala assenta na base'
);
assert.notEqual(popMid, tower._heroBaseScale.y, 'pop anima durante a entrada');

// --- Qualidade adaptativa: desce com FPS baixo, sobe com folga, sem oscilar ---
assert.deepEqual(QUALITY_LEVELS, ['low', 'medium', 'high']);
assert.ok(QUALITY_PRESETS.low.pixelRatioCap < QUALITY_PRESETS.high.pixelRatioCap);
assert.equal(QUALITY_PRESETS.low.shadows, false);
assert.ok(QUALITY_PRESETS.low.effectScale < QUALITY_PRESETS.medium.effectScale);

const q = new AdaptiveQuality();
assert.equal(q.level, 'high');
assert.equal(q.sample(30), null);
assert.equal(q.sample(30), null);
assert.equal(q.sample(30), 'medium', 'desce após amostras ruins seguidas');
// Cooldown: não desce de novo de imediato.
assert.equal(q.sample(20), null);
for (let i = 0; i < 10; i++) q.sample(20);
assert.equal(q.level, 'low', 'continua descendo se o FPS não recupera');
// Zona morta não oscila.
const q2 = new AdaptiveQuality({ start: 'medium' });
for (let i = 0; i < 20; i++) assert.equal(q2.sample(50), null);
assert.equal(q2.level, 'medium');
// Sobe só com folga sustentada.
for (let i = 0; i < 20; i++) q2.sample(60);
assert.equal(q2.level, 'high', 'recupera qualidade com FPS alto sustentado');
// Amostra inválida é ignorada.
assert.equal(q2.sample(NaN), null);

// Ligação no jogo: engine emite FPS, main aplica, cena aceita preset.
assert.ok(main.includes('AdaptiveQuality') && main.includes('_applyQuality'));
assert.ok(sceneManager.includes('setQuality') && sceneManager.includes('PALETTE'));
assert.ok(
  mapBuilder.includes('ROAD_VISUAL_HALF_WIDTH'),
  'estrada em fita com largura fixa em mundo'
);

// --- Estilo cartoon saturado: contorno grosso, cor viva, menu/cartas/HUD ---
assert.ok(CARTOON_STYLE.outlineScale >= 1.4, 'contorno grosso de desenho');
assert.ok(CARTOON_STYLE.outlineDefault >= 0.05, 'contorno padrão espesso');
const saturation = (hex) => {
  const r = ((hex >> 16) & 0xff) / 255;
  const g = ((hex >> 8) & 0xff) / 255;
  const b = (hex & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};
for (const [name, color] of Object.entries(ARCHETYPE_COLORS)) {
  assert.ok(saturation(color) > 0.55, `${name}: cor de arquétipo saturada`);
}
assert.ok(saturation(PALETTE.cactus) > 0.7, 'verde do JOGAR saturado');
assert.ok(saturation(PALETTE.red) > 0.8, 'vermelho de vidas saturado');
for (const biome of BIOMES) {
  const ground = parseInt(biome.groundCenter.slice(1), 16);
  assert.ok(saturation(ground) > 0.45, `${biome.id}: fundo liso saturado`);
  assert.ok(biome.atmosphere.fogDensity <= 0.007, `${biome.id}: céu/névoa leves`);
}
const toon = read('src/scene/ToonMaterials.js');
assert.ok(toon.includes('OUTLINE_SCALE') && toon.includes('thickness * OUTLINE_SCALE'));
assert.ok(toon.includes('175, 175, 175'), 'gradiente toon chapado de 3 bandas');
assert.ok(sceneManager.includes('hemiLight') && sceneManager.includes('* 0.78'), 'luz plana');
assert.ok(mapBuilder.includes('_buildRoadRibbons'), 'estrada em geometria nítida');
assert.ok(mapBuilder.includes('road_ink_ribbon'), 'borda grossa do caminho');
const camp = read('src/ui/CampMenu.js');
assert.ok(camp.includes('JOGAR · Nível'), 'botão verde gigante JOGAR');
assert.ok(camp.includes('camp-round-btn') && camp.includes('camp-sun'), 'menu cartunesco');
assert.ok(camp.includes('lock-badge'), 'cadeado amarelo no acampamento');
const dock = read('src/ui/TowerMenu.js');
assert.ok(
  dock.includes('lock-badge') && dock.includes('🔒 Bloqueado'),
  'carta da fase só com cadeado/bloqueado'
);
for (const token of [
  '.lock-badge',
  '.camp-round-btn',
  '.camp-start',
  '#btn-speed-cycle',
  '.stat-chip.lives',
]) {
  assert.ok(css.includes(token), `CSS cartoon tem ${token}`);
}
// Boneco fofo: mais largo que alto, sem quebrar a pegada da arma.
assert.ok(tower._drawnSprite.plane.scale.y > 1.9 && tower._drawnSprite.plane.scale.x > 1.7, 'boneco desenhado grande e legível');

console.log(
  'test-visual: paleta saturada, contorno grosso, menu/cartas/HUD cartoon, juice e qualidade OK'
);
