import './ui/styles/cordel.css';
import { EventBus, GameEngine, GameState, GAME_PHASE } from './core/index.js';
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
import {
  HudController,
  TowerMenu,
  LevelSelectModal,
  ShopModal,
  AuthRankingModal,
  AchievementsModal,
  DailyChallengeCard,
  FloatingTextSystem,
  TutorialOverlay,
  shouldOfferTutorial,
} from './ui/index.js';
import { SaveManager } from './storage/index.js';
import { SoundManager } from './audio/index.js';
import { ApiClient, sendTelemetry, sendDailyResult } from './network/index.js';
import {
  buildDailyShareText,
  dailyChallengeUrl,
  formatDailyDateLabel,
  getDailyChallenge,
  getDailyDateString,
  parseDailyChallengeParam,
} from './core/DailyChallenge.js';

/**
 * Orquestrador principal do jogo Volante do Sertão (100 Níveis × 10 Ondas).
 * Inclui áudio balístico realista, visual cel-shaded artesanal, Armaria permanente
 * com Créditos por nível e sincronização com conta/histórico/ranking no PostgreSQL.
 */
class VolanteDoSertaoApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    if (!this.canvas) throw new Error('Canvas #game-canvas não encontrado.');

    this.eventBus = new EventBus();
    this.saveManager = new SaveManager();
    this.apiClient = new ApiClient();
    this.soundManager = new SoundManager(
      this.saveManager.data.settings.muted,
      this.saveManager.data.settings.music
    );
    // O baião só pode começar após um gesto do jogador (política de autoplay
    // dos navegadores): primeiro clique/tecla libera o áudio e a música entra.
    const startAudioOnce = () => {
      this.soundManager.startMusic();
      window.removeEventListener('pointerdown', startAudioOnce);
      window.removeEventListener('keydown', startAudioOnce);
    };
    window.addEventListener('pointerdown', startAudioOnce);
    window.addEventListener('keydown', startAudioOnce);
    this.gameState = new GameState(this.eventBus);

    this.gameState.setAutoCall(this.saveManager.data.settings.autoCall);
    this.gameState.setSpeed(this.saveManager.data.settings.defaultSpeed || 1);

    this.sceneManager = new SceneManager(this.canvas);
    this.isoCamera = new IsometricCamera(this.canvas);
    this.sceneManager.onResize((w, h) => this.isoCamera.resize(w, h));

    this.mapBuilder = new MapBuilder(this.sceneManager);
    this.dustParticles = new DustParticles(this.sceneManager.scene);

    this.pathSystem = new PathSystem();
    this.vfxSystem = new VfxSystem(this.sceneManager.scene);
    this.floatingText = new FloatingTextSystem({
      container: document.getElementById('float-text-layer'),
      camera: this.isoCamera.camera,
      canvas: this.canvas,
      eventBus: this.eventBus,
    });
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
    this._levelStartWallTime = Date.now();
    this._telemetry = null;
    this.dailyMode = null; // { date, challenge } quando jogando o Desafio do Dia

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

    this.levelModal = new LevelSelectModal({
      saveManager: this.saveManager,
      gameState: this.gameState,
      onSelectLevel: (lvl) => this.loadLevel(lvl),
    });

    this.shopModal = new ShopModal({
      saveManager: this.saveManager,
      soundManager: this.soundManager,
      onShopChanged: () => {
        this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
        this.hud.syncAll();
        if (this.towerMenu.selectedTower) {
          this.towerMenu.selectTower(this.towerMenu.selectedTower, this.rangeMultiplier);
        }
        this._syncCloudProgress();
      },
    });

    this.authRankingModal = new AuthRankingModal({
      apiClient: this.apiClient,
      saveManager: this.saveManager,
      onAuthChanged: (user) => {
        this.hud.setAuthUser(user);
        this.hud.syncAll();
      },
    });

    this.achievementsModal = new AchievementsModal({ saveManager: this.saveManager });

    this.towerMenu = new TowerMenu({
      gameState: this.gameState,
      saveManager: this.saveManager,
      eventBus: this.eventBus,
      placementSystem: this.placementSystem,
      camera: this.isoCamera.camera,
      canvas: this.canvas,
      callbacks: {
        onUpgradeTower: (t) => this.upgradeTower(t),
        onSpecializeTower: (t, specId) => this.specializeTower(t, specId),
        onOverchargeTower: (t) => this.overchargeTower(t),
        onSellTower: (t) => this.sellTower(t),
        onOpenShop: (tabId) => this.shopModal.open(tabId),
        onOpenAchievements: () => this.achievementsModal.open(),
      },
    });

    this.hud = new HudController({
      gameState: this.gameState,
      eventBus: this.eventBus,
      waveSystem: this.waveSystem,
      soundManager: this.soundManager,
      saveManager: this.saveManager,
      callbacks: {
        onStartWave: () => this._startWave(),
        onRestartLevel: () =>
          this.dailyMode
            ? this.loadDailyChallenge(this.dailyMode.date)
            : this.loadLevel(this.gameState.level),
        onLoadLevel: (lvl) => this.loadLevel(lvl),
        onOpenLevels: () => this.levelModal.open(),
        onOpenShop: (tab) => this.shopModal.open(tab),
        onOpenRanking: () => this.authRankingModal.openRanking(),
        onOpenAchievements: () => this.achievementsModal.open(),
        onOpenAccount: () => this.authRankingModal.openAccount(),
        onResetCamera: () => this.isoCamera.resetView(),
        onOpenHelp: () => this._openTutorial(),
        onExitDaily: () => this.exitDailyChallenge(),
        onShareDaily: (date) => this.shareDailyResult(date),
      },
    });

    this.dailyCard = new DailyChallengeCard({
      saveManager: this.saveManager,
      callbacks: {
        onPlayDaily: (date) => this.loadDailyChallenge(date),
        onExitDaily: () => this.exitDailyChallenge(),
        onShareDaily: (date) => this.shareDailyResult(date),
      },
    });

    // Clicar no badge de Créditos também abre a Armaria
    document.getElementById('hud-credits')?.addEventListener('click', () => this.shopModal.open());

    // Registra vitória -> Créditos permanentes + localStorage + PostgreSQL
    this.eventBus.on('level:victory', (payload) => {
      if (this.dailyMode) {
        const durationSec = Math.max(1, Math.round((Date.now() - this._levelStartWallTime) / 1000));
        const recorded = this.saveManager.recordDailyResult({
          date: this.dailyMode.date,
          result: 'victory',
          wavesCleared: 10,
          stars: payload.stars,
          livesRemaining: payload.livesRemaining,
          kills: payload.kills,
          durationSec,
        });
        this.hud.showAchievementToasts(recorded.newAchievements);
        if (!this.saveManager.data.settings.freePlayUnlocked) {
          sendDailyResult({
            date: this.dailyMode.date,
            result: 'victory',
            wavesCleared: 10,
            stars: payload.stars,
            durationSec,
          });
          this._syncCloudProgress();
        }
        this.dailyCard.refresh();
        this.eventBus.emit('level:victoryProcessed', {
          ...payload,
          creditsEarned: 0,
          daily: {
            date: this.dailyMode.date,
            label: formatDailyDateLabel(this.dailyMode.date),
          },
        });
        return;
      }
      this._telemetryFinish('level_complete');
      if (this.saveManager.data.settings.freePlayUnlocked) {
        // Modo Livre é só teste: não grava progresso, créditos nem nuvem.
        this.eventBus.emit('level:victoryProcessed', { ...payload, creditsEarned: 0 });
        return;
      }
      const durationSec = Math.max(1, Math.round((Date.now() - this._levelStartWallTime) / 1000));
      const rewardInfo = this.saveManager.recordVictory({
        ...payload,
        speed: this.gameState.speed,
        durationSec,
      });
      this.hud.showAchievementToasts(rewardInfo.newAchievements);
      this.eventBus.emit('level:victoryProcessed', {
        ...payload,
        creditsEarned: rewardInfo.creditsEarned,
      });
      this._recordCloudMatch({
        level: payload.level,
        result: 'victory',
        wavesCleared: 10,
        stars: payload.stars,
        kills: payload.kills,
        bossKills: payload.bossKills,
        creditsEarned: rewardInfo.creditsEarned,
        livesRemaining: payload.livesRemaining,
        durationSec,
      });
    });

    // Registra derrota no histórico (local + PostgreSQL)
    this.eventBus.on('state:phase', ({ phase }) => {
      if (phase === GAME_PHASE.DEFEAT) {
        if (this.dailyMode) {
          const durationSec = Math.max(
            1,
            Math.round((Date.now() - this._levelStartWallTime) / 1000)
          );
          const wavesCleared = Math.max(0, this.gameState.wave - 1);
          const recorded = this.saveManager.recordDailyResult({
            date: this.dailyMode.date,
            result: 'defeat',
            wavesCleared,
            stars: 0,
            livesRemaining: 0,
            kills: this.waveSystem.levelKills,
            durationSec,
          });
          this.hud.showAchievementToasts(recorded.newAchievements);
          if (!this.saveManager.data.settings.freePlayUnlocked) {
            sendDailyResult({
              date: this.dailyMode.date,
              result: 'defeat',
              wavesCleared,
              stars: 0,
              durationSec,
            });
            this._syncCloudProgress();
          }
          this.dailyCard.refresh();
          return;
        }
        this._telemetryFinish('level_complete');
        if (this.saveManager.data.settings.freePlayUnlocked) return;
        const durationSec = Math.max(1, Math.round((Date.now() - this._levelStartWallTime) / 1000));
        const matchData = {
          level: this.gameState.level,
          result: 'defeat',
          wavesCleared: Math.max(0, this.gameState.wave - 1),
          stars: 0,
          kills: this.waveSystem.levelKills,
          bossKills: this.waveSystem.levelBossKills,
          creditsEarned: 0,
          livesRemaining: 0,
          durationSec,
        };
        this.saveManager.recordDefeat(matchData);
        this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
        this._recordCloudMatch(matchData);
      }
    });

    this.engine = new GameEngine({ gameState: this.gameState, eventBus: this.eventBus });
    this.engine.addRealtimeUpdater((rawDt) => {
      this.isoCamera.update(rawDt);
      this.towerMenu.updatePosition();
      this.floatingText.update(rawDt);
      this.hud.updateRealtime();
    });
    this.engine.addSimUpdater((simDt) => {
      this.dustParticles.update(simDt);
      this.mapBuilder.update(simDt);
      this.waveSystem.update(
        simDt,
        this.vfxSystem,
        this.mapBuilder.villageController,
        this.isoCamera.camera
      );
      this.combatSystem.update(simDt, this.towers, this.waveSystem.enemies);
      this.vfxSystem.update(simDt);
    });
    this.engine.addRenderer(() => {
      this.sceneManager.render(this.isoCamera.camera);
    });

    this.tutorial = new TutorialOverlay({ saveManager: this.saveManager });
    this._bindShortcuts();
    window.addEventListener('pagehide', () => this._telemetryAbandonIfUnfinished());

    const initialLevel = Math.min(
      this.saveManager.getUnlockedLevel(),
      this.saveManager.data.currentLevel || 1
    );
    const dailyParam = parseDailyChallengeParam(window.location.search);
    if (dailyParam) {
      this.loadDailyChallenge(dailyParam.date);
      this.hud.showToast(
        `📅 Desafio de ${formatDailyDateLabel(dailyParam.date)} carregado pelo link compartilhado!`
      );
    } else {
      this.loadLevel(initialLevel);
      if (initialLevel === 1 && shouldOfferTutorial(this.saveManager.data)) {
        this.tutorial.start();
      }
    }
    this.engine.start();
    const retroactive = this.saveManager.takeRetroactiveAchievements();
    if (retroactive.length > 0) {
      this.hud.showToast(
        `🏅 ${retroactive.length} conquista${retroactive.length > 1 ? 's' : ''} desbloqueada${retroactive.length > 1 ? 's' : ''} pelo seu progresso!`,
        'achievement'
      );
    }

    // Verifica sessão PostgreSQL silenciosamente sem travar o início do jogo
    this._bootstrapSession();

    window.__VOLANTE__ = this;
  }

  async _bootstrapSession() {
    const res = await this.apiClient.getSession();
    if (res.ok && res.data.user) {
      if (res.data.progress) {
        this.saveManager.applyCloudProgress(res.data.progress);
      }
      this.hud.setAuthUser(res.data.user);
      this.hud.syncAll();
      const retroactive = this.saveManager.takeRetroactiveAchievements();
      if (retroactive.length > 0) {
        this.hud.showToast(
          `🏅 ${retroactive.length} conquista${retroactive.length > 1 ? 's' : ''} desbloqueada${retroactive.length > 1 ? 's' : ''} pelo seu progresso!`,
          'achievement'
        );
        this._syncCloudProgress();
      }
    }
  }

  async _syncCloudProgress() {
    if (!this.apiClient.user || this.saveManager.data.settings.freePlayUnlocked) return;
    await this.apiClient.syncProgress(this.saveManager.exportForCloud());
  }

  async _recordCloudMatch(matchData) {
    if (!this.apiClient.user || this.saveManager.data.settings.freePlayUnlocked) return;
    await this.apiClient.recordMatch(matchData);
    await this.apiClient.syncProgress(this.saveManager.exportForCloud());
  }

  loadLevel(levelNumber) {
    this.dailyMode = null;
    this.dailyCard?.setActiveDate(null);
    const cfg = generateLevelConfig(levelNumber);
    const waves = generateWavesForLevel(levelNumber, cfg.routes.length);
    this._applyLevelConfig(cfg, waves);
    this.saveManager.setCurrentLevel(cfg.level);
    if (!this.saveManager.data.settings.freePlayUnlocked) {
      this._telemetry = { level: cfg.level, startedAt: Date.now(), finished: false };
      sendTelemetry('level_start', cfg.level, 0);
    } else {
      this._telemetry = null;
    }
  }

  /**
   * Desafio do Dia (issue #76): mesma seed para todo mundo na data,
   * sem tocar em progresso, créditos ou telemetria da campanha.
   */
  loadDailyChallenge(date = getDailyDateString()) {
    const challenge = getDailyChallenge(date);
    if (!challenge) return false;
    const cfg = generateLevelConfig(challenge.equivalentLevel, {
      seed: challenge.seed,
      modifierId: challenge.modifierId,
    });
    cfg.dailyDate = date;
    cfg.dailyLabel = formatDailyDateLabel(date);
    const waves = generateWavesForLevel(challenge.equivalentLevel, cfg.routes.length, {
      seed: challenge.seed,
      densityMultiplier: challenge.densityMultiplier,
      intervalMultiplier: challenge.intervalMultiplier,
    });
    this._telemetryAbandonIfUnfinished();
    this.dailyMode = { date, challenge };
    this._telemetry = null;
    this._applyLevelConfig(cfg, waves);
    this.dailyCard?.setActiveDate(date);
    this.hud.showToast(
      `📅 Desafio de ${cfg.dailyLabel}: nível equivalente ${challenge.equivalentLevel}, mesmo bando pra todo mundo!`
    );
    return true;
  }

  exitDailyChallenge() {
    this.dailyMode = null;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('desafio');
      window.history.replaceState(null, '', url);
    } catch {
      // Sem URL válida (file://), só volta para a campanha.
    }
    const level = Math.min(
      this.saveManager.getUnlockedLevel(),
      this.saveManager.data.currentLevel || 1
    );
    this.loadLevel(level);
  }

  async shareDailyResult(date) {
    const targetDate = date || this.dailyMode?.date || getDailyDateString();
    const best = this.saveManager.getDailyResult(targetDate);
    if (!best) {
      this.hud.showToast('📅 Conclua o desafio primeiro para compartilhar o resultado.');
      return;
    }
    const url = dailyChallengeUrl(window.location.origin, targetDate);
    const text = buildDailyShareText({ ...best, url });
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Desafio do Dia — Volante do Sertão', text, url });
        return;
      }
      throw new Error('Web Share indisponível');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(text);
        this.hud.showToast('📣 Resultado copiado! Cola onde quiser compartilhar.');
      } catch {
        this.hud.showToast(`📣 Compartilha aí: ${url}`);
      }
    }
  }

  _applyLevelConfig(cfg, waves) {
    this._telemetryAbandonIfUnfinished();
    this.placementSystem.cancelPlacing();
    this.towerMenu.selectTower(null);
    this._clearTowers();
    this.combatSystem.clear();
    this.vfxSystem.clear();
    this.floatingText.clear();

    this.currentLevelConfig = cfg;
    this._levelStartWallTime = Date.now();

    const built = this.mapBuilder.build(cfg);
    this.pathSystem.configure(built.curves, cfg.terrainZones);

    this.rangeMultiplier = cfg.modifier?.towerRangeMultiplier ?? 1.0;
    this.combatSystem.setRangeMultiplier(this.rangeMultiplier);
    this.placementSystem.setRangeMultiplier(this.rangeMultiplier);

    const dustIntensity = cfg.modifier?.dustIntensity ?? 1.0;
    this.dustParticles.setIntensity(dustIntensity, cfg.biome.atmosphere.fogColor);

    // Aplica bônus permanentes comprados na Armaria (Muralha de Taipa + Cofre do Delegado)
    const bonusLives = this.saveManager.getShopBonusLives();
    const bonusReis = this.saveManager.getShopBonusStartingReis();

    this.gameState.resetForLevel({
      level: cfg.level,
      lives: cfg.maxLives + bonusLives,
      reis: cfg.startingReis + bonusReis,
      totalWaves: cfg.totalWaves,
    });

    this.waveSystem.loadLevel(cfg, waves);
    this.hud.setLevelMeta(cfg);

    if (cfg.modifier) {
      this.hud.showToast(`${cfg.modifier.icon} ${cfg.modifier.name}: ${cfg.modifier.description}`);
    }
  }

  _telemetryDurationSec() {
    return this._telemetry ? (Date.now() - this._telemetry.startedAt) / 1000 : 0;
  }

  _telemetryFinish(event) {
    if (!this._telemetry || this._telemetry.finished) return;
    this._telemetry.finished = true;
    sendTelemetry(event, this._telemetry.level, this._telemetryDurationSec());
  }

  _telemetryAbandonIfUnfinished() {
    if (!this._telemetry || this._telemetry.finished) return;
    // Só conta abandono de quem realmente jogou um pouco do nível.
    if (this._telemetryDurationSec() >= 5 || this.gameState.wave >= 1) {
      this._telemetryFinish('level_abandon');
    } else {
      this._telemetry.finished = true;
    }
  }

  placeTower(typeId, cell) {
    const def = TOWER_LIST.find((d) => d.id === typeId);
    if (!def || !cell || !cell.buildable || cell.tower) return false;
    if (!this.saveManager.isTowerUnlocked(def)) {
      this.hud.showToast(`🔒 ${def.name}: ${def.unlockLabel} para liberar.`);
      return false;
    }
    if (!this.economySystem.purchase(def.cost, 'build_tower')) return false;

    const tower = new Tower({ typeId, cell });
    cell.tower = tower;
    this.towers.push(tower);
    this.sceneManager.scene.add(tower.mesh);
    this.placementSystem.setTowersList(this.towers);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.35, def.auraColor, 0.35);
    this.soundManager.playBuild();
    this.hud.showAchievementToasts(this.saveManager.noteTowerBuilt(typeId));
    this.tutorial?.notify('tower_placed');
    return true;
  }

  upgradeTower(tower) {
    const cost = tower.getNextUpgradeCost();
    if (cost === null) return false;
    if (tower.level === 2 && !this.saveManager.isTowerTierUnlocked(tower.typeId, 'lvl3')) {
      this.shopModal.open(tower.typeId);
      return false;
    }
    if (!this.economySystem.purchase(cost, 'upgrade_tower')) return false;
    tower.upgrade();
    this.hud.showAchievementToasts(this.saveManager.noteTowerUpgraded(tower.level));
    tower.setSelected(true, this.rangeMultiplier);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.55, tower.def.auraColor, 0.4);
    this.soundManager.playBuild();
    return true;
  }

  specializeTower(tower, specId) {
    if (!tower.canSpecialize()) return false;
    if (!this.saveManager.isTowerTierUnlocked(tower.typeId, 'spec')) {
      this.shopModal.open(tower.typeId);
      return false;
    }
    const cost = tower.getSpecializationCost();
    if (!this.economySystem.purchase(cost, 'specialize_tower')) return false;
    tower.specialize(specId);
    this.hud.showAchievementToasts(this.saveManager.noteSpecialization());
    tower.setSelected(true, this.rangeMultiplier);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.9, 0xffd54f, 0.5);
    this.soundManager.playBuild();
    this.hud.showToast(`⭐ Especialização: ${tower.getRankLabel()}!`);
    return true;
  }

  overchargeTower(tower) {
    const cost = tower.getOverchargeCost();
    if (cost === null) return false;
    if (!this.saveManager.isTowerTierUnlocked(tower.typeId, 'overcharge')) {
      this.shopModal.open(tower.typeId);
      return false;
    }
    if (!this.economySystem.purchase(cost, 'overcharge_tower')) return false;
    tower.overcharge();
    this.hud.showAchievementToasts(this.saveManager.noteOvercharge(tower.overchargeRank));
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
    this.economySystem.refundTowerSale(tower, this.saveManager.getShopSellRefundRate());
  }

  _clearTowers() {
    for (const t of this.towers) {
      if (t.cell) t.cell.tower = null;
      this.sceneManager.scene.remove(t.mesh);
    }
    this.towers = [];
    this.placementSystem.setTowersList(this.towers);
  }

  _startWave() {
    const started = this.waveSystem.startNextWave(true);
    if (started !== false) this.tutorial?.notify('wave_started');
    return started;
  }

  _openTutorial() {
    if (this.gameState.level !== 1) this.loadLevel(1);
    this.tutorial.start();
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
        this.shopModal.close();
        this.achievementsModal.close();
        this.authRankingModal.closeAll();
      } else if (e.key === 'h' || e.key === 'H') {
        this.hud.toggleMenus();
      } else if (e.key === 'n' || e.key === 'N') {
        this._startWave();
      } else if (e.key === 'r' || e.key === 'R') {
        this.isoCamera.resetView();
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const def = TOWER_LIST[Number(e.key) - 1];
        if (def && !this.saveManager.isTowerUnlocked(def)) {
          this.hud.showToast(`🔒 ${def.name}: ${def.unlockLabel} para liberar.`);
        } else if (def) {
          this.placementSystem.startPlacing(def.id);
        }
      }
    });
  }
}

new VolanteDoSertaoApp();
