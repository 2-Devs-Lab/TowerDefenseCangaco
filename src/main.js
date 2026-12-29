import './ui/styles/cordel.css';
import { EventBus, GameEngine, GameState } from './core/index.js';
import { SceneManager, IsometricCamera, MapBuilder, DustParticles } from './scene/index.js';
import { generateLevelConfig, generateWavesForLevel } from './campaign/index.js';
import { Tower, TOWER_LIST } from './entities/index.js';
import {
  PathSystem,
  VfxSystem,
  GridPlacementSystem,
  CombatSystem,
  EconomySystem,
  WaveSystem,
} from './systems/index.js';
import { HudController, TowerMenu, LevelSelectModal } from './ui/index.js';
import { SaveManager } from './storage/index.js';
import { SoundManager } from './audio/index.js';

/**
 * Orquestrador principal do jogo Volante do Sertão (100 Níveis × 10 Ondas).
 */
class VolanteDoSertaoApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    if (!this.canvas) throw new Error('Canvas #game-canvas não encontrado.');

    this.eventBus = new EventBus();
    this.saveManager = new SaveManager();
    this.soundManager = new SoundManager(this.saveManager.data.settings.muted);
    this.gameState = new GameState(this.eventBus);

    // Restaura preferências do jogador
    this.gameState.setAutoCall(this.saveManager.data.settings.autoCall);
    this.gameState.setSpeed(this.saveManager.data.settings.defaultSpeed || 1);

    // Cena 3D e câmera isométrica
    this.sceneManager = new SceneManager(this.canvas);
    this.isoCamera = new IsometricCamera(this.canvas);
    this.sceneManager.onResize((w, h) => this.isoCamera.resize(w, h));

    this.mapBuilder = new MapBuilder(this.sceneManager);
    this.dustParticles = new DustParticles(this.sceneManager.scene);

    // Sistemas de jogo
    this.pathSystem = new PathSystem();
    this.vfxSystem = new VfxSystem(this.sceneManager.scene);
    this.economySystem = new EconomySystem({
      gameState: this.gameState,
      eventBus: this.eventBus,
      soundManager: this.soundManager,
    });
    this.combatSystem = new CombatSystem({
      scene: this.sceneManager.scene,
      vfxSystem: this.vfxSystem,
      soundManager: this.soundManager,
      economySystem: this.economySystem,
      eventBus: this.eventBus,
    });
    this.waveSystem = new WaveSystem({
      scene: this.sceneManager.scene,
      pathSystem: this.pathSystem,
      gameState: this.gameState,
      economySystem: this.economySystem,
      soundManager: this.soundManager,
      eventBus: this.eventBus,
    });

    this.towers = [];
    this.currentLevelConfig = null;
    this.rangeMultiplier = 1.0;

    // Sistema de prévia de posicionamento + seleção
    this.placementSystem = new GridPlacementSystem({
      canvas: this.canvas,
      scene: this.sceneManager.scene,
      camera: this.isoCamera.camera,
      mapBuilder: this.mapBuilder,
      gameState: this.gameState,
      eventBus: this.eventBus,
      onPlaceTower: (typeId, cell) => this.placeTower(typeId, cell),
      onSelectTower: (tower) => this.towerMenu.selectTower(tower, this.rangeMultiplier),
    });

    // Controladores de UI
    this.levelModal = new LevelSelectModal({
      saveManager: this.saveManager,
      gameState: this.gameState,
      onSelectLevel: (lvl) => this.loadLevel(lvl),
    });

    this.towerMenu = new TowerMenu({
      gameState: this.gameState,
      eventBus: this.eventBus,
      placementSystem: this.placementSystem,
      camera: this.isoCamera.camera,
      canvas: this.canvas,
      callbacks: {
        onUpgradeTower: (t) => this.upgradeTower(t),
        onSpecializeTower: (t, specId) => this.specializeTower(t, specId),
        onOverchargeTower: (t) => this.overchargeTower(t),
        onSellTower: (t) => this.sellTower(t),
      },
    });

    this.hud = new HudController({
      gameState: this.gameState,
      eventBus: this.eventBus,
      waveSystem: this.waveSystem,
      soundManager: this.soundManager,
      saveManager: this.saveManager,
      callbacks: {
        onStartWave: () => this.waveSystem.startNextWave(true),
        onRestartLevel: () => this.loadLevel(this.gameState.level),
        onLoadLevel: (lvl) => this.loadLevel(lvl),
        onOpenLevels: () => this.levelModal.open(),
        onResetCamera: () => this.isoCamera.resetView(),
      },
    });

    // Salva progresso ao vencer nível
    this.eventBus.on('level:victory', (payload) => {
      this.saveManager.recordVictory(payload);
    });

    // Motor de loop (1x / 2x / 4x + pausa)
    this.engine = new GameEngine({ gameState: this.gameState, eventBus: this.eventBus });
    this.engine.addRealtimeUpdater((rawDt) => {
      this.isoCamera.update(rawDt);
      this.towerMenu.updatePosition();
      this.hud.updateRealtime();
    });
    this.engine.addSimUpdater((simDt) => {
      this.dustParticles.update(simDt);
      this.mapBuilder.update(simDt);
      this.waveSystem.update(simDt, this.vfxSystem, this.mapBuilder.villageController, this.isoCamera.camera);
      this.combatSystem.update(simDt, this.towers, this.waveSystem.enemies);
      this.vfxSystem.update(simDt);
    });
    this.engine.addRenderer(() => {
      this.sceneManager.render(this.isoCamera.camera);
    });

    this._bindShortcuts();

    // Carrega o nível atual salvo (ou nível 1 na primeira vez)
    const initialLevel = Math.min(this.saveManager.getUnlockedLevel(), this.saveManager.data.currentLevel || 1);
    this.loadLevel(initialLevel);
    this.engine.start();

    window.__VOLANTE__ = this;
  }

  loadLevel(levelNumber) {
    this.placementSystem.cancelPlacing();
    this.towerMenu.selectTower(null);
    this._clearTowers();
    this.combatSystem.clear();
    this.vfxSystem.clear();

    const cfg = generateLevelConfig(levelNumber);
    const waves = generateWavesForLevel(levelNumber, cfg.routes.length);
    this.currentLevelConfig = cfg;

    const built = this.mapBuilder.build(cfg);
    this.pathSystem.configure(built.curves, cfg.terrainZones);

    // Aplica modificadores do nível (ex.: Tempestade de Poeira reduz alcance em 12%)
    this.rangeMultiplier = cfg.modifier?.towerRangeMultiplier ?? 1.0;
    this.combatSystem.setRangeMultiplier(this.rangeMultiplier);
    this.placementSystem.setRangeMultiplier(this.rangeMultiplier);

    const dustIntensity = cfg.modifier?.dustIntensity ?? 1.0;
    this.dustParticles.setIntensity(dustIntensity, cfg.biome.atmosphere.fogColor);

    this.gameState.resetForLevel({
      level: cfg.level,
      lives: cfg.maxLives,
      reis: cfg.startingReis,
      totalWaves: cfg.totalWaves,
    });

    this.waveSystem.loadLevel(cfg, waves);
    this.saveManager.setCurrentLevel(cfg.level);
    this.hud.setLevelMeta(cfg);

    if (cfg.modifier) {
      this.hud.showToast(`${cfg.modifier.icon} ${cfg.modifier.name}: ${cfg.modifier.description}`);
    }
  }

  placeTower(typeId, cell) {
    const def = TOWER_LIST.find((d) => d.id === typeId);
    if (!def || !cell || !cell.buildable || cell.tower) return false;
    if (!this.economySystem.purchase(def.cost, 'build_tower')) return false;

    const tower = new Tower({ typeId, cell });
    cell.tower = tower;
    this.towers.push(tower);
    this.sceneManager.scene.add(tower.mesh);
    this.placementSystem.setTowersList(this.towers);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.35, def.auraColor, 0.35);
    this.soundManager.playBuild();
    return true;
  }

  upgradeTower(tower) {
    const cost = tower.getNextUpgradeCost();
    if (cost === null) return false;
    if (!this.economySystem.purchase(cost, 'upgrade_tower')) return false;
    tower.upgrade();
    tower.setSelected(true, this.rangeMultiplier);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.55, tower.def.auraColor, 0.4);
    this.soundManager.playBuild();
    return true;
  }

  specializeTower(tower, specId) {
    if (!tower.canSpecialize()) return false;
    const cost = tower.getSpecializationCost();
    if (!this.economySystem.purchase(cost, 'specialize_tower')) return false;
    tower.specialize(specId);
    tower.setSelected(true, this.rangeMultiplier);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.9, 0xffd54f, 0.5);
    this.soundManager.playBuild();
    this.hud.showToast(`⭐ Especialização: ${tower.getRankLabel()}!`);
    return true;
  }

  overchargeTower(tower) {
    const cost = tower.getOverchargeCost();
    if (cost === null) return false;
    if (!this.economySystem.purchase(cost, 'overcharge_tower')) return false;
    tower.overcharge();
    tower.setSelected(true, this.rangeMultiplier);
    this.vfxSystem.spawnRing(tower.x, tower.z, 2.0, 0xffd54f, 0.5);
    this.soundManager.playBuild();
    return true;
  }

  sellTower(tower) {
    const idx = this.towers.indexOf(tower);
    if (idx === -1) return;
    if (tower.cell) tower.cell.tower = null;
    this.sceneManager.scene.remove(tower.mesh);
    this.towers.splice(idx, 1);
    this.placementSystem.setTowersList(this.towers);
    this.economySystem.refundTowerSale(tower);
  }

  _clearTowers() {
    for (const t of this.towers) {
      if (t.cell) t.cell.tower = null;
      this.sceneManager.scene.remove(t.mesh);
    }
    this.towers = [];
    this.placementSystem.setTowersList(this.towers);
  }

  _bindShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        this.gameState.togglePause();
      } else if (e.key === 'Escape') {
        this.placementSystem.cancelPlacing();
        this.towerMenu.selectTower(null);
        this.levelModal.close();
      } else if (e.key === 'n' || e.key === 'N') {
        this.waveSystem.startNextWave(true);
      } else if (e.key === 'r' || e.key === 'R') {
        this.isoCamera.resetView();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const def = TOWER_LIST[Number(e.key) - 1];
        if (def) this.placementSystem.startPlacing(def.id);
      }
    });
  }
}

new VolanteDoSertaoApp();
