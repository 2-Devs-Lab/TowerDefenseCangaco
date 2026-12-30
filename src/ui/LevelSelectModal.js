import { BIOMES } from '../scene/BiomeConfig.js';
import { getModifierForLevel } from '../campaign/Modifiers.js';
import { mapPreviewHtml } from './MapPreview.js';

/**
 * Seletor rápido dos 100 Níveis organizados pelos 5 Biomas Progressivos (TASK-07.4).
 * Exibe estrelas (0–3), total de estrelas (X/300), marcação de Chefes de Região / Modificadores,
 * opção de Modo Livre (testar qualquer nível até o 100) e reset seguro de progresso.
 */
export class LevelSelectModal {
  constructor({ saveManager, gameState, onSelectLevel }) {
    this.saveManager = saveManager;
    this.gameState = gameState;
    this.onSelectLevel = onSelectLevel;

    this.activeBiomeIdx = 0;
    this.selectedLevel = 1;
    this.previewEl = document.createElement('div');
    this.previewEl.className = 'levels-preview';
    this.gridEl?.after(this.previewEl);

    this.backdrop = document.getElementById('levels-modal');
    this.tabsEl = document.getElementById('biome-tabs');
    this.gridEl = document.getElementById('levels-grid');
    this.starsTotalEl = document.getElementById('levels-total-stars');
    this.chkFreePlay = document.getElementById('chk-freeplay');
    this.btnResetSave = document.getElementById('btn-reset-save');
    this.btnClose = document.getElementById('btn-close-levels');

    this._bindEvents();
  }

  _bindEvents() {
    this.btnClose?.addEventListener('click', () => this.close());
    this.backdrop?.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    this.chkFreePlay?.addEventListener('change', (e) => {
      this.saveManager.updateSettings({ freePlayUnlocked: Boolean(e.target.checked) });
      this._renderGrid();
      this._renderPreview();
    });

    this.btnResetSave?.addEventListener('click', () => {
      if (window.confirm('Tem certeza que deseja zerar todo o progresso e estrelas salvas?')) {
        this.saveManager.resetAll();
        this.render();
        this.onSelectLevel?.(1);
        this.close();
      }
    });
  }

  open() {
    this.selectedLevel = this.gameState.level || 1;
    this.activeBiomeIdx = Math.min(5, Math.floor((this.selectedLevel - 1) / 20));
    this.render();
    this.backdrop?.classList.remove('hidden');
  }

  close() {
    this.backdrop?.classList.add('hidden');
  }

  render() {
    if (this.starsTotalEl) {
      this.starsTotalEl.textContent = `⭐ ${this.saveManager.getTotalStars()} / 360 Estrelas`;
    }
    if (this.chkFreePlay) {
      this.chkFreePlay.checked = Boolean(this.saveManager.data.settings.freePlayUnlocked);
    }
    this._renderTabs();
    this._renderGrid();
    this._renderPreview();
  }

  _renderPreview() {
    if (!this.previewEl) return;
    const lvl = this.selectedLevel;
    const unlocked = lvl <= this.saveManager.getUnlockedLevel();
    this.previewEl.innerHTML = `
      ${mapPreviewHtml(lvl)}
      <div class="levels-preview-actions">
        <button type="button" class="cordel-btn primary" data-play-level ${unlocked ? '' : 'disabled'}>
          ${unlocked ? `▶ Jogar nível ${lvl}` : `🔒 Nível ${lvl} bloqueado`}
        </button>
        <span>${unlocked ? 'Confira o caminho antes de entrar.' : 'Você pode espiar o mapa; vença o nível anterior para jogar.'}</span>
      </div>`;
    this.previewEl.querySelector('[data-play-level]')?.addEventListener('click', () => {
      if (!unlocked) return;
      this.close();
      this.onSelectLevel?.(lvl);
    });
  }

  _renderTabs() {
    if (!this.tabsEl) return;
    this.tabsEl.innerHTML = '';
    for (const biome of BIOMES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cordel-btn ${biome.index === this.activeBiomeIdx ? 'active' : ''}`;
      btn.textContent = `${biome.minLevel}–${biome.maxLevel} · ${biome.name}`;
      btn.addEventListener('click', () => {
        this.activeBiomeIdx = biome.index;
        this.selectedLevel = biome.minLevel;
        this._renderTabs();
        this._renderGrid();
        this._renderPreview();
      });
      this.tabsEl.appendChild(btn);
    }
  }

  _renderGrid() {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    const biome = BIOMES[this.activeBiomeIdx];
    const unlockedMax = this.saveManager.getUnlockedLevel();

    for (let lvl = biome.minLevel; lvl <= biome.maxLevel; lvl++) {
      const unlocked = lvl <= unlockedMax;
      const stars = this.saveManager.getStars(lvl);
      const isRegional = lvl % 10 === 0;
      const mod = getModifierForLevel(lvl);

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `level-cell ${lvl === this.selectedLevel ? 'current' : ''} ${isRegional ? 'boss-level' : ''} ${unlocked ? '' : 'locked'}`;
      cell.setAttribute('aria-pressed', String(lvl === this.selectedLevel));
      cell.setAttribute('aria-label', `Ver mapa do nível ${lvl}${unlocked ? '' : ' (bloqueado)'}`);
      cell.title = isRegional
        ? `Nível ${lvl} — Chefe de Região + ${mod?.name || ''}`
        : mod
          ? `Nível ${lvl} — ${mod.name}`
          : `Nível ${lvl} — ${biome.name}`;

      const starsTxt = unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '🔒';
      const tagTxt = isRegional ? `💀 ${mod?.icon || ''}` : mod ? `${mod.icon}` : '';

      cell.innerHTML = `
        <span class="num">${lvl}</span>
        <span class="stars">${starsTxt}</span>
        ${tagTxt ? `<span class="tag">${tagTxt}</span>` : ''}
      `;

      cell.addEventListener('click', () => {
        this.selectedLevel = lvl;
        this._renderGrid();
        this._renderPreview();
      });
      this.gridEl.appendChild(cell);
    }
  }
}
