import { VILLAGE_SHOP_ITEMS, getAllTowerShopTabs } from '../campaign/ShopConfig.js';
import { POWER_LIST, POWER_STOCK_CAP } from '../core/Powers.js';

/**
 * Modal "Armaria / Loja do Sertão" (TASK-10.3).
 * Permite gastar Créditos permanentes para desbloquear Nível 3, Especializações,
 * Patentes de Sobrecarga (★1–★5), melhorias permanentes da Vila e
 * feitiços/poderes de batalha (aba própria, estoque com teto).
 */
export class ShopModal {
  constructor({ saveManager, soundManager, onShopChanged }) {
    this.saveManager = saveManager;
    this.soundManager = soundManager;
    this.onShopChanged = onShopChanged;

    this.activeTab = 'volante';

    this.backdrop = document.getElementById('shop-modal');
    this.tabsEl = document.getElementById('shop-tabs');
    this.bodyEl = document.getElementById('shop-body');
    this.creditsEl = document.getElementById('shop-credits-balance');
    this.btnClose = document.getElementById('btn-close-shop');

    this.btnClose?.addEventListener('click', () => this.close());
    this.backdrop?.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
  }

  open(initialTab = null) {
    if (initialTab) this.activeTab = initialTab;
    this.render();
    this.backdrop?.classList.remove('hidden');
  }

  close() {
    this.backdrop?.classList.add('hidden');
  }

  render() {
    if (this.creditsEl) {
      this.creditsEl.textContent = `🎖️ ${this.saveManager.getCredits()} Créditos`;
    }
    this._renderTabs();
    this._renderBody();
  }

  _renderTabs() {
    if (!this.tabsEl) return;
    this.tabsEl.innerHTML = '';

    const tabs = [
      { id: 'powers', label: '🧨 Feitiços' },
      ...getAllTowerShopTabs().map((t) => ({ id: t.id, label: `${t.icon} ${t.name}` })),
      { id: 'village', label: '🏰 Vila & Campanha' },
    ];

    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cordel-btn ${tab.id === this.activeTab ? 'active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        this.activeTab = tab.id;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }
  }

  _renderBody() {
    if (!this.bodyEl) return;
    this.bodyEl.innerHTML = '';
    const credits = this.saveManager.getCredits();

    if (this.activeTab === 'powers') {
      const intro = document.createElement('div');
      intro.className = 'shop-intro';
      intro.textContent = `🧨 Feitiços de batalha: compre com Créditos e use na lateral durante a onda. Estoque máximo ${POWER_STOCK_CAP} de cada.`;
      this.bodyEl.appendChild(intro);
      for (const def of POWER_LIST) {
        const stock = this.saveManager.getPowerStock(def.id);
        const full = stock >= POWER_STOCK_CAP;
        const canBuy = !full && credits >= def.creditCost;
        const card = document.createElement('div');
        card.className = `shop-card ${full ? 'unlocked' : ''}`;
        card.innerHTML = `
          <div class="shop-card-info">
            <div class="shop-card-title">${def.icon} ${def.name} <span class="shop-rank-tag">Estoque ×${stock}/${POWER_STOCK_CAP}</span></div>
            <div class="shop-card-desc">${def.description}</div>
          </div>
          <div class="shop-card-cta">
            ${
              full
                ? `<span class="shop-done">✓ Estoque cheio</span>`
                : `<button class="cordel-btn ${canBuy ? 'gold' : ''}" ${canBuy ? '' : 'disabled'} aria-label="Comprar ${def.name} por ${def.creditCost} créditos">Comprar · 🎖️ ${def.creditCost}</button>`
            }
          </div>`;
        if (!full) {
          card.querySelector('button')?.addEventListener('click', () => {
            if (this.saveManager.buyPower(def.id)) {
              this.soundManager?.playShopBuy();
              this.render();
              this.onShopChanged?.();
            }
          });
        }
        this.bodyEl.appendChild(card);
      }
      return;
    }

    if (this.activeTab === 'village') {
      const villageItems = [...VILLAGE_SHOP_ITEMS].sort((a, b) => {
        const nextCost = (item) =>
          item.ranks[this.saveManager.getVillageUpgradeRank(item.id)]?.cost ?? Infinity;
        return nextCost(a) - nextCost(b) || a.name.localeCompare(b.name, 'pt-BR');
      });
      for (const item of villageItems) {
        const rank = this.saveManager.getVillageUpgradeRank(item.id);
        const next = item.ranks[rank];
        const maxed = !next;
        const canBuy = !maxed && credits >= next.cost;

        const card = document.createElement('div');
        card.className = `shop-card ${maxed ? 'unlocked' : ''}`;
        card.innerHTML = `
          <div class="shop-card-info">
            <div class="shop-card-title">${item.icon} ${item.name} <span class="shop-rank-tag">Nível ${rank}/${item.ranks.length}</span></div>
            <div class="shop-card-desc">${item.desc}</div>
            ${rank > 0 ? `<div class="shop-active-bonus">Ativo: ${item.ranks[rank - 1].bonusLabel}</div>` : ''}
          </div>
          <div class="shop-card-cta">
            ${
              maxed
                ? `<span class="shop-done">✓ Máximo</span>`
                : `<button class="cordel-btn ${canBuy ? 'gold' : ''}" ${canBuy ? '' : 'disabled'}>
                    Liberar ${next.bonusLabel}<br>🎖️ ${next.cost} Créditos
                  </button>`
            }
          </div>
        `;

        if (!maxed) {
          card.querySelector('button')?.addEventListener('click', () => {
            if (this.saveManager.upgradeVillageItem(item.id)) {
              this.soundManager?.playShopBuy();
              this.render();
              this.onShopChanged?.();
            }
          });
        }
        this.bodyEl.appendChild(card);
      }
      return;
    }

    const towerTab = getAllTowerShopTabs().find((t) => t.id === this.activeTab);
    if (!towerTab) return;

    const intro = document.createElement('div');
    intro.className = 'shop-intro';
    intro.innerHTML = `<span class="tower-dot" style="background:${towerTab.cssColor}"></span> <b>${towerTab.fullName}</b> — Níveis 1 e 2 já vêm liberados; desbloqueie patentes superiores permanentemente:`;
    this.bodyEl.appendChild(intro);

    for (const tier of [...towerTab.tiers].sort((a, b) => a.cost - b.cost)) {
      const unlocked = this.saveManager.isTowerTierUnlocked(towerTab.id, tier.key);
      const reqMet =
        !tier.requires || this.saveManager.isTowerTierUnlocked(towerTab.id, tier.requires);
      const canBuy = !unlocked && reqMet && credits >= tier.cost;

      const card = document.createElement('div');
      card.className = `shop-card ${unlocked ? 'unlocked' : !reqMet ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="shop-card-info">
          <div class="shop-card-title">${unlocked ? '✅' : reqMet ? '🔓' : '🔒'} ${tier.title}</div>
          <div class="shop-card-desc">${tier.desc}</div>
          ${!reqMet ? `<div class="shop-req">Requer desbloqueio anterior deste personagem.</div>` : ''}
        </div>
        <div class="shop-card-cta">
          ${
            unlocked
              ? `<span class="shop-done">✓ Liberado</span>`
              : `<button class="cordel-btn ${canBuy ? 'gold' : ''}" ${canBuy ? '' : 'disabled'}>
                  🎖️ ${tier.cost} Créditos
                </button>`
          }
        </div>
      `;

      if (!unlocked) {
        card.querySelector('button')?.addEventListener('click', () => {
          if (this.saveManager.unlockTowerTier(towerTab.id, tier.key, tier.cost)) {
            this.soundManager?.playShopBuy();
            this.render();
            this.onShopChanged?.();
          }
        });
      }
      this.bodyEl.appendChild(card);
    }
  }
}
