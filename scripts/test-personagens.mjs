import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Canvas 2D mínimo para as texturas procedurais rodarem em Node.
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

const { TOWER_DEFS, TOWER_LIST, Tower, computeTowerStats } =
  await import('../src/entities/Tower.js');
const { LOCKED_AZIMUTH, LOCKED_ELEVATION } = await import('../src/scene/IsometricCamera.js');

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const camera = read('src/scene/IsometricCamera.js');
const css = read('src/ui/styles/cordel.css');
const html = read('index.html');
const menu = read('src/ui/TowerMenu.js');

// Personagens com nome próprio, ids internos legados (saves intactos).
const expectedNames = {
  volante: 'Soldado da Volante',
  bacamarte: 'Bacamarteiro',
  lacador: 'Vaqueiro Laçador',
  canhao: 'Artilheiro',
  luneta: 'Atirador de Luneta',
  cisterna: 'Beato da Cisterna',
  arrependido: 'Cangaceiro Arrependido',
  sanfoneiro: 'Sanfoneiro',
  curandeira: 'Curandeira',
  lampiao: 'Lampião, Rei do Cangaço',
};
for (const def of TOWER_LIST) {
  assert.equal(def.name, expectedNames[def.id], `${def.id} virou personagem`);
  assert.ok(def.icon && def.shortName, `${def.id} tem retrato e nome curto`);
}
// Custos/alcances idênticos aos das torres (balanceamento não muda).
assert.equal(TOWER_DEFS.volante.cost, 60);
assert.equal(TOWER_DEFS.canhao.cost, 125);
assert.equal(computeTowerStats(TOWER_DEFS.luneta, 1).range, 6.4);
assert.equal(computeTowerStats(TOWER_DEFS.volante, 3).damage, 52);

// Boneco monta, evolui, especializa e anima sem quebrar.
for (const def of TOWER_LIST) {
  const hero = new Tower({ typeId: def.id, cell: { x: 1, z: -2 } });
  let nodes = 0;
  hero.mesh.traverse(() => nodes++);
  assert.ok(nodes >= 8 && nodes <= 30, `${def.id} sprite enxuto (${nodes} nós)`);
  assert.ok(hero._turret && hero._drawnSprite?.plane, `${def.id} boneco desenhado em campo`);
  hero.upgrade();
  hero.upgrade();
  hero.specialize(Object.keys(def.specs)[0]);
  hero.overcharge();
  hero.triggerRecoil();
  hero.updateVisual(0.016);
  hero.setSelected(true, 1);
  assert.equal(hero.level, 4);
}

// Câmera com ângulo travado: constantes fixas e nenhum gesto de rotação.
assert.equal(LOCKED_AZIMUTH, 0, 'azimute travado de frente');
assert.ok(Math.abs(LOCKED_ELEVATION - (54 * Math.PI) / 180) < 1e-9, 'elevação fixa de 54°');
assert.ok(!camera.includes('targetAzimuth'), 'sem alvo de rotação');
assert.ok(!camera.includes('targetElevation'), 'sem alvo de inclinação');
assert.ok(!/button === 2/.test(camera), 'botão direito não gira');
assert.match(camera, /pinça|pinch/i, 'pinça continua só para zoom');
assert.match(camera, /targetZoom/, 'zoom continua disponível');
assert.match(html, /Ângulo travado/, 'dica de câmera atualizada');
assert.ok(!html.includes('Girar'), 'dica não promete girar');

// Roster lateral de bonecos no desktop, faixa inferior no retrato.
assert.match(menu, /hero-portrait/, 'cartão tem retrato do personagem');
assert.match(
  css,
  /@media \(min-width: 901px\)[\s\S]*\.tower-dock\s*\{[^}]*flex-direction: column/,
  'desktop: roster em coluna à direita'
);
assert.match(css, /\.hero-portrait\s*\{[^}]*border-radius: 50%/, 'retrato redondo');
assert.ok(!css.includes('menus-hidden .tower-dock'), 'modo limpo mantém os bonecos permanentes');

console.log('✓ Testes de personagens do cangaço (câmera travada, roster, evolução) passaram!');
