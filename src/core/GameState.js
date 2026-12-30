/**
 * Estados oficiais da máquina de estados da partida.
 */
export const GAME_PHASE = Object.freeze({
  MENU: 'MENU',
  PREPARING: 'PREPARING',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  DEFEAT: 'DEFEAT',
});

import { ALLOWED_SPEEDS } from './Gameplay.js';
export { ALLOWED_SPEEDS };

/**
 * Estado central e reativo da partida.
 * Toda mutação relevante publica um evento no EventBus.
 */
export class GameState {
  /**
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;

    this.phase = GAME_PHASE.PREPARING;
    this._phaseBeforePause = GAME_PHASE.PLAYING;

    this.level = 1;
    this.wave = 0;
    this.totalWaves = 10;

    this.maxLives = 20;
    this.lives = 20;
    this.reis = 150;

    this.speed = 1;
    this.autoCall = false;
    this.elapsedSimTime = 0;
    this._healAccumulator = 0;
  }

  get isPaused() {
    return this.phase === GAME_PHASE.PAUSED;
  }

  get isSimulating() {
    return this.phase === GAME_PHASE.PLAYING || this.phase === GAME_PHASE.PREPARING;
  }

  setPhase(nextPhase) {
    if (!Object.values(GAME_PHASE).includes(nextPhase)) {
      throw new Error(`Estado de jogo inválido: ${nextPhase}`);
    }
    if (this.phase === nextPhase) return;

    const prevPhase = this.phase;
    if (nextPhase === GAME_PHASE.PAUSED) {
      this._phaseBeforePause = prevPhase;
    }
    this.phase = nextPhase;
    this.eventBus.emit('state:phase', { prevPhase, phase: nextPhase });
  }

  togglePause() {
    if (this.phase === GAME_PHASE.PAUSED) {
      this.setPhase(this._phaseBeforePause || GAME_PHASE.PLAYING);
    } else if (this.phase === GAME_PHASE.PLAYING || this.phase === GAME_PHASE.PREPARING) {
      this.setPhase(GAME_PHASE.PAUSED);
    }
    return this.isPaused;
  }

  setSpeed(multiplier) {
    if (!ALLOWED_SPEEDS.includes(multiplier)) {
      throw new Error(`Velocidade inválida: ${multiplier}. Use 1, 2, 4 ou 6.`);
    }
    if (this.speed === multiplier) return;
    this.speed = multiplier;
    this.eventBus.emit('state:speed', { speed: multiplier });
  }

  setAutoCall(enabled) {
    const next = Boolean(enabled);
    if (this.autoCall === next) return;
    this.autoCall = next;
    this.eventBus.emit('state:autoCall', { autoCall: next });
  }

  resetForLevel({ level = 1, lives = 20, reis = 150, totalWaves = 10 } = {}) {
    this.level = level;
    this.wave = 0;
    this.totalWaves = totalWaves;
    this.maxLives = lives;
    this.lives = lives;
    this.reis = reis;
    this.elapsedSimTime = 0;
    this._healAccumulator = 0;
    this.setPhase(GAME_PHASE.PREPARING);
    this.eventBus.emit('state:levelReset', this.getSnapshot());
  }

  addReis(amount) {
    const delta = Math.round(amount);
    if (delta === 0) return this.reis;
    this.reis = Math.max(0, this.reis + delta);
    this.eventBus.emit('state:reis', { reis: this.reis, delta });
    return this.reis;
  }

  spendReis(cost) {
    const value = Math.round(cost);
    if (value < 0 || this.reis < value) return false;
    this.reis -= value;
    this.eventBus.emit('state:reis', { reis: this.reis, delta: -value });
    return true;
  }

  damageVillage(amount = 1) {
    const dmg = Math.max(0, Math.round(amount));
    if (dmg === 0 || this.lives <= 0) return this.lives;
    this.lives = Math.max(0, this.lives - dmg);
    this.eventBus.emit('state:lives', { lives: this.lives, maxLives: this.maxLives, delta: -dmg });
    if (this.lives === 0) {
      this.setPhase(GAME_PHASE.DEFEAT);
    }
    return this.lives;
  }

  /**
   * Cura fracionária da vila (Curandeira, issue #86): acumula frações e
   * devolve vidas inteiras sem passar do máximo. Retorna vidas curadas.
   */
  healVillage(amount) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || this.lives <= 0) return 0;
    if (this.lives >= this.maxLives) {
      this._healAccumulator = 0;
      return 0;
    }
    this._healAccumulator += value;
    const whole = Math.floor(this._healAccumulator);
    if (whole <= 0) return 0;
    this._healAccumulator -= whole;
    const healed = Math.min(whole, this.maxLives - this.lives);
    this.lives += healed;
    this.eventBus.emit('state:lives', {
      lives: this.lives,
      maxLives: this.maxLives,
      delta: healed,
    });
    return healed;
  }

  setWave(waveNumber) {
    this.wave = waveNumber;
    this.eventBus.emit('state:wave', { wave: this.wave, totalWaves: this.totalWaves });
  }

  getSnapshot() {
    return {
      phase: this.phase,
      level: this.level,
      wave: this.wave,
      totalWaves: this.totalWaves,
      lives: this.lives,
      maxLives: this.maxLives,
      reis: this.reis,
      speed: this.speed,
      autoCall: this.autoCall,
      elapsedSimTime: this.elapsedSimTime,
    };
  }
}
