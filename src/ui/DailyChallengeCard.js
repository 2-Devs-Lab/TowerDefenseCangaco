import {
  formatDailyCountdown,
  formatDailyDateLabel,
  getDailyChallenge,
  getDailyDateString,
  msUntilNextDaily,
} from '../core/DailyChallenge.js';
import { MODIFIERS } from '../campaign/Modifiers.js';
import { fetchDailySummary } from '../network/Telemetry.js';

/**
 * Cartão do Desafio do Dia na HUD (issue #76): data, nível equivalente,
 * modificador, melhor resultado local, contagem regressiva para o próximo
 * desafio e contadores agregados da comunidade. Botões: jogar o desafio
 * de hoje (ou voltar à campanha) e compartilhar o resultado. Pode ser
 * minimizado para um botãozinho (preferência persistida em settings).
 */
export class DailyChallengeCard {
  constructor({ saveManager, callbacks }) {
    this.saveManager = saveManager;
    this.callbacks = callbacks;
    this.el = document.getElementById('daily-card');
    this.activeDate = null; // data do desafio em jogo, ou null na campanha
    this._summaryByDate = new Map();
    this._timer = null;
    this._renderedDate = null;
    this.refresh();
    this._loadSummary();
    this._timer = setInterval(() => this._tick(), 1000);
  }

  setActiveDate(date) {
    this.activeDate = date;
    this.refresh();
  }

  async _loadSummary() {
    const days = await fetchDailySummary();
    if (!days) return;
    this._summaryByDate = new Map(days.map((d) => [d.date, d]));
    this.refresh();
  }

  _tick() {
    const today = getDailyDateString();
    if (today !== this._renderedDate) {
      this.refresh();
      this._loadSummary();
      return;
    }
    const countdownEl = this.el?.querySelector('[data-daily-countdown]');
    if (countdownEl) countdownEl.textContent = formatDailyCountdown(msUntilNextDaily());
  }

  get minimized() {
    return Boolean(this.saveManager.data.settings.dailyCardMinimized);
  }

  _setMinimized(minimized) {
    this.saveManager.updateSettings({ dailyCardMinimized: minimized });
    this.refresh();
    // Mantém o foco no controle equivalente após redesenhar o cartão.
    this.el?.querySelector(minimized ? '[data-daily-expand]' : '[data-daily-minimize]')?.focus();
  }

  refresh() {
    if (!this.el) return;
    if (this.minimized) {
      this._renderedDate = getDailyDateString();
      this.el.classList.add('minimized');
      const expand = document.createElement('button');
      expand.type = 'button';
      expand.className = 'cordel-btn daily-expand-btn';
      expand.dataset.dailyExpand = '';
      expand.setAttribute('aria-expanded', 'false');
      expand.setAttribute('aria-label', 'Mostrar o cartão do Desafio do Dia');
      expand.title = 'Desafio do Dia minimizado — clique para mostrar';
      expand.textContent = this.activeDate ? '📅 Desafio em jogo' : '📅 Desafio do Dia';
      expand.addEventListener('click', () => this._setMinimized(false));
      this.el.replaceChildren(expand);
      return;
    }
    this.el.classList.remove('minimized');
    const today = getDailyDateString();
    this._renderedDate = today;
    const shownDate = this.activeDate || today;
    const challenge = getDailyChallenge(shownDate);
    const modifier = MODIFIERS[challenge.modifierId];
    const best = this.saveManager.getDailyResult(shownDate);
    const summary = this._summaryByDate.get(shownDate);
    const isToday = shownDate === today;

    const bestText = best
      ? best.result === 'victory'
        ? `🏆 Seu melhor: vitória ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)} · ${best.attempts} tentativa${best.attempts > 1 ? 's' : ''}`
        : `🌊 Seu melhor: onda ${best.wavesCleared + 1}/10 · ${best.attempts} tentativa${best.attempts > 1 ? 's' : ''}`
      : 'Ainda sem resultado neste desafio.';
    const summaryText = summary
      ? `👥 Comunidade: ${summary.attempts} tentativa${summary.attempts === 1 ? '' : 's'} · ${Math.round(summary.winRate * 100)}% de vitórias`
      : '';

    // DOM via textContent (sem innerHTML): nenhum valor dinâmico vira HTML.
    const header = document.createElement('div');
    header.className = 'daily-card-header';
    const title = document.createElement('div');
    title.className = 'daily-card-title';
    title.textContent = `📅 Desafio do Dia · ${formatDailyDateLabel(shownDate)}${isToday ? '' : ' (histórico)'}`;
    const minimize = document.createElement('button');
    minimize.type = 'button';
    minimize.className = 'cordel-btn daily-minimize-btn';
    minimize.dataset.dailyMinimize = '';
    minimize.setAttribute('aria-expanded', 'true');
    minimize.setAttribute('aria-label', 'Minimizar o cartão do Desafio do Dia');
    minimize.title = 'Minimizar o Desafio do Dia';
    minimize.textContent = '—';
    minimize.addEventListener('click', () => this._setMinimized(true));
    header.append(title, minimize);
    const levelLine = document.createElement('div');
    levelLine.className = 'daily-card-line';
    levelLine.textContent = `Nível equivalente ${challenge.equivalentLevel} · ${modifier.icon} ${modifier.name}`;
    const bestLine = document.createElement('div');
    bestLine.className = 'daily-card-line';
    bestLine.textContent = bestText;
    const nodes = [header, levelLine, bestLine];
    if (summaryText) {
      const summaryLine = document.createElement('div');
      summaryLine.className = 'daily-card-line';
      summaryLine.textContent = summaryText;
      nodes.push(summaryLine);
    }
    const countdownLine = document.createElement('div');
    countdownLine.className = 'daily-card-line';
    countdownLine.append('⏳ Próximo desafio em ');
    const countdown = document.createElement('b');
    countdown.dataset.dailyCountdown = '';
    countdown.textContent = formatDailyCountdown(msUntilNextDaily());
    countdownLine.append(countdown);
    nodes.push(countdownLine);
    const actions = document.createElement('div');
    actions.className = 'daily-card-actions';
    const mainButton = document.createElement('button');
    mainButton.type = 'button';
    if (this.activeDate) {
      mainButton.className = 'cordel-btn';
      mainButton.dataset.dailyExit = '';
      mainButton.textContent = '↩ Campanha';
    } else {
      mainButton.className = 'cordel-btn primary';
      mainButton.dataset.dailyPlay = '';
      mainButton.textContent = '▶ Jogar desafio';
    }
    const shareButton = document.createElement('button');
    shareButton.type = 'button';
    shareButton.className = 'cordel-btn gold';
    shareButton.dataset.dailyShare = '';
    shareButton.disabled = !best;
    shareButton.textContent = '📣 Compartilhar';
    actions.append(mainButton, shareButton);
    nodes.push(actions);
    this.el.replaceChildren(...nodes);

    this.el
      .querySelector('[data-daily-play]')
      ?.addEventListener('click', () => this.callbacks.onPlayDaily?.(today));
    this.el
      .querySelector('[data-daily-exit]')
      ?.addEventListener('click', () => this.callbacks.onExitDaily?.());
    this.el
      .querySelector('[data-daily-share]')
      ?.addEventListener('click', () => this.callbacks.onShareDaily?.(shownDate));
  }
}
