import { clamp } from '../utils/MathUtils.js';

/**
 * Motor principal de loop (requestAnimationFrame) com:
 * - Clamping de delta real no solo (evita saltos ao trocar de aba)
 * - No coop (realtimeCatchUp): relógio de tempo real — dar tab NÃO para
 *   a simulação; um timer de fundo avança o jogo com a aba oculta e, ao
 *   voltar, o tempo decorrido é recuperado em sub-passos (catch-up
 *   limitado), para ninguém ficar atrás do bando.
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
   * @param {number} [options.maxCatchUpSeconds=45] teto do catch-up coop
   */
  constructor({
    gameState,
    eventBus,
    maxRawDt = 0.05,
    maxSimStep = 0.033,
    maxCatchUpSeconds = 45,
  }) {
    this.gameState = gameState;
    this.eventBus = eventBus;
    this.maxRawDt = maxRawDt;
    this.maxSimStep = maxSimStep;
    this.maxCatchUpSeconds = maxCatchUpSeconds;
    this.realtimeCatchUp = false;
    this._backgroundTimer = null;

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

  /**
   * Liga/desliga o relógio de tempo real (coop). Com ele ligado, a
   * simulação continua com a aba oculta: requestAnimationFrame para em
   * aba de fundo, então um setInterval (que o navegador limita a ~1s em
   * fundo) avança a simulação sem renderizar. Ao voltar para a aba, o
   * delta real é recuperado em sub-passos até o teto de catch-up.
   */
  setRealtimeCatchUp(on) {
    this.realtimeCatchUp = Boolean(on);
    if (this.realtimeCatchUp && this._running) this._startBackgroundTimer();
    if (!this.realtimeCatchUp) this._stopBackgroundTimer();
    // Evita um salto retroativo ao ligar/desligar no meio da partida.
    this._lastTimestamp = performance.now();
  }

  _startBackgroundTimer() {
    if (this._backgroundTimer !== null || typeof setInterval === 'undefined') return;
    this._backgroundTimer = setInterval(() => {
      if (!this._running || !this.realtimeCatchUp) return;
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (hidden) this._advance(performance.now(), { render: false });
    }, 250);
  }

  _stopBackgroundTimer() {
    if (this._backgroundTimer !== null) {
      clearInterval(this._backgroundTimer);
      this._backgroundTimer = null;
    }
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTimestamp = performance.now();
    this._rafId = requestAnimationFrame(this._boundTick);
    if (this.realtimeCatchUp) this._startBackgroundTimer();
  }

  stop() {
    if (!this._running) return;
    this._running = false;
    this._stopBackgroundTimer();
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  /**
   * Executa um passo de frame manualmente (útil para testes determinísticos sem DOM/rAF).
   * @param {number} rawDtSeconds
   */
  stepFrame(rawDtSeconds, { render = true } = {}) {
    // Solo: delta cortado (tab pausa o relógio). Coop: tempo real com
    // catch-up limitado — sub-passos pequenos evitam tunneling mesmo
    // recuperando muitos segundos de uma vez.
    const cap = this.realtimeCatchUp ? this.maxCatchUpSeconds : this.maxRawDt;
    const rawDt = clamp(rawDtSeconds, 0, cap);

    // 1. Atualizações em tempo real (câmera, suavização de input).
    // Num catch-up longo elas recebem só um passo curto: câmera/HUD não
    // precisam "viajar no tempo", só a simulação.
    const realtimeDt = Math.min(rawDt, this.maxRawDt);
    for (const fn of this._realtimeUpdaters) {
      fn(realtimeDt);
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

    // 3. Renderização (pulada com a aba oculta: ninguém está vendo)
    if (render) {
      for (const fn of this._renderers) {
        fn(realtimeDt);
      }
    }
    return rawDt;
  }

  _advance(now, { render = true } = {}) {
    const rawDt = Math.max(0, (now - this._lastTimestamp) / 1000);
    this._lastTimestamp = now;
    if (render && rawDt <= 1) {
      this._fpsFrames += 1;
      this._fpsAccum += rawDt;
      if (this._fpsAccum >= 0.5) {
        this.fps = Math.round(this._fpsFrames / this._fpsAccum);
        this._fpsFrames = 0;
        this._fpsAccum = 0;
        this.eventBus.emit('engine:fps', { fps: this.fps });
      }
    }
    return this.stepFrame(rawDt, { render });
  }

  _tick(now) {
    if (!this._running) return;
    this._advance(now, { render: true });
    this._rafId = requestAnimationFrame(this._boundTick);
  }
}
