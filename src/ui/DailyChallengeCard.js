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

    this.el.innerHTML = `
      <div class="daily-card-title">📅 Desafio do Dia · ${formatDailyDateLabel(shownDate)}${isToday ? '' : ' (histórico)'}</div>
      <div class="daily-card-line">Nível equivalente ${challenge.equivalentLevel} · ${modifier.icon} ${modifier.name}</div>
      <div class="daily-card-line">${bestText}</div>
      ${summaryText ? `<div class="daily-card-line">${summaryText}</div>` : ''}
      <div class="daily-card-line">⏳ Próximo desafio em <b data-daily-countdown>${formatDailyCountdown(msUntilNextDaily())}</b></div>
      <div class="daily-card-actions">
        ${
          this.activeDate
            ? '<button type="button" class="cordel-btn" data-daily-exit>↩ Campanha</button>'
            : '<button type="button" class="cordel-btn primary" data-daily-play>▶ Jogar desafio</button>'
        }
        <button type="button" class="cordel-btn gold" data-daily-share ${best ? '' : 'disabled'}>📣 Compartilhar</button>
      </div>
    `;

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
