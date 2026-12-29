import { ACHIEVEMENT_CATEGORIES } from '../core/Achievements.js';
import { TOWER_LIST } from '../entities/Tower.js';

/**
 * Modal de Conquistas e Progresso (issue #75): grade agrupada por
 * categoria, com filtro, progresso numérico, barra e data de desbloqueio.
 */
export class AchievementsModal {
  constructor({ saveManager }) {
    this.saveManager = saveManager;
    this.activeFilter = 'todas';
    this.backdrop = document.getElementById('achievements-modal');
    this.tabsEl = document.getElementById('achievements-tabs');
    this.bodyEl = document.getElementById('achievements-body');
    this.summaryEl = document.getElementById('achievements-summary');
    this.btnClose = document.getElementById('btn-close-achievements');

    this.btnClose?.addEventListener('click', () => this.close());
    this.backdrop?.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
  }

  open() {
    this.render();
    this.backdrop?.classList.remove('hidden');
  }

  close() {
    this.backdrop?.classList.add('hidden');
  }

  render() {
    const { items, unlockedCount, total } = this.saveManager.getAchievements();
    if (this.summaryEl) {
      this.summaryEl.textContent = `🏅 ${unlockedCount} de ${total} conquistas desbloqueadas`;
    }
    this._renderTabs(items);
    this._renderBody(items);
  }

  _renderTabs(items) {
    if (!this.tabsEl) return;
    this.tabsEl.innerHTML = '';
    const tabs = [
      { id: 'todas', label: 'Todas' },
      ...ACHIEVEMENT_CATEGORIES.map((cat) => {
        const inCategory = items.filter((item) => item.category === cat.id);
        const done = inCategory.filter((item) => item.unlocked).length;
        return { id: cat.id, label: `${cat.icon} ${cat.label} ${done}/${inCategory.length}` };
      }),
    ];
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cordel-btn ${tab.id === this.activeFilter ? 'active' : ''}`;
      btn.textContent = tab.label;
      btn.setAttribute('aria-pressed', String(tab.id === this.activeFilter));
      btn.addEventListener('click', () => {
        this.activeFilter = tab.id;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }
  }

  _renderBody(items) {
    if (!this.bodyEl) return;
    this.bodyEl.innerHTML = '';
    const categories =
      this.activeFilter === 'todas'
        ? ACHIEVEMENT_CATEGORIES
        : ACHIEVEMENT_CATEGORIES.filter((cat) => cat.id === this.activeFilter);

    for (const cat of categories) {
      const inCategory = items.filter((item) => item.category === cat.id);
      if (!inCategory.length) continue;
      const heading = document.createElement('div');
      heading.className = 'achievements-category';
      heading.textContent = `${cat.icon} ${cat.label}`;
      this.bodyEl.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'achievements-grid';
      for (const item of inCategory) grid.appendChild(this._card(item));
      this.bodyEl.appendChild(grid);
    }
  }

  _card(item) {
    const card = document.createElement('article');
    card.className = `achievement-card ${item.unlocked ? 'unlocked' : 'locked'}`;

    const icon = document.createElement('div');
    icon.className = 'achievement-icon';
    icon.textContent = item.unlocked ? item.icon : '🔒';
    icon.setAttribute('aria-hidden', 'true');

    const content = document.createElement('div');
    content.className = 'achievement-content';

    const title = document.createElement('div');
    title.className = 'achievement-title';
    title.textContent = item.title;

    const desc = document.createElement('div');
    desc.className = 'achievement-desc';
    desc.textContent = item.description;

    const bar = document.createElement('div');
    bar.className = 'achievement-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', String(item.target));
    bar.setAttribute('aria-valuenow', String(item.value));
    bar.setAttribute('aria-label', `Progresso de ${item.title}`);
    const fill = document.createElement('div');
    fill.className = 'achievement-fill';
    fill.style.width = `${Math.round(item.progress * 100)}%`;
    bar.appendChild(fill);

    const meta = document.createElement('div');
    meta.className = 'achievement-meta';
    const progressText = `${item.value.toLocaleString('pt-BR')} / ${item.target.toLocaleString('pt-BR')}`;
    meta.textContent = item.unlocked
      ? `✅ ${progressText} · Desbloqueada em ${new Date(item.unlockedAt).toLocaleDateString('pt-BR')}`
      : progressText;

    const rewardTower = TOWER_LIST.find((def) => def.unlockAchievementId === item.id);
    if (rewardTower) {
      const reward = document.createElement('div');
      reward.className = 'achievement-reward';
      reward.textContent = item.unlocked
        ? `🤠 Personagem liberado: ${rewardTower.icon} ${rewardTower.name}`
        : `🤠 Libera o personagem: ${rewardTower.icon} ${rewardTower.name}`;
      content.append(title, desc, reward, bar, meta);
    } else {
      content.append(title, desc, bar, meta);
    }
    card.append(icon, content);
    return card;
  }
}
