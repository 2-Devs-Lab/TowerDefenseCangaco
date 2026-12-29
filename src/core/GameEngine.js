import { clamp } from '../utils/MathUtils.js';

/**
 * Motor principal de loop (requestAnimationFrame) com:
 * - Clamping de delta real (evita saltos ao trocar de aba)
 * - Sub-stepping automático em velocidades 2x e 4x (evita tunneling de projéteis/inimigos)
 * - Separação entre sistemas de simulação (pausáveis/escaláveis) e sistemas visuais/câmera (tempo real)
 */
export class GameEngine {
  /**
   * @param {object} options
   * @param {import('./GameState.js').GameState} options.gameState
   * @param {import('./EventBus.js').EventBus} options.eventBus
   * @param {number} [options.maxRawDt=0.05]
   * @param {number} [options.maxSimStep=0.033]
   */
  constructor({ gameState, eventBus, maxRawDt = 0.05, maxSimStep = 0.033 }) {
    this.gameState = gameState;
    this.eventBus = eventBus;
    this.maxRawDt = maxRawDt;
    this.maxSimStep = maxSimStep;

    this._running = false;
    this._rafId = null;
    this._lastTimestamp = 0;

    /** @type {Set<Function>} */
    this._simUpdaters = new Set();
    /** @type {Set<Function>} */
    this._realtimeUpdaters = new Set();
    /** @type {Set<Function>} */
    this._renderers = new Set();

    // Métricas de FPS
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this.fps = 60;

    this._boundTick = this._tick.bind(this);
  }

  /**
   * Registra callback de simulação (respeita pausa e velocidade 1x/2x/4x com sub-steps).
   */
  addSimUpdater(fn) {
    this._simUpdaters.add(fn);
    return () => this._simUpdaters.delete(fn);
  }

  /**
   * Registra callback em tempo real (ex.: câmera, animações de HUD) que não congela na pausa.
   */
  addRealtimeUpdater(fn) {
    this._realtimeUpdaters.add(fn);
    return () => this._realtimeUpdaters.delete(fn);
  }

  /**
   * Registra callback de renderização (chamado uma vez por frame).
   */
  addRenderer(fn) {
    this._renderers.add(fn);
    return () => this._renderers.delete(fn);
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTimestamp = performance.now();
    this._rafId = requestAnimationFrame(this._boundTick);
  }

  stop() {
    if (!this._running) return;
    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  /**
   * Executa um passo de frame manualmente (útil para testes determinísticos sem DOM/rAF).
   * @param {number} rawDtSeconds
   */
  stepFrame(rawDtSeconds) {
    const rawDt = clamp(rawDtSeconds, 0, this.maxRawDt);

    // 1. Atualizações em tempo real (câmera, suavização de input)
    for (const fn of this._realtimeUpdaters) {
      fn(rawDt);
    }

    // 2. Simulação de gameplay com sub-stepping seguro
    if (this.gameState.isSimulating) {
      let remaining = rawDt * this.gameState.speed;
      while (remaining > 0) {
        const dt = Math.min(remaining, this.maxSimStep);
        this.gameState.elapsedSimTime += dt;
        for (const fn of this._simUpdaters) {
          fn(dt);
        }
        remaining -= dt;
      }
    }

    // 3. Renderização
    for (const fn of this._renderers) {
      fn(rawDt);
    }
  }

  _tick(now) {
    if (!this._running) return;
    const rawDt = (now - this._lastTimestamp) / 1000;
    this._lastTimestamp = now;

    this._fpsFrames += 1;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
      this.eventBus.emit('engine:fps', { fps: this.fps });
    }

    this.stepFrame(rawDt);
    this._rafId = requestAnimationFrame(this._boundTick);
  }
}
