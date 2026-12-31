/**
 * Tutorial jogável do nível 1: fluxo puro (testável sem DOM) + overlay leve.
 * Não bloqueia o canvas: só destaca o controle da vez e mostra um cartão
 * com "Pular tutorial" sempre visível.
 */

export const TUTORIAL_STEPS = [
  {
    id: 'objetivo',
    title: '🤠 Defenda a vila e o poço!',
    text: 'Os cangaceiros vêm pela trilha. Posicione personagens nas casas livres do mapa para nenhum deles alcançar a vila. Você tem Réis para começar.',
    target: null,
    advanceOn: 'next',
  },
  {
    id: 'construir',
    title: '👆 Puxe o boneco para o mapa',
    text: 'Segure um boneco embaixo e puxe até uma casa livre perto da curva. Solte para plantar. Também dá para tocar na carta e depois no mapa.',
    target: 'tower-dock',
    advanceOn: 'tower_placed',
  },
  {
    id: 'onda',
    title: '▶ Chame a primeira onda',
    text: 'Pronto! Toque em "Iniciar Onda 1" quando estiver preparado. Você ganha Réis por cada inimigo abatido.',
    target: 'btn-next-wave',
    advanceOn: 'wave_started',
  },
  {
    id: 'ritmo',
    title: '⏩ Controle o ritmo',
    text: 'Use 1x/2x/4x/6x para acelerar, antecipe a onda com bônus quando estiver forte e Pause para pensar com calma. Boa defesa, volante!',
    target: 'hud-controls',
    advanceOn: 'next',
  },
];

/** Só oferece para save novo: sem tutorial feito, sem estrelas e no nível 1. */
export function shouldOfferTutorial(saveData) {
  if (!saveData) return false;
  if (saveData.settings?.tutorialDone) return false;
  if (saveData.settings?.freePlayUnlocked) return false;
  const stars = Object.values(saveData.starsByLevel || {}).reduce(
    (acc, s) => acc + (Number(s) || 0),
    0
  );
  return stars === 0 && (saveData.unlockedLevel || 1) <= 1;
}

export class TutorialFlow {
  constructor(steps = TUTORIAL_STEPS) {
    this.steps = steps;
    this.index = -1;
    this.finished = false;
  }

  start() {
    this.index = 0;
    this.finished = false;
    return this.current;
  }

  get current() {
    return this.index >= 0 && this.index < this.steps.length ? this.steps[this.index] : null;
  }

  get active() {
    return this.current !== null && !this.finished;
  }

  /** Avança se o evento combina com o passo atual. Retorna true se avançou. */
  notify(event) {
    if (!this.active) return false;
    if (this.current.advanceOn !== event) return false;
    this.index += 1;
    if (this.index >= this.steps.length) this.finished = true;
    return true;
  }

  skip() {
    this.finished = true;
    this.index = this.steps.length;
  }
}

export class TutorialOverlay {
  constructor({ saveManager, onFinish } = {}) {
    this.saveManager = saveManager;
    this.onFinish = onFinish;
    this.flow = new TutorialFlow();
    this._highlighted = null;
    this._buildDom();
  }

  _buildDom() {
    const root = document.getElementById('game-root');
    this.el = document.createElement('div');
    this.el.className = 'tutorial-card cordel-panel hidden';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Tutorial do jogo');
    this.el.innerHTML = `
      <div class="tutorial-step" id="tutorial-step"></div>
      <div class="tutorial-gesture" id="tutorial-gesture" aria-hidden="true">
        <span class="tutorial-gesture-boneco">🤠</span>
        <span class="tutorial-gesture-track"></span>
        <span class="tutorial-gesture-hand">👆</span>
      </div>
      <div class="tutorial-title" id="tutorial-title"></div>
      <p class="tutorial-text" id="tutorial-text"></p>
      <div class="tutorial-actions">
        <button class="cordel-btn" id="tutorial-skip">Pular tutorial</button>
        <button class="cordel-btn primary hidden" id="tutorial-next">Entendi, vamos lá</button>
      </div>`;
    root?.appendChild(this.el);
    this.el.querySelector('#tutorial-skip')?.addEventListener('click', () => this.skip());
    this.el.querySelector('#tutorial-next')?.addEventListener('click', () => this.notify('next'));
  }

  start() {
    this.flow.start();
    this._render();
  }

  get active() {
    return this.flow.active;
  }

  notify(event) {
    if (!this.flow.notify(event)) return;
    if (this.flow.finished) this._finish();
    else this._render();
  }

  skip() {
    this.flow.skip();
    this._finish();
  }

  _finish() {
    this._clearHighlight();
    this.el.classList.add('hidden');
    this.saveManager?.updateSettings({ tutorialDone: true });
    this.onFinish?.();
  }

  _clearHighlight() {
    this._highlighted?.classList.remove('tutorial-highlight');
    this._highlighted = null;
  }

  _render() {
    const step = this.flow.current;
    if (!step) return;
    this.el.classList.remove('hidden');
    this.el.querySelector('#tutorial-step').textContent =
      `Tutorial · passo ${this.flow.index + 1} de ${this.flow.steps.length}`;
    this.el.querySelector('#tutorial-title').textContent = step.title;
    this.el.querySelector('#tutorial-text').textContent = step.text;
    this.el.querySelector('#tutorial-next').classList.toggle('hidden', step.advanceOn !== 'next');
    this.el.dataset.step = step.id;
    this.el.querySelector('#tutorial-gesture')?.classList.toggle('hidden', step.id !== 'construir');
    this._clearHighlight();
    if (step.target) {
      const target =
        document.getElementById(step.target) || document.querySelector(`.${step.target}`);
      if (target) {
        target.classList.add('tutorial-highlight');
        this._highlighted = target;
      }
    }
  }
}
