import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALLOWED_SPEEDS,
  earlyCallBonus,
  levelPreviewModel,
  mergeSettings,
  normalizeSettings,
} from '../src/core/Gameplay.js';
import { EventBus } from '../src/core/EventBus.js';
import { GameState } from '../src/core/GameState.js';
import { AdaptiveQuality } from '../src/core/AdaptiveQuality.js';
import {
  HERO_DEFS,
  heroUnlocked,
  mergeHeroStates,
  normalizeHeroState,
  normalizeProgressionState,
} from '../src/core/Expansion.js';
import { CoopRoom } from '../src/core/Coop.js';
import { generateLevelConfig } from '../src/campaign/LevelGenerator.js';
import { generateWavesForLevel } from '../src/campaign/WaveGenerator.js';
import { mapPreviewHtml } from '../src/ui/MapPreview.js';
import { SaveManager } from '../src/storage/SaveManager.js';
import { sanitizeProgressInput, sanitizeSettings } from '../server/security.mjs';
import { WaveSystem } from '../src/systems/WaveSystem.js';
import { EconomySystem } from '../src/systems/EconomySystem.js';
import { CombatSystem } from '../src/systems/CombatSystem.js';
import * as THREE from 'three';
import { TOWER_LIST, Tower } from '../src/entities/Tower.js';
import { GridPlacementSystem } from '../src/systems/GridPlacementSystem.js';
import { SoundManager } from '../src/audio/SoundManager.js';

const ctxStub = new Proxy(
  {},
  { get: (_t, k) => (k === 'canvas' ? {} : () => ({ addColorStop() {} })), set: () => true }
);
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }),
  documentElement: { classList: { contains: () => false } },
};
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Configurações: whitelist, volumes, acessibilidade, qualidade e merge.
const settings = normalizeSettings({
  musicVolume: 2,
  sfxVolume: -1,
  defaultSpeed: 6,
  textScale: 'xlarge',
  highContrast: true,
  colorblind: true,
  reduceMotion: true,
  vibration: false,
  qualityMode: 'low',
  settingsUpdatedAt: 123,
  admin: true,
});
assert.equal(settings.musicVolume, 1);
assert.equal(settings.sfxVolume, 0);
assert.equal(settings.defaultSpeed, 6);
assert.equal(settings.textScale, 'xlarge');
assert.equal(settings.qualityMode, 'low');
assert.equal('admin' in settings, false);
assert.equal(normalizeSettings({ qualityMode: 'ultra', textScale: 'huge' }).qualityMode, 'auto');
const mergedSettings = mergeSettings(
  { musicVolume: 0.2, freePlayUnlocked: true, settingsUpdatedAt: 10 },
  { musicVolume: 0.7, freePlayUnlocked: true, settingsUpdatedAt: 20 }
);
assert.equal(mergedSettings.musicVolume, 0.7, 'nuvem mais recente vence');
assert.equal(mergedSettings.freePlayUnlocked, true, 'Modo Livre local preservado');
assert.equal(
  mergeSettings(
    { musicVolume: 0.2, settingsUpdatedAt: 30 },
    { musicVolume: 0.7, settingsUpdatedAt: 20 }
  ).musicVolume,
  0.2,
  'local mais recente vence'
);
assert.equal(sanitizeSettings({ defaultSpeed: 6, musicVolume: 0.33 }).defaultSpeed, 6);
assert.equal(sanitizeSettings({ freePlayUnlocked: true }).freePlayUnlocked, false);

const bus = new EventBus();
const gameState = new GameState(bus);
assert.deepEqual([...ALLOWED_SPEEDS], [1, 2, 4, 6]);
gameState.setSpeed(6);
assert.equal(gameState.speed, 6);
assert.throws(() => gameState.setSpeed(8));

const quality = new AdaptiveQuality();
quality.setMode('low');
assert.equal(quality.level, 'low');
assert.equal(quality.sample(10), null, 'qualidade manual não oscila com FPS');
quality.setMode('auto');
assert.equal(quality.mode, 'auto');

const sound = new SoundManager(false, true, { musicVolume: 0.4, sfxVolume: 0.6 });
assert.deepEqual(sound.setVolumes({ musicVolume: 0.25, sfxVolume: 2 }), {
  musicVolume: 0.25,
  sfxVolume: 1,
});

// Prévia do mapa: caminho, bioma, dificuldade e horda.
for (const level of [1, 20, 55, 100, 120]) {
  const cfg = generateLevelConfig(level);
  const waves = generateWavesForLevel(level, cfg.routes.length);
  const model = levelPreviewModel(cfg, waves);
  assert.equal(model.routePaths.length, cfg.routes.length);
  assert.ok(model.routePaths[0].startsWith('M'));
  assert.ok(model.biomeName.length > 2);
  assert.ok(model.difficultyScore >= 1 && model.difficultyScore <= 5);
  assert.ok(model.enemies > 0);
  assert.match(mapPreviewHtml(level), /map-preview-svg/);
  assert.match(mapPreviewHtml(level), /Dificuldade:/);
}

// Bônus de onda antecipada cresce com risco e tem teto.
assert.equal(earlyCallBonus({ level: 1 }), 0);
assert.ok(
  earlyCallBonus({ level: 50, activeEnemies: 20, queuedEnemies: 10 }) >
    earlyCallBonus({ level: 50, activeEnemies: 2 })
);
assert.ok(earlyCallBonus({ level: 120, activeEnemies: 999, queuedEnemies: 999 }) <= 140);

// Ondas sobrepostas: chama a próxima com horda em campo, no máximo duas,
// conclusão por onda e vitória só quando a última sobreposta termina.
{
  const events = [];
  const eventBus = new EventBus();
  eventBus.on('wave:completed', (e) => events.push(['completed', e.wave]));
  eventBus.on('level:victory', () => events.push(['victory']));
  const state = new GameState(eventBus);
  state.resetForLevel({ level: 1, lives: 20, reis: 100 });
  const economy = new EconomySystem({ gameState: state, eventBus, soundManager: null });
  const waveSystem = new WaveSystem({
    scene: { add() {}, remove() {} },
    pathSystem: {
      getRouteCount: () => 1,
      sample: () => ({ x: 0, z: 0, yaw: 0 }),
      getLength: () => 10,
    },
    gameState: state,
    economySystem: economy,
    soundManager: null,
    eventBus,
  });
  const waveDef = (wave) => ({
    wave,
    completionBonus: 10,
    groups: [
      {
        count: 1,
        delayBefore: 0,
        interval: 1,
        typeId: 'cabra',
        stats: { name: 'Cabra', role: 'x', maxHp: 10, speed: 1, reward: 1 },
      },
    ],
  });
  waveSystem.loadLevel({ level: 1, seed: 1 }, [waveDef(1), waveDef(2), waveDef(3)]);
  assert.equal(waveSystem.startNextWave(true), true);
  const reisBefore = state.reis;
  assert.ok(waveSystem.previewEarlyCallBonus() > 0);
  assert.equal(waveSystem.startNextWave(true), true, 'segunda onda sobreposta');
  assert.ok(state.reis > reisBefore, 'bônus de antecipação creditado');
  assert.deepEqual([...waveSystem.activeWaves].sort(), [1, 2]);
  assert.equal(waveSystem.canStartNextWave(), false, 'terceira onda bloqueada');
  waveSystem.spawnQueue = [];
  waveSystem.enemies = [
    { alive: false, reachedVillage: false, waveNumber: 1, isBoss: false, dispose() {} },
    {
      alive: true,
      reachedVillage: false,
      waveNumber: 2,
      isBoss: false,
      dispose() {},
      update() {},
      updateHealthBarVisual() {},
    },
  ];
  waveSystem.update(0, null, null, null);
  assert.deepEqual(events, [['completed', 1]], 'onda 1 conclui sem encerrar a 2');
  assert.deepEqual([...waveSystem.activeWaves], [2]);
}

// Mira manual é foco estrito e limpa quando o alvo morre.
{
  const combat = new CombatSystem({
    scene: {},
    vfxSystem: {},
    soundManager: null,
    economySystem: {},
    eventBus: new EventBus(),
    gameState: new GameState(new EventBus()),
  });
  const enemy = (x, progress, uid) => ({
    alive: true,
    progress,
    hp: 10,
    isBoss: false,
    coopUid: uid,
    mesh: { position: { x, z: 0 } },
  });
  const manual = enemy(3, 0.1, 'w1s1');
  const first = enemy(1, 0.9, 'w1s0');
  const tower = { x: 0, z: 0, targetMode: 'first', manualTarget: manual, manualTargetUid: 'w1s1' };
  assert.equal(combat._acquireTarget(tower, [first, manual], 5), manual);
  assert.equal(
    combat._acquireTarget(tower, [first, manual], 2),
    null,
    'fora de alcance segura o tiro'
  );
  manual.alive = false;
  assert.equal(combat._acquireTarget(tower, [first, manual], 5), first);
  assert.equal(tower.manualTarget, null);
}

// Heróis: padrão liberado, demais por total grande de abates, anti-cheat.
assert.equal(HERO_DEFS[0].unlockKills, 0);
assert.ok(HERO_DEFS.slice(1).every((h) => h.unlockKills >= 5000));
assert.ok(heroUnlocked(HERO_DEFS[0], 0));
assert.equal(heroUnlocked(HERO_DEFS[1], 4999), false);
assert.ok(heroUnlocked(HERO_DEFS[1], 5000));
const forged = normalizeHeroState(
  { selectedId: 'lampiao_lendario', unlockedIds: HERO_DEFS.map((h) => h.id) },
  10
);
assert.equal(forged.selectedId, 'ze_do_rifle');
assert.deepEqual(forged.unlockedIds, ['ze_do_rifle']);
assert.equal(
  mergeHeroStates(
    { selectedId: 'ze_do_rifle', updatedAt: 1 },
    { selectedId: 'maria_bonita', updatedAt: 2 },
    6000
  ).selectedId,
  'maria_bonita'
);
assert.equal(
  normalizeProgressionState({ heroes: { selectedId: 'corisco' } }, null, 10).heroes.selectedId,
  'ze_do_rifle'
);
const sanitized = sanitizeProgressInput({
  stats: { totalKills: 10 },
  progression: { heroes: { selectedId: 'lampiao_lendario', unlockedIds: ['lampiao_lendario'] } },
  settings: { musicVolume: 0.5, sfxVolume: 0.4, qualityMode: 'medium' },
});
assert.equal(sanitized.progression.heroes.selectedId, 'ze_do_rifle');
assert.equal(sanitized.settings.qualityMode, 'medium');

const save = new SaveManager();
assert.equal(save.getSelectedHero().id, 'ze_do_rifle');
assert.equal(save.selectHero('maria_bonita').ok, false);
save.data.stats.totalKills = 5000;
assert.equal(save.selectHero('maria_bonita').ok, true);
assert.equal(save.exportForCloud().progression.heroes.selectedId, 'maria_bonita');
save.data.settings.freePlayUnlocked = true;
assert.equal(save.selectHero('lampiao_lendario').ok, true, 'Modo Livre libera local');
assert.equal(
  save.exportForCloud().progression.heroes.selectedId,
  'ze_do_rifle',
  'herói do Modo Livre não vira progresso na nuvem'
);

// Herói em campo: forte, único na prática, sem evolução/venda.
{
  const hero = HERO_DEFS[0];
  const tower = new Tower({ typeId: hero.typeId, cell: { x: 0, z: 0 }, heroDef: hero });
  assert.equal(tower.isHero, true);
  assert.equal(tower.level, 3);
  assert.equal(tower.getNextUpgradeCost(), null);
  assert.equal(tower.canSpecialize(), false);
  assert.equal(tower.canOvercharge(), false);
  assert.equal(tower.getSellValue(), 0);
  assert.ok(tower.stats.damage > 18 * 2.9, 'multiplicador de herói aplicado');
}

// Prévia de posicionamento: exatamente o Tower de campo, reutilizado em
// pool para todos os personagens e heróis, sem fantasma DOM/CSS.
{
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 100);
  camera.position.set(0, 20, 20);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const cell = { x: 0, z: 0, buildable: true, tower: null };
  const cosmetic = { hatColor: 0x123456, skinColor: 0x654321 };
  const placement = new GridPlacementSystem({
    canvas: {
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        right: 800,
        bottom: 600,
        width: 800,
        height: 600,
      }),
    },
    scene,
    camera,
    mapBuilder: { cellSize: 1.36, getCellAtWorld: () => cell },
    gameState: { reis: 9999 },
    eventBus: { emit() {} },
    onPlaceTower: () => true,
    onPlaceHero: () => true,
    onSelectTower: () => {},
    getCosmetic: () => cosmetic,
  });
  for (const def of TOWER_LIST) {
    placement.startPlacing(def.id);
    assert.equal(placement.previewAtClient(400, 300), true, `${def.id} prévia válida`);
    assert.equal(placement.previewTower.typeId, def.id);
    assert.equal(placement.previewTower.level, 1, `${def.id} prévia no nível de entrada`);
    assert.deepEqual(placement.previewTower.cosmetic, cosmetic);
    assert.equal(placement.previewTower.mesh.parent, placement.previewGroup);
    assert.equal(placement.previewGroup.visible, true);
    placement.cancelPlacing();
    assert.equal(placement.previewTower, null, `${def.id} prévia desanexa ao cancelar`);
  }
  for (const hero of HERO_DEFS) {
    placement.startPlacingHero(hero);
    assert.equal(placement.previewAtClient(400, 300), true, `${hero.id} prévia válida`);
    assert.equal(placement.previewTower.heroId, hero.id);
    assert.equal(placement.previewTower.typeId, hero.typeId);
    assert.equal(placement.previewTower.level, 3, `${hero.id} prévia como herói em campo`);
    assert.equal(placement.previewTower.mesh.scale.x, 1.14, `${hero.id} escala exata de campo`);
    placement.cancelPlacing();
  }
  placement.startPlacing('volante');
  const firstPreview = placement.previewTower;
  placement.cancelPlacing();
  placement.startPlacing('volante');
  assert.equal(placement.previewTower, firstPreview, 'pool reutiliza o mesmo boneco');
  placement.gameState.reis = 0;
  assert.equal(placement.previewAtClient(400, 300), false, 'sem Réis é inválido');
  assert.equal(placement.previewGroup.visible, true, 'boneco continua visível inválido');
  assert.equal(placement.rangeMat.color.getHex(), 0xe53935, 'anel vermelho inválido');
  assert.equal(placement.previewAtClient(-10, 300), false, 'fora do mapa não posiciona');
  assert.equal(placement.previewGroup.visible, false, 'fora do mapa a prévia some');
  placement.dispose();
}

// Coop autoritativo: herói validado, mira, velocidade 6x e onda antecipada.
{
  const room = new CoopRoom({
    code: 'SERTAO-TEST',
    host: { id: 1, username: 'Ramon' },
    level: 1,
    startingReisForLevel: () => 2000,
    waveBonusFor: () => 25,
  });
  assert.equal(room.start(1).ok, true);
  const cell = room.grid.flat().find((c) => c.buildable);
  const locked = room.placeHero(
    1,
    { heroId: 'maria_bonita', row: cell.row, col: cell.col },
    { totalKills: 10 }
  );
  assert.equal(locked.ok, false, 'servidor recusa herói bloqueado');
  const placed = room.placeHero(
    1,
    { heroId: 'ze_do_rifle', row: cell.row, col: cell.col },
    { totalKills: 0 }
  );
  assert.equal(placed.ok, true);
  const key = placed.event.tower.key;
  assert.equal(
    room.placeHero(1, { heroId: 'ze_do_rifle', row: cell.row, col: cell.col }, { totalKills: 0 })
      .ok,
    false
  );
  assert.equal(room.upgradeTower(1, { key }).ok, false);
  assert.equal(room.sellTower(1, { key }).ok, false);
  assert.equal(room.setSpeed(1, 6).ok, true);
  assert.equal(room.startWave(1).ok, true);
  const reisBefore = room.players.get(1).reis;
  const early = room.startWave(1, Date.now(), { activeEnemies: 12, queuedEnemies: 8 });
  assert.equal(early.ok, true, 'onda antecipada coop');
  assert.ok(early.event.earlyBonus > 0);
  assert.ok(room.players.get(1).reis > reisBefore);
  assert.equal(room.startWave(1).ok, false, 'máximo de duas ondas');
  assert.equal(room.setTarget(1, { key, manualTargetUid: 'w2s0' }).ok, true);
  assert.equal(room.setTarget(1, { key, manualTargetUid: 'w99s0' }).ok, false);
  assert.equal(room.reportWaveComplete(1, { wave: 1 }).event.type, 'wave_completed');
  assert.deepEqual([...room.activeWaves], [2]);
  assert.equal(room.snapshot(1).towers[0].heroId, 'ze_do_rifle');
}

// Interface ligada: mapa, configurações, heróis, arrastar e bônus visível.
const html = read('index.html');
const camp = read('src/ui/CampMenu.js');
const levels = read('src/ui/LevelSelectModal.js');
const settingsUi = read('src/ui/SettingsModal.js');
const towerMenu = read('src/ui/TowerMenu.js');
const hud = read('src/ui/HudController.js');
const main = read('src/main.js');
const css = read('src/ui/styles/cordel.css');
assert.match(html, /id="btn-settings"/);
assert.match(html, /id="btn-speed-6"/);
assert.doesNotMatch(html, /id="btn-mute"|id="btn-music"/);
assert.match(camp, /mapPreviewHtml\(level/);
assert.match(camp, /Heróis do Cangaço/);
assert.match(camp, /data-camp-settings/);
assert.match(levels, /mapPreviewHtml\(lvl\)/);
assert.match(levels, /data-play-level/);
assert.match(settingsUi, /data-setting="musicVolume"/);
assert.match(settingsUi, /data-setting="sfxVolume"/);
assert.match(settingsUi, /Acessibilidade/);
assert.match(settingsUi, /Qualidade gráfica/);
assert.match(towerMenu, /_attachDrag/);
assert.match(towerMenu, /previewAtClient/);
assert.match(towerMenu, /dropAtClient/);
assert.match(towerMenu, /Mira manual/);
assert.match(hud, /Antecipar onda/);
assert.match(main, /place_hero/);
assert.match(main, /set_target/);
assert.match(css, /html\.high-contrast/);
assert.match(css, /html\.colorblind/);
assert.match(css, /html\.reduce-motion/);
assert.doesNotMatch(css, /character-drag/);
assert.doesNotMatch(towerMenu, /character-drag|drag\.ghost/);
assert.doesNotMatch(towerMenu, /cloneNode/);

console.log('✓ Jogabilidade, mapa, configurações e heróis validados!');
