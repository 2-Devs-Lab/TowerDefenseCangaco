import * as THREE from 'three';
import { TOWER_LIST } from '../entities/Tower.js';
import { projectWorldToScreen, clamp } from '../utils/MathUtils.js';
import { ABILITY_DEFS } from '../core/Expansion.js';

const TARGET_LABELS = {
  first: 'Alvo: Primeiro',
  strong: 'Alvo: Mais Forte',
  close: 'Alvo: Mais Perto',
};
const TARGET_ORDER = ['first', 'strong', 'close'];

/**
 * Gerencia o painel lateral de personagens do cangaço (roster estilo BTD6,
 * Luneta/Beato por conquista) e o painel flutuante de evolução /
 * especialização / sobrecarga / venda ancorado no personagem 3D.
 */
export class TowerMenu {
  constructor({ gameState, saveManager, eventBus, placementSystem, camera, canvas, callbacks }) {
    this.gameState = gameState;
    this.saveManager = saveManager;
    this.eventBus = eventBus;
    this.placementSystem = placementSystem;
    this.camera = camera;
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.selectedTower = null;
    this.activePlacingType = null;

    this.dockEl = document.getElementById('tower-dock');
    this.inspectorEl = document.getElementById('tower-inspector');

    this._renderDock();
    this._bindEvents();
  }

  _renderDock() {
    if (!this.dockEl) return;
    this.dockEl.innerHTML = '';
    this._cards = new Map();

    for (const def of TOWER_LIST) {
      const locked = this.saveManager && !this.saveManager.isTowerUnlocked(def);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tower-card ${locked ? 'locked' : ''}`;
      // Na fase, bloqueado mostra só o cadeado: custo e meta moram no acampamento.
      btn.title = locked ? `${def.name} — bloqueado` : `${def.name} — ${def.description}`;
      btn.setAttribute(
        'aria-label',
        locked ? `${def.name}, bloqueado` : `Posicionar ${def.name}, ${def.cost} Réis`
      );
      btn.innerHTML = `
        <span class="hero-portrait" style="background:${def.cssColor}" aria-hidden="true">${def.icon}${locked ? '<span class="lock-badge">🔒</span>' : ''}</span>
        <span class="hero-card-body">
          <span class="tower-name">${def.shortName}</span>
          <span class="tower-cost">${locked ? '🔒 Bloqueado' : `🪙 ${def.cost} Réis`}</span>
        </span>
        <span class="tower-shortcut">${def.shortcut}</span>
      `;
      btn.addEventListener('click', () => {
        if (this.saveManager && !this.saveManager.isTowerUnlocked(def)) {
          this.callbacks.onOpenAchievements?.();
          return;
        }
        if (this.activePlacingType === def.id) {
          this.placementSystem.cancelPlacing();
        } else {
          this.placementSystem.startPlacing(def.id);
        }
      });
      this.dockEl.appendChild(btn);
      this._cards.set(def.id, btn);
    }

    if (this.activePlacingType) {
      this._cards.get(this.activePlacingType)?.classList.add('selected');
    }
    this._refreshAffordability();
  }

  _bindEvents() {
    // Desbloqueio por conquista / Modo Livre reflete no dock sem recarregar.
    this.saveManager?.onChange(() => this._renderDock());
    this.eventBus.on('state:reis', () => {
      this._refreshAffordability();
      if (this.selectedTower) this._renderInspector();
    });

    this.eventBus.on('placement:mode', ({ typeId }) => {
      this.activePlacingType = typeId;
      this.canvas.classList.toggle('placing', Boolean(typeId));
      for (const [id, card] of this._cards.entries()) {
        card.classList.toggle('selected', id === typeId);
      }
    });
  }

  _refreshAffordability() {
    if (!this._cards) return;
    for (const def of TOWER_LIST) {
      const card = this._cards.get(def.id);
      if (card) {
        card.classList.toggle('cant-afford', this.gameState.reis < def.cost);
      }
    }
  }

  selectTower(tower, rangeMultiplier = 1.0) {
    if (this.selectedTower && this.selectedTower !== tower) {
      this.selectedTower.setSelected(false);
    }
    this.selectedTower = tower;
    if (tower) {
      tower.setSelected(true, rangeMultiplier);
      this._renderInspector();
      this.inspectorEl?.classList.remove('hidden');
      this.updatePosition();
    } else {
      this.inspectorEl?.classList.add('hidden');
    }
  }

  _renderInspector() {
    const t = this.selectedTower;
    if (!t || !this.inspectorEl) return;

    const upCost = t.getNextUpgradeCost();
    const canSpec = t.canSpecialize();
    const canOc = t.canOvercharge();
    const ocCost = t.getOverchargeCost();
    const refundRate = this.saveManager ? this.saveManager.getShopSellRefundRate() : 0.7;
    const sellVal = Math.round(t.totalInvested * refundRate);

    const lvl3Unlocked =
      !this.saveManager || this.saveManager.isTowerTierUnlocked(t.typeId, 'lvl3');
    const specUnlocked =
      !this.saveManager || this.saveManager.isTowerTierUnlocked(t.typeId, 'spec');
    const ocUnlocked =
      !this.saveManager || this.saveManager.isTowerTierUnlocked(t.typeId, 'overcharge');

    let actionHtml;
    if (upCost !== null) {
      if (t.level === 2 && !lvl3Unlocked) {
        actionHtml = `
          <button class="cordel-btn gold" id="ins-open-shop">
            🔒 Nível 3 bloqueado — Liberar na Armaria
          </button>
        `;
      } else {
        const disabled = this.gameState.reis < upCost ? 'disabled' : '';
        actionHtml = `
          <button class="cordel-btn primary" id="ins-upgrade" ${disabled}>
            ⬆ Evoluir p/ Nível ${t.level + 1} (🪙 ${upCost})
          </button>
        `;
      }
    } else if (canSpec) {
      if (!specUnlocked) {
        actionHtml = `
          <button class="cordel-btn gold" id="ins-open-shop">
            🔒 Especializações (Nv. 4) — Liberar na Armaria
          </button>
        `;
      } else {
        const specCost = t.getSpecializationCost();
        const disabled = this.gameState.reis < specCost ? 'disabled' : '';
        const specs = Object.values(t.def.specs);
        actionHtml = `
          <div style="font-size:11px;font-weight:900;color:#8f5c00;">Escolha Especialização (🪙 ${specCost}):</div>
          ${specs
            .map(
              (sp) => `
            <button class="cordel-btn gold spec-choice-btn" data-spec="${sp.id}" ${disabled}>
              <span>⭐ ${sp.name}</span>
              <small>${sp.desc}</small>
            </button>
          `
            )
            .join('')}
        `;
      }
    } else if (canOc) {
      if (!ocUnlocked) {
        actionHtml = `
          <button class="cordel-btn gold" id="ins-open-shop">
            🔒 Sobrecarga (★1–★5) — Liberar na Armaria
          </button>
        `;
      } else {
        const disabled = this.gameState.reis < ocCost ? 'disabled' : '';
        actionHtml = `
          <button class="cordel-btn gold" id="ins-overcharge" ${disabled}>
            ⚡ Sobrecarga ★${t.overchargeRank + 1} (+24% Dano · 🪙 ${ocCost})
          </button>
        `;
      }
    } else {
      actionHtml = `<div class="stat-chip" style="justify-content:center;">🏆 Patente Máxima Alcançada</div>`;
    }

    this.inspectorEl.innerHTML = `
      <div class="inspector-header">
        <div>
          <div class="inspector-title">${t.def.icon} ${t.def.name}</div>
          <div class="inspector-rank">${t.getRankLabel()} · ${t.kills} abates</div>
        </div>
        <button class="inspector-close" id="ins-close" title="Fechar">✕</button>
      </div>
      <div class="inspector-stats">
        <div>⚔️ Dano<br><b>${t.stats.damage}</b></div>
        <div>📏 Alcance<br><b>${t.stats.range.toFixed(1)}</b></div>
        <div>⚡ Tiro/s<br><b>${t.stats.fireRate.toFixed(2)}</b></div>
        ${t.stats.buffFireRate > 0 ? `<div>🪗 Cadência aliados<br><b>+${Math.round(t.stats.buffFireRate * 100)}%</b></div>` : ''}
        ${t.stats.healPerSec > 0 ? `<div>🌿 Cura da vila<br><b>+${t.stats.healPerSec.toFixed(2)} ❤️/s</b></div>` : ''}
        ${t.def.maxPerMatch ? `<div>👑 Herói<br><b>único na partida</b></div>` : ''}
      </div>
      <div class="inspector-actions">
        ${(() => {
          const a = ABILITY_DEFS[t.typeId];
          const cd = this.callbacks.getAbilityCooldown?.(t) || 0;
          return a
            ? `<button class="cordel-btn gold" id="ins-ability" ${cd > 0 ? 'disabled' : ''} title="${a.description}">${a.icon} ${a.name}${cd > 0 ? ` (${Math.ceil(cd)}s)` : ' — usar!'}</button><small>${a.description}</small>`
            : '';
        })()}
        ${actionHtml}
        <div class="inspector-footer">
          <button class="cordel-btn" id="ins-target">${TARGET_LABELS[t.targetMode]}</button>
          <button class="cordel-btn danger" id="ins-sell">Vender (+🪙 ${sellVal})</button>
        </div>
      </div>
    `;

    this.inspectorEl
      .querySelector('#ins-close')
      ?.addEventListener('click', () => this.selectTower(null));
    this.inspectorEl.querySelector('#ins-open-shop')?.addEventListener('click', () => {
      this.callbacks.onOpenShop?.(t.typeId);
    });
    this.inspectorEl.querySelector('#ins-upgrade')?.addEventListener('click', () => {
      this.callbacks.onUpgradeTower?.(t);
      this._renderInspector();
    });
    this.inspectorEl.querySelectorAll('[data-spec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onSpecializeTower?.(t, btn.dataset.spec);
        this._renderInspector();
      });
    });
    this.inspectorEl.querySelector('#ins-overcharge')?.addEventListener('click', () => {
      this.callbacks.onOverchargeTower?.(t);
      this._renderInspector();
    });
    this.inspectorEl.querySelector('#ins-ability')?.addEventListener('click', () => {
      this.callbacks.onUseAbility?.(t);
      this._renderInspector();
    });
    this.inspectorEl.querySelector('#ins-target')?.addEventListener('click', () => {
      const idx = TARGET_ORDER.indexOf(t.targetMode);
      t.targetMode = TARGET_ORDER[(idx + 1) % TARGET_ORDER.length];
      this._renderInspector();
    });
    this.inspectorEl.querySelector('#ins-sell')?.addEventListener('click', () => {
      this.callbacks.onSellTower?.(t);
      this.selectTower(null);
    });
  }

  /**
   * Reposiciona o painel flutuante acompanhando câmera, zoom e rotação.
   */
  updatePosition() {
    if (!this.selectedTower || !this.inspectorEl || this.inspectorEl.classList.contains('hidden'))
      return;
    const worldPos = new THREE.Vector3(this.selectedTower.x, 1.8, this.selectedTower.z);
    const screen = projectWorldToScreen(
      worldPos,
      this.camera,
      this.canvas.clientWidth || window.innerWidth,
      this.canvas.clientHeight || window.innerHeight
    );
    const x = clamp(screen.x, 148, (this.canvas.clientWidth || window.innerWidth) - 148);
    const y = clamp(screen.y, 240, (this.canvas.clientHeight || window.innerHeight) - 100);
    this.inspectorEl.style.left = `${x}px`;
    this.inspectorEl.style.top = `${y}px`;
  }
}
