import { Enemy } from '../entities/Enemy.js';
import { GAME_PHASE } from '../core/GameState.js';
import { computeStars } from '../campaign/BalanceCurves.js';
import { generateEndlessWave } from '../core/EndlessMode.js';
import { waveEventFor, waveEventExtraEnemies } from '../core/Expansion.js';
import { earlyCallBonus } from '../core/Gameplay.js';

/**
 * Gerenciador das 10 ondas de um nível:
 * - Spawn determinístico por grupos e intervalos
 * - Chamada manual ("Próxima Onda") + modo Auto-Call opcional
 * - Detecção de fim de onda, bônus de onda e vitória do nível (com cálculo de 1–3 estrelas)
 */
export class WaveSystem {
  constructor({ scene, pathSystem, gameState, economySystem, soundManager, eventBus }) {
    this.scene = scene;
    this.pathSystem = pathSystem;
    this.gameState = gameState;
    this.economySystem = economySystem;
    this.soundManager = soundManager;
    this.eventBus = eventBus;

    this.levelConfig = null;
    this.waves = [];
    this.enemies = [];
    this.dyingEnemies = [];

    this.currentWaveIndex = -1; // 0..9
    this.activeWaves = new Set();
    this.completedWaves = new Set();
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.autoCallTimer = 0;
    this.autoCallDelay = 4.5;
    this._routeAlternate = 0;
    this.levelKills = 0;
    this.levelBossKills = 0;
    this.endless = false;
    this.endlessWavesSurvived = 0;
    // Coop: servidor decide vidas/vitória; aqui só reportamos eventos.
    this.coopMode = false;
    this.endlessWaveFactory = null;
    this._spawnSeq = 0;
  }

  loadLevel(levelConfig, waves) {
    this.clear();
    this.levelConfig = levelConfig;
    this.waves = waves;
    this.currentWaveIndex = -1;
    this.activeWaves = new Set();
    this.completedWaves = new Set();
    this.autoCallTimer = 0;
    this.levelKills = 0;
    this.levelBossKills = 0;
    this.endless = false;
    this.endlessWavesSurvived = 0;
    this._spawnSeq = 0;
  }

  /**
   * Modo Sem Limites (issue #87): depois da vitória, ondas infinitas
   * geradas sob demanda no mesmo mapa, escalando a cada onda.
   */
  enableEndless() {
    this.endless = true;
    this.endlessWavesSurvived = 0;
    if (this.gameState.phase === GAME_PHASE.VICTORY) {
      this.gameState.setPhase(GAME_PHASE.PREPARING);
    }
    if (this.gameState.autoCall) this.autoCallTimer = this.autoCallDelay;
  }

  get waveActive() {
    return this.activeWaves.size > 0;
  }

  /** Bônus visível se chamar a próxima onda agora (0 sem risco/contagem). */
  previewEarlyCallBonus() {
    if (!this.hasNextWave() || this.currentWaveIndex < 0) return 0;
    return earlyCallBonus({
      level: this.levelConfig?.level || 1,
      activeEnemies: this.enemies.filter((e) => e.alive).length,
      queuedEnemies: this.spawnQueue.length,
      autoCallTimer: this.autoCallTimer,
    });
  }

  hasNextWave() {
    return this.endless || this.currentWaveIndex + 1 < this.waves.length;
  }

  canStartNextWave() {
    if (!this.hasNextWave()) return false;
    if (this.gameState.phase === GAME_PHASE.VICTORY || this.gameState.phase === GAME_PHASE.DEFEAT)
      return false;
    // Onda antecipada de verdade: até duas ondas sobrepostas em campo.
    return this.activeWaves.size < 2;
  }

  startNextWave(isManual = true) {
    if (!this.canStartNextWave()) return false;

    // Bônus por chamar com horda em campo/fila ou contagem de auto-call.
    if (isManual && this.currentWaveIndex >= 0) {
      const preview = this.previewEarlyCallBonus();
      if (preview > 0) {
        const bonus = this.economySystem.rewardEarlyCall(
          this.levelConfig.level,
          this.autoCallTimer,
          preview
        );
        if (bonus > 0)
          this.eventBus.emit('ui:toast', {
            message: `⏩ Onda antecipada! +${bonus} Réis de bônus`,
          });
      }
    }

    this.autoCallTimer = 0;
    this.currentWaveIndex += 1;
    if (this.endless && this.currentWaveIndex >= this.waves.length) {
      const n = this.currentWaveIndex - 9; // onda 11 do mapa = sem limites 1
      this.waves.push(
        this.endlessWaveFactory
          ? this.endlessWaveFactory(n)
          : generateEndlessWave(this.levelConfig.level, n, this.pathSystem.getRouteCount())
      );
    }
    const waveDef = this.waves[this.currentWaveIndex];
    this.activeWaves.add(waveDef.wave);

    this.gameState.setWave(waveDef.wave);
    if (this.gameState.phase === GAME_PHASE.PREPARING) {
      this.gameState.setPhase(GAME_PHASE.PLAYING);
    }

    // Monta fila plana de spawns com timestamps relativos
    const queue = [];
    for (const group of waveDef.groups) {
      for (let i = 0; i < group.count; i++) {
        queue.push({
          coopUid: `w${waveDef.wave}s${this._spawnSeq++}`,
          waveNumber: waveDef.wave,
          delay: i === 0 ? group.delayBefore || 0 : group.interval,
          typeId: group.typeId,
          stats: group.stats,
          routeMode: group.routeMode,
          bossTitle: group.bossTitle || null,
          ability: group.ability || null,
          riderStats: group.riderStats || null,
        });
      }
    }
    const waveEvent = this.endless
      ? null
      : waveEventFor({
          seed: this.levelConfig?.seed || this.levelConfig?.level || 1,
          level: this.levelConfig?.level || 1,
          wave: waveDef.wave,
        });
    if (waveEvent?.id === 'emboscada') {
      const base = waveDef.groups.find((g) => g.typeId === 'cabra') || waveDef.groups[0];
      for (let i = 0; i < waveEventExtraEnemies(waveEvent); i++) {
        queue.push({
          coopUid: `w${waveDef.wave}s${this._spawnSeq++}`,
          waveNumber: waveDef.wave,
          delay: 0.45,
          typeId: 'cabra',
          stats: base.stats,
          routeMode: 'alternate',
          bossTitle: null,
          ability: null,
          riderStats: null,
        });
      }
    }
    this.currentWaveEvent = waveEvent;
    this.spawnQueue.push(...queue);
    this.spawnTimer = 0.05;

    this.soundManager?.playWaveStart(waveDef.hasBoss);
    this.eventBus.emit('wave:started', {
      wave: waveDef.wave,
      totalWaves: this.waves.length,
      hasBoss: waveDef.hasBoss,
      hasRegionalBoss: waveDef.hasRegionalBoss,
      waveEvent,
    });
    if (waveEvent) this.eventBus.emit('wave:event', { wave: waveDef.wave, event: waveEvent });

    if (waveDef.hasRegionalBoss) {
      this.eventBus.emit('ui:toast', {
        message: `⚠️ Chefe de Região: ${this.levelConfig.regionalBoss?.title || 'Líder do Bando'}!`,
        type: 'boss',
      });
    } else if (waveDef.hasBoss) {
      this.eventBus.emit('ui:toast', {
        message: `⚠️ Chefe de Bando na Onda ${waveDef.wave}!`,
        type: 'boss',
      });
    }

    return true;
  }

  _spawnNextEnemy() {
    const item = this.spawnQueue.shift();
    if (!item) return;

    const routeCount = this.pathSystem.getRouteCount();
    let routeIndex = 0;
    if (routeCount > 1) {
      routeIndex = this._routeAlternate % routeCount;
      this._routeAlternate += 1;
    }

    const enemy = new Enemy({
      typeId: item.typeId,
      stats: item.stats,
      routeIndex,
      bossTitle: item.bossTitle,
      ability: item.ability,
      riderStats: item.riderStats,
      coopUid: item.coopUid || null,
    });

    const start = this.pathSystem.sample(routeIndex, 0);
    enemy.mesh.position.set(start.x, 0, start.z);
    enemy.mesh.rotation.y = start.yaw;

    enemy.waveNumber = item.waveNumber || this.currentWaveIndex + 1;
    this.scene.add(enemy.mesh);
    this.enemies.push(enemy);
  }

  /** Carro de Boi destruído: os cangaceiros descem e seguem a pé na mesma rota. */
  _spawnCartRiders(cart) {
    const spawn = cart.stats?.spawnOnDeath;
    if (!spawn || !cart.riderStats) return;
    for (let i = 0; i < spawn.count; i++) {
      const rider = new Enemy({
        typeId: spawn.typeId,
        stats: cart.riderStats,
        routeIndex: cart.routeIndex,
        coopUid: cart.coopUid ? `${cart.coopUid}r${i}` : null,
      });
      const routeLen = this.pathSystem.getLength(cart.routeIndex);
      rider.waveNumber = cart.waveNumber || this.currentWaveIndex + 1;
      rider.progress = Math.max(0, cart.progress - (i * 0.55) / routeLen);
      const sample = this.pathSystem.sample(cart.routeIndex, rider.progress);
      rider.mesh.position.set(sample.x, 0, sample.z);
      rider.mesh.rotation.y = sample.yaw;
      this.scene.add(rider.mesh);
      this.enemies.push(rider);
    }
    this.eventBus.emit('ui:toast', {
      message: '🐂 O Carro de Boi caiu, mas os cangaceiros desceram!',
    });
  }

  update(dt, vfxSystem, villageController, camera) {
    // Cadáveres desenhados somem sozinhos, sem segurar fim de onda.
    for (let i = this.dyingEnemies.length - 1; i >= 0; i--) {
      const dead = this.dyingEnemies[i];
      if (!dead.updateDeathVisual(dt)) {
        dead.dispose(this.scene);
        this.dyingEnemies.splice(i, 1);
      }
    }
    // 1. Spawner da onda atual
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      while (this.spawnQueue.length > 0 && this.spawnTimer <= 0) {
        this._spawnNextEnemy();
        if (this.spawnQueue.length > 0) {
          this.spawnTimer += Math.max(0.08, this.spawnQueue[0].delay);
        }
      }
    }

    // 2. Atualiza todos os inimigos em campo
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.alive) {
        e.update(dt, this.pathSystem, this.enemies, vfxSystem, this.eventBus);
        e.updateHealthBarVisual(camera);
      }

      if (!e.alive) {
        if (e.reachedVillage) {
          if (this.coopMode) {
            this.eventBus.emit('coop:leak', { enemy: e, damage: e.villageDamage });
          } else {
            this.gameState.damageVillage(e.villageDamage);
          }
          villageController?.triggerDamageFlash();
          this.soundManager?.playVillageHit();
          this.eventBus.emit('village:damaged', {
            enemy: e,
            damage: e.villageDamage,
            lives: this.gameState.lives,
          });
        } else {
          this.levelKills += 1;
          if (e.isBoss) this.levelBossKills += 1;
          this._spawnCartRiders(e);
        }
        if (!e.reachedVillage && e.beginDeathVisual) {
          e.beginDeathVisual();
          this.dyingEnemies.push(e);
        } else {
          e.dispose(this.scene);
        }
        this.enemies.splice(i, 1);
      }
    }

    // Chefe caiu e não vem mais ninguém: a trilha sai da tensão e
    // volta para a batalha ainda durante a onda.
    if (
      this.waveActive &&
      !this.spawnQueue.some((item) => item.stats?.isBoss) &&
      this.waves[this.currentWaveIndex]?.hasBoss &&
      !this.getActiveBoss() &&
      this.soundManager?.musicScene === 'boss'
    ) {
      this.soundManager.setMusicScene('battle', { intensity: 0.8 });
    }

    // 3. Conclusão por onda: com sobreposição, a onda anterior pode
    // terminar enquanto a próxima ainda está em campo.
    for (const waveNumber of [...this.activeWaves].sort((a, b) => a - b)) {
      const stillQueued = this.spawnQueue.some((item) => item.waveNumber === waveNumber);
      const stillAlive = this.enemies.some((e) => e.waveNumber === waveNumber);
      if (stillQueued || stillAlive) continue;
      this.activeWaves.delete(waveNumber);
      this.completedWaves.add(waveNumber);
      const finishedWave = this.waves.find((w) => w.wave === waveNumber);
      if (!finishedWave || this.gameState.lives <= 0) continue;
      const bonus = this.economySystem.rewardWaveCompletion(finishedWave.completionBonus);
      this.eventBus.emit('wave:completed', { wave: finishedWave.wave, bonus });
      if (this.endless && finishedWave.endlessWave) {
        this.endlessWavesSurvived = finishedWave.endlessWave;
        this.eventBus.emit('endless:waveCompleted', {
          endlessWaves: this.endlessWavesSurvived,
          level: this.levelConfig.level,
        });
      }
      if (this.coopMode) {
        // Vitória/derrota e bônus são decididos pelo servidor da sala.
      } else if (!this.endless && !this.hasNextWave() && this.activeWaves.size === 0) {
        const levelBonus = this.economySystem.rewardLevelCompletion(this.levelConfig.level);
        const stars = computeStars(this.gameState.lives, this.gameState.maxLives);
        this.gameState.setPhase(GAME_PHASE.VICTORY);
        this.soundManager?.playVictory();
        this.eventBus.emit('level:victory', {
          level: this.levelConfig.level,
          stars,
          levelBonus,
          kills: this.levelKills,
          bossKills: this.levelBossKills,
          livesRemaining: this.gameState.lives,
          maxLives: this.gameState.maxLives,
        });
      } else if (this.gameState.autoCall && this.activeWaves.size === 0 && this.hasNextWave()) {
        this.autoCallTimer = this.autoCallDelay;
      }
    }

    // 4. Contagem regressiva de Auto-Call
    if (
      !this.waveActive &&
      this.gameState.autoCall &&
      this.hasNextWave() &&
      this.currentWaveIndex >= 0
    ) {
      if (this.autoCallTimer <= 0) {
        this.autoCallTimer = this.autoCallDelay;
      }
      this.autoCallTimer -= dt;
      if (this.autoCallTimer <= 0) {
        this.startNextWave(false);
      }
    }
  }

  getActiveBoss() {
    let best = null;
    for (const e of this.enemies) {
      if (e.alive && e.isBoss) {
        if (!best || e.isRegionalBoss || e.progress > best.progress) {
          best = e;
        }
      }
    }
    return best;
  }

  clear() {
    for (const e of [...this.enemies, ...this.dyingEnemies]) {
      e.dispose(this.scene);
    }
    this.enemies = [];
    this.dyingEnemies = [];
    this.spawnQueue = [];
    this.activeWaves = new Set();
    this.completedWaves = new Set();
    this.autoCallTimer = 0;
  }
}
