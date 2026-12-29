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
 * de hoje (ou voltar à campanha) e compartilhar o resultado.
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

  refresh() {
    if (!this.el) return;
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
    const title = document.createElement('div');
    title.className = 'daily-card-title';
    title.textContent = `📅 Desafio do Dia · ${formatDailyDateLabel(shownDate)}${isToday ? '' : ' (histórico)'}`;
    const levelLine = document.createElement('div');
    levelLine.className = 'daily-card-line';
    levelLine.textContent = `Nível equivalente ${challenge.equivalentLevel} · ${modifier.icon} ${modifier.name}`;
    const bestLine = document.createElement('div');
    bestLine.className = 'daily-card-line';
    bestLine.textContent = bestText;
    const nodes = [title, levelLine, bestLine];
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
