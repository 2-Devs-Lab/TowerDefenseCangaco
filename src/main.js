import './ui/styles/cordel.css';
import {
  AdaptiveQuality,
  EventBus,
  GameEngine,
  GameState,
  GAME_PHASE,
  initialQualityLevel,
} from './core/index.js';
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
  CampMenu,
  CoopPanel,
  SettingsModal,
  FloatingTextSystem,
  TutorialOverlay,
  shouldOfferTutorial,
} from './ui/index.js';
import { SaveManager } from './storage/index.js';
import { SoundManager } from './audio/index.js';
import { ApiClient, CoopClient, sendTelemetry, sendDailyResult } from './network/index.js';
import {
  buildDailyShareText,
  dailyChallengeUrl,
  formatDailyDateLabel,
  getDailyChallenge,
  getDailyDateString,
  parseDailyChallengeParam,
} from './core/DailyChallenge.js';
import { POWER_DEFS } from './core/Powers.js';
import {
  buildCoopRoutes,
  coopRoomUrl,
  parseCoopRoomParam,
  scaleWavesForCoop,
  coopCreditsReward,
} from './core/Coop.js';
import { generateEndlessWave } from './core/EndlessMode.js';
import { buildVictoryShareText } from './core/Polish.js';
import { ABILITY_DEFS, COSMETICS, heroDef } from './core/Expansion.js';
import {
  installDesktopUpdateNotifications,
  registerPwa,
  shareBaseUrl,
  syncSteamAchievements,
} from './platform/Platform.js';
import { installGamepadSupport } from './platform/Gamepad.js';

/**
 * Orquestrador principal do jogo Lampião Defense (120 Níveis × 10 Ondas, Capítulo 2 desenhado à mão).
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
      this.saveManager.data.settings.music,
      this.saveManager.data.settings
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
    this.soundManager.setGameSpeed(this.gameState.speed);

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
      gameState: this.gameState,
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
    this.screen = 'camp'; // 'camp' (acampamento) | 'battle' (batalha limpa)
    this._powerCooldowns = {};
    this._abilityCooldowns = new Map();
    this._waveEventRangeMultiplier = 1;
    this._coopPingKind = 'defender';
    this._powerTargetingId = null;
    this.endlessRun = null; // {level, wavesSurvived, creditsAwarded, finalized, summary}
    this.coop = null; // {code, room, meId, battleLoaded, resultRecorded}
    this._coopApplyingRemote = false;
    this._pendingCoopCode = parseCoopRoomParam(window.location.search);

    this.placementSystem = new GridPlacementSystem({
      canvas: this.canvas,
      scene: this.sceneManager.scene,
      camera: this.isoCamera.camera,
      mapBuilder: this.mapBuilder,
      gameState: this.gameState,
      eventBus: this.eventBus,
      onPlaceTower: (typeId, cell) => this.placeTower(typeId, cell),
      onPlaceHero: (hero, cell) => this.placeHero(hero, cell),
      onSelectTower: (tower) => this.towerMenu.selectTower(tower, this.rangeMultiplier),
      onEnemyPick: (enemy) => this._pickManualTarget(enemy),
      getEnemies: () => this.waveSystem.enemies,
      getCosmetic: () => this._equippedCosmetic(),
    });

    this.levelModal = new LevelSelectModal({
      saveManager: this.saveManager,
      gameState: this.gameState,
      onSelectLevel: (lvl) => this.startBattleLevel(lvl),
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
        if (this.campMenu?.visible) this.campMenu.render();
      },
    });

    this.authRankingModal = new AuthRankingModal({
      apiClient: this.apiClient,
      saveManager: this.saveManager,
      onAuthChanged: (user) => {
        this.hud.setAuthUser(user);
        this.hud.syncAll();
        if (user && this._pendingCoopCode && !this.coop) {
          const code = this._pendingCoopCode;
          this._pendingCoopCode = null;
          this._coopJoin(code);
        }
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
        onUseAbility: (t) => this.useAbility(t),
        getAbilityCooldown: (t) => this._abilityCooldownRemaining(t),
        onOpenShop: (tabId) => this.shopModal.open(tabId),
        onOpenAchievements: () => this.achievementsModal.open(),
        getHeroState: () => this._heroState(),
        onHeroUnavailable: (hero) =>
          this.hud.showToast(`👑 ${hero.name} já está em campo nesta partida.`),
        onClearManualTarget: (t) => this._setManualTarget(t, null),
        onTargetModeChange: (t) => this._syncTargetMode(t),
      },
    });

    this.settingsModal = new SettingsModal({
      getSettings: () => this.saveManager.data.settings,
      onChange: (partial) => this._updateSettings(partial),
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
          this.coop
            ? this.hud.showToast('👥 No coop, saiam da sala para recomeçar outra partida.')
            : this.dailyMode
              ? this.loadDailyChallenge(this.dailyMode.date)
              : this.loadLevel(this.gameState.level),
        onLoadLevel: (lvl) => this.startBattleLevel(lvl),
        onNextLevelCamp: (lvl) => this.showCamp(lvl),
        onExitToCamp: () => (this.coop ? this._coopConfirmLeave() : this.showCamp()),
        onTogglePause: () => this._togglePauseRequest(),
        onSetSpeed: (speed) => this._setSpeedRequest(speed),
        onUsePower: (powerId) => this.usePower(powerId),
        onStartEndless: () => (this.coop ? this._coopStartEndless() : this.startEndless()),
        getEndlessSummary: () => this._endlessSummary(),
        onOpenLevels: () => this.levelModal.open(),
        onOpenShop: (tab) => this.shopModal.open(tab),
        onOpenRanking: () => this._openRanking(),
        onOpenAchievements: () => this.achievementsModal.open(),
        onOpenAccount: () => this.authRankingModal.openAccount(),
        onResetCamera: () => this.isoCamera.resetView(),
        onOpenHelp: () => this._openTutorial(),
        onOpenSettings: () => this.settingsModal.open(),
        onExitDaily: () => this.showCamp(),
        onShareDaily: (date) => this.shareDailyResult(date),
        onShareVictory: (payload) => this.shareVictoryResult(payload),
        onMenusHiddenChanged: (hidden) => this.isoCamera.setMenusHidden(hidden),
      },
    });

    this.dailyCard = new DailyChallengeCard({
      saveManager: this.saveManager,
      callbacks: {
        onPlayDaily: (date) => this.startDailyBattle(date),
        onExitDaily: () => this.showCamp(),
        onShareDaily: (date) => this.shareDailyResult(date),
      },
    });

    this.campMenu = new CampMenu({
      saveManager: this.saveManager,
      callbacks: {
        onStartLevel: (lvl) => this.startBattleLevel(lvl),
        onStartDaily: () => this.startDailyBattle(),
        onOpenCoop: () => this._openCoop(),
        onOpenLevels: () => this.levelModal.open(),
        onOpenShop: () => this.shopModal.open(),
        onOpenAchievements: () => this.achievementsModal.open(),
        onOpenRanking: () => this._openRanking(),
        onOpenAccount: () => this.authRankingModal.openAccount(),
        onOpenHelp: () => this._openTutorial(),
        onShowToast: (message) => this.hud.showToast(message),
        onOpenSettings: () => this.settingsModal.open(),
        onSelectHero: (heroId) => {
          const result = this.saveManager.selectHero(heroId);
          if (result.ok) {
            this.hud.showToast(
              `${result.hero.icon} ${result.hero.name} escolhido como herói da partida!`
            );
            this.towerMenu.refreshDock();
            this._syncCloudProgress();
          } else if (result.reason === 'locked') {
            this.hud.showToast(
              `🔒 Faltam ${result.missingKills.toLocaleString('pt-BR')} abates para liberar ${result.hero.name}.`
            );
          }
          return result;
        },
        onBuyCharacter: (typeId) => {
          const def = TOWER_LIST.find((d) => d.id === typeId);
          const result = this.saveManager.buyCharacter(typeId);
          if (result.ok) {
            this.soundManager.playShopBuy?.();
            this.hud.showToast(
              `🎉 ${def?.name || 'Personagem'} liberado por ${result.cost} créditos!`
            );
            this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
            this.hud.syncAll();
            this._syncCloudProgress();
          } else if (result.reason === 'insufficient-credits') {
            this.hud.showToast(
              `🎖️ Faltam ${result.missing} créditos para liberar ${def?.name || 'o personagem'} (${result.cost}).`
            );
          } else if (result.reason === 'already-unlocked') {
            this.hud.showToast(`✅ ${def?.name || 'Personagem'} já está liberado.`);
          }
          return result;
        },
        onUnlockCharacterWithKills: (typeId) => {
          const def = TOWER_LIST.find((d) => d.id === typeId);
          const result = this.saveManager.unlockCharacterWithKills(typeId);
          if (result.ok) {
            this.soundManager.playShopBuy?.();
            this.hud.showToast(
              `🎉 ${def?.name || 'Personagem'} liberado com ${result.cost.toLocaleString('pt-BR')} abates! Saldo: ${result.balance.toLocaleString('pt-BR')}.`
            );
            this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
            this.hud.syncAll();
            this._syncCloudProgress();
          } else if (result.reason === 'insufficient-kills') {
            this.hud.showToast(
              `💀 Faltam ${result.missing.toLocaleString('pt-BR')} abates para liberar ${def?.name || 'o personagem'} (${result.cost.toLocaleString('pt-BR')}).`
            );
          } else if (result.reason === 'already-unlocked') {
            this.hud.showToast(`✅ ${def?.name || 'Personagem'} já está liberado.`);
          }
          return result;
        },
        onClaimDailyReward: () => {
          const claimed = this.saveManager.claimDailyReward();
          if (claimed) {
            this.soundManager.playShopBuy?.();
            this.hud.showToast(
              `🎁 Recompensa diária: +🎖️ ${claimed.credits} créditos · 🔥 ${claimed.streak} dia(s) de sequência!`
            );
            this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
            this.hud.syncAll();
            this._syncCloudProgress();
          }
          return claimed;
        },
        onClaimWeeklyMission: (missionId) => {
          const claimed = this.saveManager.claimWeeklyMission(missionId);
          if (claimed) {
            this.soundManager.playShopBuy?.();
            this.hud.showToast(`🎯 Missão semanal cumprida: +🎖️ ${claimed.credits} créditos!`);
            this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
            this.hud.syncAll();
            this._syncCloudProgress();
          }
          return claimed;
        },
        onBuyTalent: (talentId) => {
          const result = this.saveManager.buyTalent(talentId);
          if (result.ok) {
            this.soundManager.playShopBuy?.();
            this.hud.showToast(`${result.talent.icon} Talento ${result.talent.name} aprendido!`);
            this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
            this.hud.syncAll();
            this._syncCloudProgress();
          } else if (result.reason === 'insufficient-credits')
            this.hud.showToast(`🎖️ Faltam ${result.missing} créditos para esse talento.`);
          return result;
        },
        onEquipCosmetic: (cosmeticId) => {
          const result = this.saveManager.equipCosmetic(cosmeticId);
          if (result.ok) {
            this.hud.showToast(
              result.equipped
                ? `${result.cosmetic.icon} ${result.cosmetic.name} equipado em todo o bando!`
                : `${result.cosmetic.icon} ${result.cosmetic.name} desequipado. Bando no visual padrão.`
            );
            this._syncCloudProgress();
          }
          return result;
        },
      },
    });

    this.coopPanel = new CoopPanel({
      callbacks: {
        onCreate: (isPublic) => this._coopCreate(isPublic),
        onJoin: (code) => this._coopJoin(code),
        onReady: () => this._coopAct({ type: 'ready', ready: true }),
        onStart: () => this._coopAct({ type: 'start' }),
        onLeave: () => this._coopConfirmLeave(),
        onSetLevel: (level) => this._coopAct({ type: 'set_level', level }),
        onChat: (phraseId) => this._coopAct({ type: 'chat', phraseId }),
        onRefreshLobby: () => this._coopRefreshLobby(),
        onSetPublic: (isPublic) => this._coopAct({ type: 'set_public', isPublic }),
        onEmote: (emoteId) => this._coopAct({ type: 'emote', emoteId }),
        onPingKind: (kind) => {
          this._coopPingKind = kind;
          this.hud.showToast('📍 Toque no mapa para marcar para o bando.');
        },
        onCopyLink: () => this._coopCopyLink(),
      },
    });
    this.coopClient = new CoopClient({
      onEvent: (event) => this._onCoopEvent(event),
      onSnapshot: (room) => this._onCoopSnapshot(room),
    });
    this._bindCoopReports();
    this.eventBus.on('wave:event', ({ event }) => this._applyWaveEvent(event));
    this.eventBus.on('wave:completed', () => {
      this._waveEventRangeMultiplier = 1;
      this._refreshRangeMultiplier();
    });

    // Clicar no badge de Créditos também abre a Armaria
    document.getElementById('hud-credits')?.addEventListener('click', () => this.shopModal.open());

    // Registra vitória -> Créditos permanentes + localStorage + PostgreSQL
    this.eventBus.on('endless:waveCompleted', ({ endlessWaves }) => {
      if (!this.endlessRun) return;
      this.endlessRun.wavesSurvived = endlessWaves;
      const freePlay = this.saveManager.data.settings.freePlayUnlocked;
      const reward = this.saveManager.recordEndlessWave(this.endlessRun);
      this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
      if (endlessWaves % 25 === 0) {
        this.soundManager.playVictory?.({ flourishOnly: true });
        this.hud.showToast(
          freePlay
            ? `🎉 ${endlessWaves} ondas sem limites! (Modo Livre: sem prêmio nem recorde)`
            : reward.milestonePower
              ? `🎉 ${endlessWaves} ondas sem limites! Prêmio: ${reward.milestonePower.icon} ${reward.milestonePower.name} no estoque!`
              : `🎉 ${endlessWaves} ondas sem limites! Estoques cheios: prêmio de +🎖️ ${reward.milestoneCredits} Créditos!`,
          'achievement'
        );
      } else if (endlessWaves % 10 === 0) {
        this.hud.showToast(`♾️ ${endlessWaves} ondas sem limites sobrevividas! A horda aperta…`);
      }
      this.hud.syncAll();
      if (!freePlay) this._syncCloudProgress();
    });

    this.eventBus.on('level:victory', (payload) => {
      if (this.coop) return; // vitória coop vem do servidor da sala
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
          durationSec,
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
        this.eventBus.emit('level:victoryProcessed', {
          ...payload,
          creditsEarned: 0,
          durationSec: Math.max(1, Math.round((Date.now() - this._levelStartWallTime) / 1000)),
        });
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
        durationSec,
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
        if (this.coop) return; // derrota coop vem do servidor da sala
        if (this.endlessRun) {
          this._finalizeEndlessRun();
          if (!this.saveManager.data.settings.freePlayUnlocked) this._syncCloudProgress();
          return;
        }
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
      this.placementSystem.updatePreview(rawDt);
      this.floatingText.update(rawDt);
      this.hud.updateRealtime();
      this._tickPowerCooldowns(rawDt);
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

    // Qualidade adaptativa (issue #95): FPS real sobe/desce o degrau
    // (resolução, sombras, efeitos, poeira) com histerese, alvo 60fps.
    this.adaptiveQuality = new AdaptiveQuality({
      start: initialQualityLevel({
        coarsePointer: window.matchMedia?.('(pointer: coarse)').matches,
        viewportWidth: window.innerWidth,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: navigator.deviceMemory,
      }),
      downSamples: 2,
    });
    this._applySettings(this.saveManager.data.settings);
    this._applyQuality(this.adaptiveQuality.preset);
    this.eventBus.on('engine:fps', ({ fps }) => {
      const changed = this.adaptiveQuality.sample(fps);
      if (changed) this._applyQuality(this.adaptiveQuality.preset);
    });

    this.tutorial = new TutorialOverlay({ saveManager: this.saveManager });
    this._bindShortcuts();
    // Mira de poder: toque no mapa aplica Dinamite/Fogueira no ponto.
    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (this.screen !== 'battle') return;
        if (!this._powerTargetingId && this.coop && e.altKey) {
          const point = this.placementSystem.groundPointFromEvent(e);
          if (point) {
            e.preventDefault();
            e.stopPropagation();
            this._coopAct({ type: 'map_ping', kind: this._coopPingKind, x: point.x, z: point.z });
          }
          return;
        }
        if (!this._powerTargetingId) return;
        const point = this.placementSystem.groundPointFromEvent(e);
        if (!point) return;
        e.preventDefault();
        e.stopPropagation();
        const def = POWER_DEFS[this._powerTargetingId];
        this._applyPowerNow(def, point);
      },
      true
    );
    window.addEventListener('pagehide', () => this._telemetryAbandonIfUnfinished());
    // Voltar do tab em coop: ressincroniza com a sala (snapshot novo).
    // A simulação não parou (relógio de tempo real do motor); o snapshot
    // só realinha pausa/velocidade/torres/vidas/onda com o bando.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.coop) this.coopClient.resync();
    });
    window.addEventListener('focus', () => {
      if (this.coop && this.coopClient.eventSource?.readyState === EventSource.CLOSED) {
        this.coopClient.resync();
      }
    });
    window.addEventListener('online', () => {
      if (this.coop) this.coopClient.resync();
    });

    const initialLevel = Math.min(
      this.saveManager.getUnlockedLevel(),
      this.saveManager.data.currentLevel || 1
    );
    const dailyParam = parseDailyChallengeParam(window.location.search);
    // Mapa de fundo do acampamento; a batalha só começa no botão iniciar.
    this.loadLevel(initialLevel, { backdrop: true });
    if (dailyParam) {
      this.startDailyBattle(dailyParam.date);
      this.hud.showToast(
        `📅 Desafio de ${formatDailyDateLabel(dailyParam.date)} carregado pelo link compartilhado!`
      );
    } else {
      this.showCamp(initialLevel);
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
    this._bootstrapSession().then(() => {
      if (this._pendingCoopCode) {
        if (this.apiClient.user) {
          const code = this._pendingCoopCode;
          this._pendingCoopCode = null;
          this._coopJoin(code);
        } else {
          this.hud.showToast('👥 Faça login para entrar na sala coop do link.');
          this.coopPanel.show();
        }
      }
    });

    window.__VOLANTE__ = this;
  }

  async _bootstrapSession() {
    const res = await this.apiClient.getSession();
    if (res.ok && res.data.user) {
      if (res.data.progress) {
        this.saveManager.applyCloudProgress(res.data.progress);
        this._applySettings(this.saveManager.data.settings);
        this.towerMenu.refreshDock();
        if (this.campMenu?.visible) this.campMenu.render();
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

  /** Aplica configurações ao vivo: áudio, acessibilidade e qualidade. */
  _applySettings(settings) {
    const reduceMotionChanged = this._lastReduceMotion !== Boolean(settings.reduceMotion);
    this._lastReduceMotion = Boolean(settings.reduceMotion);
    const root = document.documentElement;
    root.classList.toggle('text-large', settings.textScale === 'large');
    root.classList.toggle('text-xlarge', settings.textScale === 'xlarge');
    root.classList.toggle('high-contrast', Boolean(settings.highContrast));
    root.classList.toggle('colorblind', Boolean(settings.colorblind));
    root.classList.toggle('reduce-motion', Boolean(settings.reduceMotion));
    this.soundManager.setVolumes(settings);
    this.soundManager.setMuted(settings.muted);
    if (settings.music !== this.soundManager.musicEnabled) {
      this.soundManager.setMusicEnabled(settings.music);
    }
    this.placementSystem?.setColorblind(settings.colorblind);
    if (this.adaptiveQuality) {
      this.adaptiveQuality.setMode(settings.qualityMode || 'auto');
      this._applyQuality(this.adaptiveQuality.preset);
    }
    if (!this.coop) {
      this.gameState.setAutoCall(settings.autoCall);
      if (settings.defaultSpeed && settings.defaultSpeed !== this.gameState.speed) {
        try {
          this.gameState.setSpeed(settings.defaultSpeed);
        } catch {
          /* velocidade legada inválida: mantém a atual */
        }
      }
    }
    this.hud?.syncAll();
    if (reduceMotionChanged && this.campMenu?.visible) this.campMenu.render();
  }

  _updateSettings(partial) {
    const settings = this.saveManager.updateSettings(partial);
    this._applySettings(settings);
    clearTimeout(this._settingsSyncTimer);
    this._settingsSyncTimer = setTimeout(() => this._syncCloudProgress(), 700);
    return settings;
  }

  _heroState() {
    const hero = this.saveManager.getSelectedHero();
    const deployed = this.towers.some(
      (t) => t.isHero && (!this.coop || t.ownerId === this.coop.meId)
    );
    return { hero, deployed };
  }

  _refreshManualMarkers() {
    const marked = new Set(this.towers.map((t) => t.manualTarget).filter((e) => e?.alive));
    for (const enemy of this.waveSystem.enemies) {
      enemy.setManualTargetVisual(marked.has(enemy));
    }
  }

  _pickManualTarget(enemy) {
    const tower = this.towerMenu?.selectedTower;
    if (!tower || !enemy?.alive || this.screen !== 'battle') return false;
    if (this.coop && tower.ownerId !== this.coop.meId) {
      this.hud.showToast('👥 Só o dono define a mira deste personagem.');
      return true;
    }
    this._setManualTarget(tower, enemy);
    this.hud.showToast(`🎯 ${tower.displayName} focando em ${enemy.name}.`);
    return true;
  }

  _setManualTarget(tower, enemy) {
    tower.setManualTarget(enemy);
    if (this.coop && tower.coopKey) {
      if (!enemy?.coopUid && enemy) {
        this.hud.showToast('🎯 Mira manual coop precisa de inimigo da onda sincronizada.');
      } else {
        this._coopAct({
          type: 'set_target',
          key: tower.coopKey,
          manualTargetUid: enemy?.coopUid || null,
        });
      }
    }
    this._refreshManualMarkers();
    if (this.towerMenu.selectedTower === tower)
      this.towerMenu.selectTower(tower, this.rangeMultiplier);
  }

  _syncTargetMode(tower) {
    if (this.coop && tower.coopKey && tower.ownerId === this.coop.meId) {
      this._coopAct({ type: 'set_target', key: tower.coopKey, targetMode: tower.targetMode });
    }
  }

  async _recordCloudMatch(matchData) {
    if (!this.apiClient.user || this.saveManager.data.settings.freePlayUnlocked) return;
    await this.apiClient.recordMatch(matchData);
    await this.apiClient.syncProgress(this.saveManager.exportForCloud());
  }

  loadLevel(levelNumber, { backdrop = false } = {}) {
    this.dailyMode = null;
    this.dailyCard?.setActiveDate(null);
    const cfg = generateLevelConfig(levelNumber);
    const waves = generateWavesForLevel(levelNumber, cfg.routes.length);
    this._applyLevelConfig(cfg, waves);
    this.saveManager.setCurrentLevel(cfg.level);
    this._powerCooldowns = {};
    this._abilityCooldowns.clear();
    this._powerTargetingId = null;
    this.endlessRun = null;
    this.hud?.renderPowerBar(this._powerCooldowns, null);
    if (backdrop) {
      this._telemetry = null;
    } else if (!this.saveManager.data.settings.freePlayUnlocked) {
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
    this._powerCooldowns = {};
    this._abilityCooldowns.clear();
    this._powerTargetingId = null;
    this.hud?.renderPowerBar(this._powerCooldowns, null);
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
    this.showCamp(level);
  }

  /** Acampamento (menu pré-nível): pausa a simulação e mostra a tela inicial. */
  showCamp(level = null) {
    if (!this.coop) this._setCoopMode(false);
    if (this.endlessRun && !this.endlessRun.finalized) {
      this._finalizeEndlessRun();
      if (!this.saveManager.data.settings.freePlayUnlocked) this._syncCloudProgress();
    }
    this.endlessRun = null;
    this.screen = 'camp';
    this.soundManager.setMusicScene('camp');
    this.soundManager.setSanfoneiroLayer(0);
    this.dailyMode = null;
    this.dailyCard?.setActiveDate(null);
    this._powerTargetingId = null;
    this.placementSystem.cancelPlacing();
    this.towerMenu.selectTower(null);
    this.hud.hideResultModal();
    this._telemetryAbandonIfUnfinished();
    this.gameState.setPhase(GAME_PHASE.MENU);
    document.getElementById('game-root')?.classList.add('in-camp');
    const target =
      level ??
      Math.min(this.saveManager.getUnlockedLevel(), this.saveManager.data.currentLevel || 1);
    this.campMenu.show(target);
    this.hud.syncAll();
  }

  _enterBattle() {
    this.screen = 'battle';
    // Preparação da batalha (coop idem): trilha de batalha respirando;
    // chamar a onda enche, onda de chefe tensiona.
    this.soundManager.setMusicScene('battle', { intensity: 0.55 });
    document.getElementById('game-root')?.classList.remove('in-camp');
    this.campMenu.hide();
    this.hud.syncAll();
  }

  startBattleLevel(level) {
    this._enterBattle();
    this.loadLevel(level);
    if (level === 1 && shouldOfferTutorial(this.saveManager.data)) {
      this.tutorial.start();
    }
  }

  startDailyBattle(date = getDailyDateString()) {
    this._enterBattle();
    return this.loadDailyChallenge(date);
  }

  /** Sem limites (issue #87): continua no mesmo mapa após a vitória. */
  startEndless() {
    if (this.dailyMode || this.screen !== 'battle') return false;
    this.endlessRun = {
      level: this.gameState.level,
      wavesSurvived: 0,
      creditsAwarded: 0,
      finalized: false,
      summary: null,
    };
    this.waveSystem.enableEndless();
    this.soundManager.setMusicScene('battle', { intensity: 0.55 });
    const record = this.saveManager.getEndlessRecord();
    this.hud.showToast(
      `♾️ Modo sem limites! Sobreviva às ondas infinitas${record.bestWaves ? ` — recorde: ${record.bestWaves}` : ''}. A cada 25 ondas, um poder de prêmio!`
    );
    this.hud.syncAll();
    this.hud.updateRealtime();
    return true;
  }

  _finalizeEndlessRun() {
    if (!this.endlessRun || this.endlessRun.finalized) return this.endlessRun?.summary || null;
    this.endlessRun.finalized = true;
    const { record, isNewRecord } = this.saveManager.recordEndlessRun({
      level: this.endlessRun.level,
      wavesSurvived: this.endlessRun.wavesSurvived,
    });
    this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
    this.endlessRun.summary = {
      wavesSurvived: this.endlessRun.wavesSurvived,
      creditsAwarded: this.endlessRun.creditsAwarded,
      record,
      isNewRecord,
    };
    return this.endlessRun.summary;
  }

  _endlessSummary() {
    if (!this.endlessRun) return null;
    return this._finalizeEndlessRun();
  }

  _tickPowerCooldowns(dt) {
    if (this.screen !== 'battle') return;
    for (const [key, remaining] of this._abilityCooldowns) {
      const next = Math.max(0, remaining - dt);
      if (next <= 0) this._abilityCooldowns.delete(key);
      else this._abilityCooldowns.set(key, next);
    }
    let changed = false;
    for (const [id, remaining] of Object.entries(this._powerCooldowns)) {
      if (remaining <= 0) continue;
      this._powerCooldowns[id] = Math.max(0, remaining - dt);
      changed = true;
    }
    if (changed) {
      // Atualiza no máximo ~4x/s para não reconstruir botões todo frame.
      this._powerBarTick = (this._powerBarTick || 0) + dt;
      if (this._powerBarTick >= 0.25) {
        this._powerBarTick = 0;
        this.hud.renderPowerBar(this._powerCooldowns, this._powerTargetingId);
      }
    }
  }

  /** Usa um poder do estoque; mirados aguardam toque no mapa. */
  usePower(powerId) {
    const def = POWER_DEFS[powerId];
    if (!def || this.screen !== 'battle') return false;
    if (this.gameState.phase === GAME_PHASE.VICTORY || this.gameState.phase === GAME_PHASE.DEFEAT) {
      return false;
    }
    if ((this._powerCooldowns[powerId] || 0) > 0) return false;
    const freePlay = this.saveManager.data.settings.freePlayUnlocked;
    if (!freePlay && this.saveManager.getPowerStock(powerId) <= 0) {
      this.hud.showToast(`${def.icon} Sem estoque de ${def.name}. Compre no acampamento!`);
      return false;
    }
    if (def.needsTarget) {
      this._powerTargetingId = this._powerTargetingId === powerId ? null : powerId;
      this.placementSystem.cancelPlacing();
      this.hud.renderPowerBar(this._powerCooldowns, this._powerTargetingId);
      if (this._powerTargetingId) {
        this.hud.showToast(`${def.icon} ${def.name}: toque no mapa para mirar.`);
      }
      return true;
    }
    return this._applyPowerNow(def, null);
  }

  _applyPowerNow(def, point) {
    if (this.coop) {
      // Servidor valida estoque/cooldown e retransmite para o bando.
      this._coopAct({
        type: 'use_power',
        powerId: def.id,
        x: point?.x,
        z: point?.z,
      });
      this._powerTargetingId = null;
      this.hud.renderPowerBar(this._powerCooldowns, null);
      return true;
    }
    if (!this.saveManager.consumePower(def.id)) return false;
    const level = this.dailyMode ? this.dailyMode.challenge.equivalentLevel : this.gameState.level;
    const hit = this.combatSystem.applyPower(def, this.waveSystem.enemies, level, point);
    this._powerCooldowns[def.id] =
      def.cooldownSec * this.saveManager.getTalentBonuses().cooldownMultiplier;
    this._powerTargetingId = null;
    this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
    this.hud.showToast(`${def.icon} ${def.name}!${hit ? ` ${hit} inimigo(s) atingido(s).` : ''}`);
    this.hud.renderPowerBar(this._powerCooldowns, null);
    this.hud.syncAll();
    this._syncCloudProgress();
    return true;
  }

  _abilityKey(tower) {
    return tower.coopKey || `local-${tower.id}`;
  }
  _abilityCooldownRemaining(tower) {
    return this._abilityCooldowns.get(this._abilityKey(tower)) || 0;
  }
  useAbility(tower) {
    const def = tower?.heroDef?.ability || ABILITY_DEFS[tower?.typeId];
    if (!def || this.screen !== 'battle') return false;
    if (this._abilityCooldownRemaining(tower) > 0) return false;
    if (this.coop) {
      if (tower.ownerId !== this.coop.meId) {
        this.hud.showToast('👥 Só o dono usa a habilidade deste personagem.');
        return false;
      }
      this._coopAct({ type: 'use_ability', key: tower.coopKey });
      return true;
    }
    const level = this.dailyMode ? this.dailyMode.challenge.equivalentLevel : this.gameState.level;
    const hit = this.combatSystem.applyAbility(tower, this.waveSystem.enemies, level);
    this._abilityCooldowns.set(
      this._abilityKey(tower),
      def.cooldownSec * this.saveManager.getTalentBonuses().cooldownMultiplier
    );
    this.hud.showToast(`${def.icon} ${def.name}!${hit ? ` ${hit} atingido(s).` : ''}`);
    return true;
  }
  _refreshRangeMultiplier() {
    const cfg = this.currentLevelConfig;
    if (!cfg) return;
    this.rangeMultiplier =
      (cfg.modifier?.towerRangeMultiplier ?? 1) *
      (cfg.biomeGameplay?.rangeMultiplier ?? 1) *
      this._waveEventRangeMultiplier;
    this.combatSystem.setRangeMultiplier(this.rangeMultiplier);
    this.placementSystem.setRangeMultiplier(this.rangeMultiplier);
  }
  _applyWaveEvent(event) {
    if (!event) return;
    this.hud.showToast(
      `${event.icon} Evento da onda: ${event.name} — ${event.description}`,
      'achievement'
    );
    if (event.id === 'poeira') {
      this._waveEventRangeMultiplier = event.rangeMultiplier;
      this._refreshRangeMultiplier();
    }
    if (event.id === 'feira' && !this.coop) {
      const bonus = event.reisBonusPerLevel * this.gameState.level;
      this.gameState.reis += bonus;
      this.hud.showToast(`🪙 Feira: +${bonus} Réis!`);
      this.hud.syncAll();
    }
    if (event.id === 'chuva_benta') {
      if (!this.coop) {
        const healed = this.gameState.healVillage(event.heal);
        if (healed) this.hud.showToast(`🌧️ Chuva benta curou ${healed} vida(s).`);
      }
      for (const e of this.waveSystem.enemies)
        if (e.alive) e.applySlow(event.slowFactor, event.slowDuration);
    }
  }
  _equippedCosmetic() {
    const state = this.saveManager.getProgression();
    const hat = COSMETICS.find((c) => c.id === state.cosmetics.equippedHat);
    const skin = COSMETICS.find((c) => c.id === state.cosmetics.equippedSkin);
    return { hatColor: hat?.color || null, skinColor: skin?.color || null };
  }

  async _openRanking() {
    // Sincroniza antes de ler: pontos da semana recém-ganhos aparecem.
    await this._syncCloudProgress();
    await this.authRankingModal.openRanking();
  }

  async shareVictoryResult(payload = {}) {
    const url = payload.daily
      ? dailyChallengeUrl(shareBaseUrl(), payload.daily.date)
      : shareBaseUrl();
    const text = buildVictoryShareText({
      ...payload,
      dailyLabel: payload.daily?.label || '',
      coopPlayers: payload.coop?.players || 0,
      url,
    });
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Lampião Defense', text, url });
        return;
      }
      throw new Error('Web Share indisponível');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(text);
        this.hud.showToast('📣 Vitória em cordel copiada! Cola onde quiser compartilhar.');
      } catch {
        this.hud.showToast(`📣 Compartilha aí: ${url}`);
      }
    }
  }

  async shareDailyResult(date) {
    const targetDate = date || this.dailyMode?.date || getDailyDateString();
    const best = this.saveManager.getDailyResult(targetDate);
    if (!best) {
      this.hud.showToast('📅 Conclua o desafio primeiro para compartilhar o resultado.');
      return;
    }
    const url = dailyChallengeUrl(shareBaseUrl(), targetDate);
    const text = buildDailyShareText({ ...best, url });
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Desafio do Dia — Lampião Defense', text, url });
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

    this.isoCamera.setMapSize(cfg.mapSize || 22);
    const built = this.mapBuilder.build(cfg);
    this.pathSystem.configure(built.curves, cfg.terrainZones);

    this._waveEventRangeMultiplier = 1;
    this.rangeMultiplier =
      (cfg.modifier?.towerRangeMultiplier ?? 1.0) * (cfg.biomeGameplay?.rangeMultiplier ?? 1.0);
    this.combatSystem.setRangeMultiplier(this.rangeMultiplier);
    this.combatSystem.setTalentBonuses(
      cfg.coopCode
        ? {
            damageMultiplier: 1,
            fireRateMultiplier: 1,
            rangeMultiplier: 1,
            abilityDamageMultiplier: 1,
          }
        : this.saveManager.getTalentBonuses()
    );
    this.combatSystem.setBiome(cfg.biome.id);
    this.placementSystem.setRangeMultiplier(this.rangeMultiplier);

    const dustIntensity = cfg.modifier?.dustIntensity ?? 1.0;
    this.dustParticles.setIntensity(dustIntensity, cfg.biome.atmosphere.fogColor);

    // Aplica bônus permanentes comprados na Armaria (Muralha de Taipa + Cofre do Delegado)
    // Coop: vidas pela metade e Réis individuais vêm do servidor,
    // sem bônus da Armaria (justiça entre contas diferentes).
    const bonusLives = cfg.coopCode ? 0 : this.saveManager.getShopBonusLives();
    const bonusReis = cfg.coopCode ? 0 : this.saveManager.getShopBonusStartingReis();

    this.gameState.resetForLevel({
      level: cfg.level,
      lives: cfg.maxLives + bonusLives,
      reis: cfg.startingReis + bonusReis,
      totalWaves: cfg.totalWaves,
    });

    this.waveSystem.loadLevel(cfg, waves);
    this.hud.setLevelMeta(cfg);

    if (cfg.biomeGameplay) {
      this.hud.showToast(
        `${cfg.biomeGameplay.icon} ${cfg.biome.name} · ${cfg.biomeGameplay.name}: ${cfg.biomeGameplay.description}`
      );
    }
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

  _applyQuality(preset) {
    this.sceneManager.setQuality(preset);
    this.vfxSystem.setQuality(preset.effectScale);
    this.dustParticles.setQuality(preset.dustScale);
    this.floatingText.setQuality(preset.floatTextMax);
  }

  /** Sanfoneiro em campo reforça a trilha com contracanto de sanfona. */
  _syncSanfoneiroLayer() {
    this.soundManager.setSanfoneiroLayer(
      this.towers.filter((t) => t.typeId === 'sanfoneiro').length
    );
  }

  placeTower(typeId, cell) {
    if (!cell || !cell.buildable || cell.tower) return false;
    if (this.coop) {
      this._coopAct({ type: 'place_tower', typeId, row: cell.row, col: cell.col });
      return true; // confirmação chega pelo evento do servidor
    }
    const def = TOWER_LIST.find((d) => d.id === typeId);
    if (!def || !cell || !cell.buildable || cell.tower) return false;
    if (!this.saveManager.isTowerUnlocked(def)) {
      this.hud.showToast(`🔒 ${def.name} está bloqueado. Libere no acampamento.`);
      return false;
    }
    if (
      def.maxPerMatch &&
      this.towers.filter((t) => t.typeId === def.id).length >= def.maxPerMatch
    ) {
      this.hud.showToast(`👑 ${def.name} é único: só um por partida.`);
      return false;
    }
    if (!this.economySystem.purchase(def.cost, 'build_tower')) return false;

    const tower = new Tower({ typeId, cell, cosmetic: this._equippedCosmetic() });
    cell.tower = tower;
    this.towers.push(tower);
    this.sceneManager.scene.add(tower.mesh);
    this.placementSystem.setTowersList(this.towers);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.35, def.auraColor, 0.35);
    this.soundManager.playBuild();
    this._syncSanfoneiroLayer();
    this.hud.showAchievementToasts(this.saveManager.noteTowerBuilt(typeId));
    this.tutorial?.notify('tower_placed');
    return true;
  }

  placeHero(hero, cell) {
    if (!hero || !cell || !cell.buildable || cell.tower) return false;
    if (this._heroState().deployed) {
      this.hud.showToast(`👑 ${hero.name} já está em campo nesta partida.`);
      return false;
    }
    if (this.coop) {
      this._coopAct({ type: 'place_hero', heroId: hero.id, row: cell.row, col: cell.col });
      return true;
    }
    const selected = this.saveManager.getSelectedHero();
    if (selected.id !== hero.id) {
      this.hud.showToast('👑 Escolha o herói no painel Heróis do acampamento.');
      return false;
    }
    if (!this.economySystem.purchase(hero.deployCost, 'build_hero')) return false;
    const tower = new Tower({
      typeId: hero.typeId,
      cell,
      cosmetic: this._equippedCosmetic(),
      heroDef: hero,
    });
    cell.tower = tower;
    this.towers.push(tower);
    this.sceneManager.scene.add(tower.mesh);
    this.placementSystem.setTowersList(this.towers);
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.8, 0xffd54f, 0.55);
    this.soundManager.playBuild();
    this._syncSanfoneiroLayer();
    this.towerMenu.refreshDock();
    this.hud.showToast(`${hero.icon} ${hero.name} entrou em campo!`);
    this.tutorial?.notify('tower_placed');
    return true;
  }

  upgradeTower(tower) {
    if (this.coop)
      return this._coopTowerAction(tower, { type: 'upgrade_tower', key: tower.coopKey });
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
    if (this.coop) {
      return this._coopTowerAction(tower, { type: 'specialize_tower', key: tower.coopKey, specId });
    }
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
    if (this.coop)
      return this._coopTowerAction(tower, { type: 'overcharge_tower', key: tower.coopKey });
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
    if (tower.isHero) {
      this.hud.showToast('👑 Herói não pode ser vendido.');
      return;
    }
    if (this.coop) {
      this._coopTowerAction(tower, { type: 'sell_tower', key: tower.coopKey });
      return;
    }
    const idx = this.towers.indexOf(tower);
    if (idx === -1) return;
    if (tower.cell) tower.cell.tower = null;
    this.sceneManager.scene.remove(tower.mesh);
    this.towers.splice(idx, 1);
    this.placementSystem.setTowersList(this.towers);
    this._syncSanfoneiroLayer();
    const refund = this.economySystem.refundTowerSale(
      tower,
      this.saveManager.getShopSellRefundRate()
    );
    this.vfxSystem.spawnRing(tower.x, tower.z, 1.2, 0xf2b33d, 0.35);
    this.eventBus.emit('vfx:floatText', {
      x: tower.x,
      y: 1.6,
      z: tower.z,
      text: `+${refund} Réis`,
      kind: 'coin',
    });
  }

  _clearTowers() {
    for (const t of this.towers) {
      if (t.cell) t.cell.tower = null;
      this.sceneManager.scene.remove(t.mesh);
    }
    this.towers = [];
    this.placementSystem.setTowersList(this.towers);
    this._syncSanfoneiroLayer();
    this.towerMenu?.refreshDock();
  }

  _startWave() {
    if (this.coop) {
      if (this.coop.room?.hostId !== this.coop.meId) {
        this.hud.showToast('👥 Só o dono da sala chama a onda. Usa o chat rápido!');
        return false;
      }
      this._coopAct({
        type: 'start_wave',
        activeEnemies: this.waveSystem.enemies.filter((e) => e.alive).length,
        queuedEnemies: this.waveSystem.spawnQueue.length,
      });
      return true;
    }
    const started = this.waveSystem.startNextWave(true);
    if (started !== false) this.tutorial?.notify('wave_started');
    return started;
  }

  _openTutorial() {
    this.startBattleLevel(1);
    this.tutorial.start();
  }

  // --- Coop em salas (issue #90) ---

  _setCoopMode(on) {
    this.waveSystem.coopMode = on;
    this.economySystem.externalEconomy = on;
    if (!on) this.waveSystem.endlessWaveFactory = null;
    // Coop: relógio de tempo real — dar tab não para a simulação (issue #92).
    this.engine?.setRealtimeCatchUp(on);
  }

  /** Pausa: no coop é global via servidor (qualquer jogador); solo local. */
  _togglePauseRequest() {
    if (!this.coop) {
      this.gameState.togglePause();
      return;
    }
    if (this.coop.room?.phase !== 'playing') return;
    this._coopAct({ type: 'set_paused', paused: !this.coop.room.paused });
  }

  /** Velocidade: no coop vale para o bando inteiro via servidor. */
  _setSpeedRequest(speed) {
    if (!this.coop) {
      this.gameState.setSpeed(speed);
      this.saveManager.updateSettings({ defaultSpeed: speed });
      return;
    }
    this._coopAct({ type: 'set_speed', speed });
  }

  /**
   * Menu em coop (issue #92): confirma antes de sair, porque sair perde
   * o vínculo com a partida. Cancelar volta ao jogo sem efeito algum.
   */
  _coopConfirmLeave() {
    if (!this.coop) {
      this.showCamp();
      return;
    }
    this.hud.showCoopLeaveConfirm(() => this._coopLeave());
  }

  _openCoop() {
    if (!this.apiClient.user) {
      this.hud.showToast('👥 Faça login para criar ou entrar numa sala coop.');
      this.authRankingModal.openAccount();
      return;
    }
    this.coopPanel.show();
  }

  async _coopCreate(isPublic = true) {
    const level = this.campMenu.selectedLevel || 1;
    const r = await this.coopClient.createRoom(level, isPublic);
    if (!r.ok) {
      this.coopPanel.showError(r.data.error || 'Não deu para criar a sala.');
      return;
    }
    this._coopEnterRoom(r.data.room);
  }

  async _coopRefreshLobby() {
    if (!this.apiClient.user) return;
    const [rooms, ranking] = await Promise.all([
      this.coopClient.listPublicRooms(),
      this.coopClient.weeklyRanking(),
    ]);
    this.coopPanel.setLobbyData({
      rooms: rooms.ok ? rooms.data.rooms || [] : [],
      ranking: ranking.ok ? ranking.data.ranking || [] : [],
    });
  }

  async _coopJoin(code) {
    if (!this.apiClient.user) {
      this._pendingCoopCode = code;
      this.hud.showToast('👥 Faça login para entrar na sala coop.');
      this.authRankingModal.openAccount();
      return;
    }
    const r = await this.coopClient.joinRoom(code);
    if (!r.ok) {
      this.coopPanel.show();
      this.coopPanel.showError(r.data.error || 'Não deu para entrar na sala.');
      return;
    }
    this._coopEnterRoom(r.data.room);
  }

  _coopEnterRoom(room) {
    this.coop = {
      code: room.code,
      room,
      meId: this.apiClient.user.id,
      battleLoaded: false,
      resultRecorded: false,
    };
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('sala', room.code);
      window.history.replaceState(null, '', url);
    } catch {
      // file:// sem URL válida
    }
    this.coopClient.connect(room.code);
    this.coopPanel.setRoom(room, this.coop.meId);
    this.coopPanel.show();
    if (room.phase !== 'waiting') this._onCoopSnapshot(room);
  }

  async _coopAct(action) {
    if (!this.coop) return { ok: false };
    const r = await this.coopClient.act(action);
    if (!r.ok) {
      this.hud.showToast(`👥 ${r.data.error || 'Ação recusada pela sala.'}`);
      this.coopPanel.showError(r.data.error || '');
    }
    return r;
  }

  _coopTowerAction(tower, action) {
    if (tower.ownerId !== this.coop.meId) {
      this.hud.showToast('👥 Só o dono mexe neste personagem.');
      return false;
    }
    this._coopAct(action);
    return true;
  }

  /**
   * Saída limpa da sala (issue #92): o servidor remove o jogador antes
   * de limpar o estado local — assim criar/entrar em outra sala não
   * esbarra no vínculo antigo. Se o servidor recusar, fica na sala.
   */
  async _coopLeave() {
    if (this.coop) {
      const r = await this._coopAct({ type: 'leave' });
      // 403/404 = já fora da sala no servidor; vínculo já não existe.
      if (!r.ok && r.status !== 403 && r.status !== 404) {
        this.hud.showToast('👥 Não deu para sair da sala agora. Tente de novo.');
        return false;
      }
    }
    this.coopClient.disconnect();
    this.coop = null;
    this._pendingCoopCode = null;
    this.hud.coopContext = null;
    this.hud.hideCoopLeaveConfirm();
    this.coopPanel.setRoom(null);
    this.coopPanel.hide();
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('sala');
      window.history.replaceState(null, '', url);
    } catch {
      // ignore
    }
    this._setCoopMode(false);
    this.showCamp();
    return true;
  }

  async _coopCopyLink() {
    if (!this.coop) return;
    const url = coopRoomUrl(shareBaseUrl(), this.coop.code);
    try {
      await navigator.clipboard.writeText(url);
      this.hud.showToast(`📋 Link da sala copiado: ${url}`);
    } catch {
      this.hud.showToast(`📋 Link da sala: ${url}`);
    }
  }

  _coopStartEndless() {
    if (this.coop?.room?.hostId !== this.coop?.meId) {
      this.hud.showToast('👥 Só o dono da sala inicia o sem limites coop.');
      return;
    }
    this._coopAct({ type: 'start_endless' });
  }

  /** Só um cliente relata combate (dono, ou próximo se ele caiu). */
  _shouldReportCoop() {
    if (!this.coop?.room) return false;
    const room = this.coop.room;
    const host = room.players.find((p) => p.id === room.hostId);
    if (host?.connected) return this.coop.meId === room.hostId;
    const firstConnected = room.players.find((p) => p.connected);
    return firstConnected?.id === this.coop.meId;
  }

  _bindCoopReports() {
    this.eventBus.on('enemy:killed', ({ enemy, ownerId }) => {
      if (!this.coop || !enemy.coopUid || !this._shouldReportCoop()) return;
      this._coopAct({
        type: 'report_kill',
        enemyUid: enemy.coopUid,
        ownerId: ownerId || this.coop.meId,
        reward: enemy.reward,
      });
    });
    this.eventBus.on('coop:leak', ({ enemy, damage }) => {
      if (!this.coop || !enemy.coopUid || !this._shouldReportCoop()) return;
      this._coopAct({ type: 'report_leak', enemyUid: enemy.coopUid, damage });
    });
    this.eventBus.on('coop:heal', ({ ownerId, amount }) => {
      // Só o dono da Curandeira reporta, para não curar em dobro.
      if (!this.coop || ownerId !== this.coop.meId) return;
      this._coopAct({ type: 'report_heal', amount });
    });
    this.eventBus.on('wave:completed', ({ wave }) => {
      if (!this.coop || !this._shouldReportCoop()) return;
      this._coopAct({ type: 'report_wave_complete', wave });
    });
    // Velocidade/pausa são do bando (issue #92): qualquer jogador muda
    // pelo servidor e o snapshot aplica em todos. Estes handlers são a
    // rede de segurança para mudanças locais fora dos botões.
    this.eventBus.on('state:speed', ({ speed }) => {
      this.soundManager.setGameSpeed(speed);
      if (!this.coop || this._coopApplyingRemote) return;
      if (this.coop.room && this.coop.room.speed !== speed) {
        this._coopAct({ type: 'set_speed', speed });
      }
    });
    this.eventBus.on('state:phase', ({ phase }) => {
      if (!this.coop || this._coopApplyingRemote) return;
      if (this.coop.room?.phase !== 'playing') return;
      if (phase === GAME_PHASE.PAUSED && !this.coop.room.paused) {
        this._coopAct({ type: 'set_paused', paused: true });
      }
      if (
        (phase === GAME_PHASE.PLAYING || phase === GAME_PHASE.PREPARING) &&
        this.coop.room.paused
      ) {
        this._coopAct({ type: 'set_paused', paused: false });
      }
    });
  }

  _onCoopSnapshot(room) {
    if (!this.coop || room.code !== this.coop.code) return;
    this.coop.room = room;
    this.coopPanel.setRoom(room, this.coop.meId);
    if (room.phase === 'waiting') return;
    if (!this.coop.battleLoaded) {
      this._loadCoopBattle(room);
      if (room.phase === 'victory' && !this.coop.resultRecorded) {
        const stars =
          room.lives >= room.maxLives * 0.9 ? 3 : room.lives >= room.maxLives * 0.5 ? 2 : 1;
        this._onCoopVictory({
          lives: room.lives,
          maxLives: room.maxLives,
          stars,
          creditsEach: coopCreditsReward(room.level, room.players.length, stars),
          players: room.players.length,
        });
      } else if (room.phase === 'defeat' && !this.coop.resultRecorded) {
        this._onCoopDefeat({ endless: room.endless, endlessWaves: room.endlessWaves || 0 });
      }
    }
    this._syncCoopState(room);
    this._reconcileCoopTowers(room);
    // Reconexão no meio da onda: retoma as ondas ativas localmente;
    // abates/vazamentos já reportados são deduplicados no servidor.
    if (room.phase === 'playing' && room.wave > 0) {
      const active = room.activeWaves?.length
        ? room.activeWaves
        : room.waveActive
          ? [room.wave]
          : [];
      for (const wave of [...active].sort((a, b) => a - b)) {
        if (this.waveSystem.activeWaves.has(wave)) continue;
        if (this.waveSystem.currentWaveIndex < wave - 1) {
          this.waveSystem.currentWaveIndex = wave - 2;
          this.waveSystem.startNextWave(false);
        }
      }
    }
  }

  _loadCoopBattle(room) {
    const players = room.players.length;
    const { spec, routes, villagePos, spawnPositions } = buildCoopRoutes(room.level, players);
    const cfg = generateLevelConfig(room.level);
    cfg.routes = routes;
    cfg.villagePos = villagePos;
    cfg.spawnPositions = spawnPositions;
    cfg.mapSize = spec.mapSize;
    cfg.gridCols = spec.gridCols;
    cfg.gridRows = spec.gridRows;
    cfg.cellSize = spec.cellSize;
    cfg.maxLives = spec.maxLives;
    cfg.coopCode = room.code;
    cfg.terrainZones = [];
    const waves = scaleWavesForCoop(generateWavesForLevel(room.level, routes.length), players);
    this.dailyMode = null;
    this.endlessRun = null;
    this._setCoopMode(true);
    this.waveSystem.endlessWaveFactory = (n) =>
      scaleWavesForCoop([generateEndlessWave(room.level, n, routes.length)], players)[0];
    this.gameState.setAutoCall(false);
    this._enterBattle();
    this.coopPanel.hide();
    this._applyLevelConfig(cfg, waves);
    if (room.endless) this.waveSystem.enableEndless();
    this.coop.battleLoaded = true;
    this.coop.resultRecorded = false;
    this.hud.coopContext = {
      code: room.code,
      players,
      endless: room.endless,
      endlessWaves: room.endlessWaves || 0,
    };
    this.hud.showToast(
      `👥 Coop ${room.code}: mapa maior, ${spec.maxLives} vidas, horda ×${spec.countMultiplier}!`
    );
  }

  _syncCoopState(room) {
    const me = room.players.find((p) => p.id === this.coop.meId);
    if (me) this.gameState.reis = me.reis;
    this.gameState.lives = room.lives;
    this.gameState.maxLives = room.maxLives;
    this._coopApplyingRemote = true;
    try {
      if (room.speed && room.speed !== this.gameState.speed) this.gameState.setSpeed(room.speed);
      if (room.phase === 'playing') {
        if (room.paused && !this.gameState.isPaused) this.gameState.togglePause();
        if (!room.paused && this.gameState.isPaused) this.gameState.togglePause();
      }
    } finally {
      this._coopApplyingRemote = false;
    }
    if (this.hud.coopContext) {
      this.hud.coopContext.players = room.players.length;
      this.hud.coopContext.endless = room.endless;
      this.hud.coopContext.endlessWaves = room.endlessWaves || 0;
    }
    this.hud.syncAll();
  }

  _reconcileCoopTowers(room) {
    const wanted = new Map(room.towers.map((t) => [t.key, t]));
    for (const tower of [...this.towers]) {
      if (tower.coopKey && !wanted.has(tower.coopKey)) {
        if (tower.cell) tower.cell.tower = null;
        this.sceneManager.scene.remove(tower.mesh);
        this.towers.splice(this.towers.indexOf(tower), 1);
      }
    }
    for (const data of room.towers) {
      let tower = this.towers.find((t) => t.coopKey === data.key);
      if (!tower) {
        const cell = this.mapBuilder.grid[data.row]?.[data.col];
        if (!cell) continue;
        tower = new Tower({
          typeId: data.typeId,
          cell,
          ownerId: data.ownerId,
          coopKey: data.key,
          cosmetic: data.ownerId === this.coop.meId ? this._equippedCosmetic() : null,
          heroDef: data.heroId ? heroDef(data.heroId) : null,
        });
        cell.tower = tower;
        this.towers.push(tower);
        this.sceneManager.scene.add(tower.mesh);
        this.vfxSystem.spawnRing(tower.x, tower.z, 1.35, tower.def.auraColor, 0.35);
        if (data.ownerId === this.coop.meId) {
          this.soundManager.playBuild();
          this.hud.showAchievementToasts(this.saveManager.noteTowerBuilt(data.typeId));
        }
      }
      // Evolução/especialização/sobrecarga vindas do servidor.
      if (!tower.isHero) {
        while (tower.level < Math.min(3, data.level)) tower.upgrade();
        if (data.specId && !tower.specId) tower.specialize(data.specId);
        while (tower.overchargeRank < data.overchargeRank) tower.overcharge();
      }
      tower.totalInvested = data.invested;
      if (data.targetMode) tower.targetMode = data.targetMode;
      if (data.manualTargetUid !== undefined) {
        tower.manualTargetUid = data.manualTargetUid;
        tower.manualTarget =
          this.waveSystem.enemies.find((e) => e.alive && e.coopUid === data.manualTargetUid) ||
          null;
      }
    }
    this.placementSystem.setTowersList(this.towers);
    this._syncSanfoneiroLayer();
    this._refreshManualMarkers();
    this.towerMenu.refreshDock();
    if (this.towerMenu.selectedTower) {
      this.towerMenu.selectTower(this.towerMenu.selectedTower, this.rangeMultiplier);
    }
  }

  _onCoopEvent(event) {
    if (!this.coop) return;
    switch (event.type) {
      case 'chat':
        this.coopPanel.pushChat(event);
        if (this.screen === 'battle') {
          this.hud.showToast(`${event.username}: ${event.text}`);
        }
        break;
      case 'emote':
        this.coopPanel.pushChat({ username: event.username, text: `${event.icon} ${event.text}` });
        this.hud.showToast(`${event.icon} ${event.username}: ${event.text}`);
        break;
      case 'map_ping':
        this.vfxSystem.spawnRing(event.x, event.z, 2.4, 0xffd54f, 1.2);
        this.eventBus.emit('vfx:floatText', {
          x: event.x,
          y: 2,
          z: event.z,
          text: `${event.icon} ${event.text}`,
          kind: 'coin',
        });
        this.hud.showToast(`${event.icon} ${event.username} marcou: ${event.text}`);
        break;
      case 'ability_used': {
        const tower = this.towers.find((t) => t.coopKey === event.key);
        const def = tower?.heroDef?.ability || ABILITY_DEFS[event.typeId];
        if (tower && def) {
          const hit = this.combatSystem.applyAbility(
            tower,
            this.waveSystem.enemies,
            this.gameState.level,
            event.playerId
          );
          if (event.playerId === this.coop.meId)
            this._abilityCooldowns.set(event.key, event.cooldownSec || def.cooldownSec);
          this.hud.showToast(
            `${def.icon} ${event.username} usou ${def.name}!${hit ? ` ${hit} atingido(s).` : ''}`
          );
        }
        break;
      }
      case 'visibility_changed':
        this.hud.showToast(
          event.isPublic ? '🌐 Sala pública no lobby.' : '🔒 Sala privada, só por código/link.'
        );
        break;
      case 'player_joined':
        this.hud.showToast(`👥 ${event.username} entrou na sala!`);
        break;
      case 'player_left':
        this.hud.showToast('👥 Um jogador saiu da sala.');
        break;
      case 'match_started':
        // Snapshot seguinte carrega a batalha para todos ao mesmo tempo.
        this.hud.showToast('👥 Partida coop iniciada! Preparem a defesa.');
        break;
      case 'pause_changed':
        if (event.changed !== false) {
          this.hud.showToast(
            event.paused
              ? `⏸️ ${event.username} pausou para todos.`
              : `▶️ ${event.username} retomou a partida.`
          );
        }
        break;
      case 'speed_changed':
        if (event.changed !== false) {
          this.hud.showToast(`⏩ ${event.username} mudou a velocidade para ${event.speed}x.`);
        }
        break;
      case 'wave_started':
        if (this.waveSystem.currentWaveIndex < event.wave - 1) {
          this.waveSystem.currentWaveIndex = event.wave - 2;
          this.waveSystem.startNextWave(false);
        }
        if (event.earlyBonus > 0) {
          this.hud.showToast(
            `⏩ Onda ${event.wave} antecipada! +${event.earlyBonus} Réis para todo o bando.`
          );
        }
        break;
      case 'hero_placed': {
        const hero = heroDef(event.tower?.heroId);
        const owner = this.coop.room?.players.find((pl) => pl.id === event.playerId);
        this.hud.showToast(
          `${hero.icon} ${owner?.username || 'Um jogador'} colocou ${hero.name} em campo!`
        );
        break;
      }
      case 'target_changed': {
        const tower = this.towers.find((t) => t.coopKey === event.key);
        if (tower) {
          tower.targetMode = event.targetMode || tower.targetMode;
          tower.manualTargetUid = event.manualTargetUid;
          tower.manualTarget =
            this.waveSystem.enemies.find((e) => e.alive && e.coopUid === event.manualTargetUid) ||
            null;
          this._refreshManualMarkers();
          if (this.towerMenu.selectedTower === tower) {
            this.towerMenu.selectTower(tower, this.rangeMultiplier);
          }
        }
        break;
      }
      case 'power_used': {
        const def = POWER_DEFS[event.powerId];
        if (!def) break;
        const hit = this.combatSystem.applyPower(
          def,
          this.waveSystem.enemies,
          this.gameState.level,
          event.point,
          event.playerId
        );
        if (event.playerId === this.coop.meId) {
          this._powerCooldowns[def.id] = def.cooldownSec;
          this.saveManager.mirrorCoopPowerUsed(def.id);
          this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
        }
        this.hud.showToast(
          `${def.icon} ${event.username} usou ${def.name}!${hit ? ` ${hit} inimigo(s) atingido(s).` : ''}`
        );
        this.hud.renderPowerBar(this._powerCooldowns, null);
        break;
      }
      case 'kill_credited':
        if (event.playerId === this.coop.meId) {
          this.gameState.reis = event.reis;
          this.hud.syncAll();
        }
        break;
      case 'village_damaged':
        this.gameState.lives = event.lives;
        this.hud.syncAll();
        this.hud.showToast(`💥 A vila perdeu ${event.damage} vida(s)! Restam ${event.lives}.`);
        break;
      case 'village_healed':
        this.gameState.lives = event.lives;
        this.hud.syncAll();
        break;
      case 'match_victory':
        this._onCoopVictory(event);
        break;
      case 'match_defeat':
        this._onCoopDefeat(event);
        break;
      case 'endless_started':
        this.waveSystem.enableEndless();
        this.soundManager.setMusicScene('battle', { intensity: 0.55 });
        this.hud.hideResultModal();
        this.hud.showToast('♾️ Sem limites coop! Sobrevivam juntos o máximo que der.');
        break;
      default:
        break;
    }
  }

  _onCoopVictory(event) {
    this._coopApplyingRemote = true;
    this.gameState.lives = event.lives;
    this.gameState.setPhase(GAME_PHASE.VICTORY);
    this._coopApplyingRemote = false;
    this.soundManager.playVictory();
    if (!this.coop.resultRecorded) {
      this.coop.resultRecorded = true;
      this.saveManager.noteCoopMatch({
        players: event.players,
        victory: true,
        creditsEarned: event.creditsEach,
        kills: this.waveSystem.levelKills,
      });
      this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
      // Servidor já pagou os créditos no banco; mescla e sincroniza.
      this._bootstrapSession().then(() => this._syncCloudProgress());
    }
    this.eventBus.emit('level:victoryProcessed', {
      level: this.gameState.level,
      stars: event.stars,
      creditsEarned: event.creditsEach,
      kills: this.waveSystem.levelKills,
      bossKills: this.waveSystem.levelBossKills,
      durationSec: Math.max(1, Math.round((Date.now() - this._levelStartWallTime) / 1000)),
      livesRemaining: event.lives,
      maxLives: event.maxLives,
      coop: { code: this.coop.code, players: event.players },
    });
  }

  _onCoopDefeat(event) {
    this._coopApplyingRemote = true;
    this.gameState.lives = 0;
    this.gameState.setPhase(GAME_PHASE.DEFEAT);
    this._coopApplyingRemote = false;
    if (this.hud.coopContext) {
      this.hud.coopContext.endless = event.endless;
      this.hud.coopContext.endlessWaves = event.endlessWaves || 0;
    }
    if (!this.coop.resultRecorded || event.endless) {
      const firstResult = !this.coop.resultRecorded;
      this.coop.resultRecorded = true;
      this.saveManager.noteCoopMatch({
        players: this.coop.room?.players.length || 1,
        victory: false,
        endlessWaves: event.endlessWaves || 0,
        countMatch: firstResult,
        kills: firstResult ? this.waveSystem.levelKills : 0,
      });
      this.hud.showAchievementToasts(this.saveManager.takePendingAchievementToasts());
      this._syncCloudProgress();
    }
    // Modal de derrota da HUD escuta a fase; força exibição coop.
    this.hud._showDefeatModal();
  }

  _bindShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (this.screen === 'camp') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this._togglePauseRequest();
      } else if (e.key === 'Escape') {
        this.hud.hideCoopLeaveConfirm();
        this._powerTargetingId = null;
        this.hud.renderPowerBar(this._powerCooldowns, null);
        this.placementSystem.cancelPlacing();
        this.towerMenu.selectTower(null);
        this.levelModal.close();
        this.settingsModal.close();
        this.shopModal.close();
        this.achievementsModal.close();
        this.authRankingModal.closeAll();
      } else if (e.key === 'g' || e.key === 'G') {
        const { hero, deployed } = this._heroState();
        if (deployed) this.hud.showToast(`👑 ${hero.name} já está em campo.`);
        else this.placementSystem.startPlacingHero(hero);
      } else if (e.key === 'h' || e.key === 'H') {
        this.hud.toggleMenus();
      } else if (e.key === 'n' || e.key === 'N') {
        this._startWave();
      } else if (e.key === 'r' || e.key === 'R') {
        this.isoCamera.resetView();
      } else if (['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].includes(e.key)) {
        const def = TOWER_LIST.find((d) => d.shortcut === e.key);
        if (def && !this.saveManager.isTowerUnlocked(def)) {
          this.hud.showToast(`🔒 ${def.name} está bloqueado. Libere no acampamento.`);
        } else if (def) {
          this.placementSystem.startPlacing(def.id);
        }
      }
    });
  }
}

registerPwa();
const app = new VolanteDoSertaoApp();
installGamepadSupport();
installDesktopUpdateNotifications((message) => app.hud.showToast(message));
syncSteamAchievements(Object.keys(app.saveManager.data.achievements.unlocked || {}));
window.addEventListener('lampiao:pwa-installable', () => app.campMenu?.render());
