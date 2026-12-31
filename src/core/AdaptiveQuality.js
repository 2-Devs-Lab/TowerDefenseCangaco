/**
 * Qualidade adaptativa automática (issue #95): mede o FPS real e sobe/
 * desce um degrau de qualidade com histerese, para segurar 60fps em
 * onda cheia e no coop sem o jogador mexer em nada.
 *
 * Degraus (do mais bonito ao mais leve):
 * - high:   pixelRatio até 2, sombra 2048, efeitos cheios, poeira cheia
 * - medium: pixelRatio até 1.5, sombra 1024, efeitos reduzidos
 * - low:    pixelRatio 1, sem sombra projetada (a sombra redonda de
 *           contato continua), efeitos mínimos, sem poeira/aves
 *
 * A lógica é pura e testável: quem aplica os ajustes é o main/SceneManager.
 */

export const QUALITY_LEVELS = Object.freeze(['low', 'medium', 'high']);

export const QUALITY_PRESETS = Object.freeze({
  high: Object.freeze({
    pixelRatioCap: 2,
    shadowMapSize: 2048,
    shadows: true,
    effectScale: 1,
    dustScale: 1,
    floatTextMax: 26,
  }),
  medium: Object.freeze({
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    shadows: true,
    effectScale: 0.6,
    dustScale: 0.55,
    floatTextMax: 18,
  }),
  low: Object.freeze({
    pixelRatioCap: 1,
    shadowMapSize: 512,
    shadows: false,
    effectScale: 0.35,
    dustScale: 0,
    floatTextMax: 12,
  }),
});

/**
 * Degrau inicial: celular começa em medium e sobe se sobrar FPS, em vez
 * de começar em high, travar na primeira onda cheia e só então descer.
 */
export function initialQualityLevel({
  coarsePointer = false,
  viewportWidth = 1280,
  hardwareConcurrency = 8,
  deviceMemory = 8,
} = {}) {
  const mobile = coarsePointer || viewportWidth <= 960;
  if (mobile && (hardwareConcurrency <= 4 || deviceMemory <= 4)) return 'low';
  if (mobile) return 'medium';
  return 'high';
}

export class AdaptiveQuality {
  /**
   * @param {object} [options]
   * @param {string} [options.start='high']
   * @param {number} [options.downFps=45] abaixo disso (sustentado) desce
   * @param {number} [options.upFps=57] acima disso (sustentado) sobe
   * @param {number} [options.downSamples=3] amostras ruins seguidas p/ descer
   * @param {number} [options.upSamples=8] amostras boas seguidas p/ subir
   * @param {number} [options.cooldownSamples=4] amostras de respiro após mudar
   */
  constructor({
    start = 'high',
    downFps = 45,
    upFps = 57,
    downSamples = 3,
    upSamples = 8,
    cooldownSamples = 4,
  } = {}) {
    this.level = QUALITY_LEVELS.includes(start) ? start : 'high';
    this.downFps = downFps;
    this.upFps = upFps;
    this.downSamples = downSamples;
    this.upSamples = upSamples;
    this.cooldownSamples = cooldownSamples;
    this._badStreak = 0;
    this._goodStreak = 0;
    this._cooldown = 0;
    this.mode = 'auto';
  }

  /** Fixa um degrau manual ou volta ao automático. Retorna o nível ativo. */
  setMode(mode) {
    this.mode = ['auto', ...QUALITY_LEVELS].includes(mode) ? mode : 'auto';
    this._badStreak = 0;
    this._goodStreak = 0;
    this._cooldown = 0;
    if (this.mode !== 'auto') this.level = this.mode;
    return this.level;
  }

  get preset() {
    return QUALITY_PRESETS[this.level];
  }

  /**
   * Alimenta uma amostra de FPS (o engine emite a cada ~0,5s).
   * Retorna o novo nível se mudou nesta amostra, senão null.
   */
  sample(fps) {
    if (this.mode !== 'auto') return null;
    if (!Number.isFinite(fps) || fps <= 0) return null;
    if (this._cooldown > 0) {
      this._cooldown -= 1;
      return null;
    }
    if (fps < this.downFps) {
      this._badStreak += 1;
      this._goodStreak = 0;
    } else if (fps >= this.upFps) {
      this._goodStreak += 1;
      this._badStreak = 0;
    } else {
      // Zona morta entre downFps e upFps: não oscila.
      this._badStreak = 0;
      this._goodStreak = 0;
      return null;
    }

    const idx = QUALITY_LEVELS.indexOf(this.level);
    if (this._badStreak >= this.downSamples && idx > 0) {
      return this._set(QUALITY_LEVELS[idx - 1]);
    }
    if (this._goodStreak >= this.upSamples && idx < QUALITY_LEVELS.length - 1) {
      return this._set(QUALITY_LEVELS[idx + 1]);
    }
    return null;
  }

  _set(level) {
    this.level = level;
    this._badStreak = 0;
    this._goodStreak = 0;
    this._cooldown = this.cooldownSamples;
    return level;
  }
}
