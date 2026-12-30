import { TOWER_LIST } from '../entities/Tower.js';
import { generateLevelConfig, generateWavesForLevel } from '../campaign/index.js';
import {
  COSMETICS_BY_VALUE,
  TALENTS,
  TALENTS_BY_COST,
  cosmeticUnlocked,
} from '../core/Expansion.js';
import { mapPreviewHtml } from './MapPreview.js';
import {
  canInstallPwa,
  promptPwaInstall,
  publicAssetUrl,
  shareBaseUrl,
} from '../platform/Platform.js';

/**
 * Acampamento (menu pré-nível): banner em vídeo dos cangaceiros em roda
 * de fogueira (loop mudo; cena CSS cartunesca é o fallback), título grande,
 * botão verde gigante JOGAR e botões redondos embaixo,
 * escolha de nível com prévia da horda e botões de função que abrem
 * painéis (bando, desafios semanais, talentos, skins); feitiços/poderes
 * compram na Armaria. Tela principal limpa, sem seções empilhadas.
 */
export class CampMenu {
  constructor({ saveManager, callbacks }) {
    this.saveManager = saveManager;
    this.callbacks = callbacks;
    this.photoMode = false;
    this.openPanel = null;
    this._panelJustOpened = false;
    this.el = document.getElementById('camp-menu');
    this.el?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.openPanel) {
        this.openPanel = null;
        this.render();
      }
    });
    this.selectedLevel = Math.min(
      saveManager.getUnlockedLevel(),
      saveManager.data.currentLevel || 1
    );
    this.saveManager.onChange(() => {
      if (this.visible) this.render();
    });
  }

  get visible() {
    return Boolean(this.el) && !this.el.classList.contains('hidden');
  }

  show(level = null) {
    if (level) this.selectedLevel = level;
    this.selectedLevel = Math.max(
      1,
      Math.min(this.saveManager.getUnlockedLevel(), this.selectedLevel)
    );
    this.el?.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.photoMode = false;
    this.openPanel = null;
    this.el?.classList.remove('camp-photo-mode');
    // Fora do acampamento o banner não precisa decodificar vídeo.
    this.el?.querySelector('.camp-banner-video')?.pause();
    this.el?.classList.add('hidden');
  }

  _hordePreview(level) {
    const cfg = generateLevelConfig(level);
    const waves = generateWavesForLevel(level, cfg.routes.length);
    let enemies = 0;
    let carts = 0;
    let bosses = 0;
    for (const wave of waves) {
      for (const group of wave.groups) {
        enemies += group.count;
        if (group.typeId === 'carro_boi') carts += group.count;
        if (group.stats?.isBoss) bosses += group.count;
      }
    }
    return { cfg, enemies, carts, bosses };
  }

  render() {
    if (!this.el) return;
    this.el.classList.toggle('camp-photo-mode', this.photoMode);
    const save = this.saveManager;
    const unlocked = save.getUnlockedLevel();
    const level = Math.max(1, Math.min(unlocked, this.selectedLevel));
    this.selectedLevel = level;
    const { cfg, enemies, carts, bosses } = this._hordePreview(level);
    const stars = save.getStars(level);
    const freePlay = save.data.settings.freePlayUnlocked;
    const reducedMotion =
      save.data.settings.reduceMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const killBalance = save.getKillBalance();
    const heroChips = TOWER_LIST.map((def) => {
      const isUnlocked = save.isTowerUnlocked(def);
      const price = def.unlockCreditCost || 0;
      const killPrice = def.unlockKillCost || 0;
      const canAfford = price > 0 && save.getCredits() >= price;
      const canAffordKills = killPrice > 0 && killBalance >= killPrice;
      const fmt = (n) => n.toLocaleString('pt-BR');
      return `<div class="camp-hero ${isUnlocked ? '' : 'locked'}" title="${def.name} — ${isUnlocked ? def.description : `${def.unlockLabel} grátis, ou libere com ${fmt(killPrice)} abates / ${fmt(price)} créditos`}">
        <span class="hero-portrait" style="background:${def.cssColor}" aria-hidden="true">${def.icon}${isUnlocked ? '' : '<span class="lock-badge">🔒</span>'}</span>
        <span class="camp-hero-name">${def.shortName}</span>
        <span class="camp-hero-sub">${isUnlocked ? `🪙 ${def.cost} Réis` : `🏅 ${def.unlockLabel}`}</span>
        ${
          !isUnlocked && killPrice
            ? `<button type="button" class="cordel-btn camp-hero-buy ${canAffordKills ? 'gold' : 'cant-afford'}" data-unlock-kills="${def.id}" aria-label="Liberar ${def.name} com ${fmt(killPrice)} cangaceiros mortos">💀 ${fmt(killPrice)} abates</button>`
            : ''
        }
        ${
          !isUnlocked && price
            ? `<button type="button" class="cordel-btn camp-hero-buy ${canAfford ? 'gold' : 'cant-afford'}" data-buy-character="${def.id}" aria-label="Comprar ${def.name} por ${price} créditos">🎖️ ${fmt(price)} créditos</button>`
            : ''
        }
      </div>`;
    }).join('');

    const dailyReward = save.getDailyRewardStatus();
    const weeklyMissions = save.getWeeklyMissions();
    const retentionSection = `<p class="camp-level-meta">Recompensa diária, missões da semana e sua pontuação.</p>
          <div class="camp-power">
            <div class="camp-power-head"><span aria-hidden="true">📆</span> <b>Recompensa diária</b>
              <span class="camp-power-stock">🔥 ${dailyReward.streak} dias</span></div>
            <p>${dailyReward.claimedToday ? `Já resgatada hoje. Amanhã a sequência vai a ${dailyReward.streak + 1} dias.` : `Sequência de ${dailyReward.nextStreak} dia(s): resgate 🎖️ ${dailyReward.reward} créditos.`}</p>
            <button type="button" class="cordel-btn ${dailyReward.claimedToday ? '' : 'gold'}" data-claim-daily ${dailyReward.claimedToday ? 'disabled' : ''}>${dailyReward.claimedToday ? 'Resgatado hoje' : `Resgatar 🎖️ ${dailyReward.reward}`}</button>
          </div>
          <p class="camp-level-meta">🏆 Ranking semanal: ${save.getWeeklyScore().toLocaleString('pt-BR')} pontos nesta semana</p>
          <div class="camp-powers">${weeklyMissions
            .map(
              (m) => `<div class="camp-power">
            <div class="camp-power-head"><span aria-hidden="true">${m.icon}</span> <b>${m.name}</b><span class="camp-power-stock">${m.progress}/${m.target}</span></div>
            <button type="button" class="cordel-btn ${m.done && !m.claimed ? 'gold' : ''}" data-claim-mission="${m.id}" ${m.done && !m.claimed ? '' : 'disabled'}>${m.claimed ? 'Resgatada' : m.done ? `Resgatar 🎖️ ${m.reward}` : `Recompensa 🎖️ ${m.reward}`}</button>
          </div>`
            )
            .join('')}</div>`;

    const progression = save.getProgression();
    const talentCards = TALENTS_BY_COST.map((t) => {
      const owned = progression.talents.includes(t.id);
      const lockedByReq = t.requires && !progression.talents.includes(t.requires);
      const canBuy = !owned && !lockedByReq && save.getCredits() >= t.cost;
      return `<div class="camp-power"><div class="camp-power-head"><span>${t.icon}</span> <b>${t.name}</b><span class="camp-power-stock">${t.branch} ${t.tier}</span></div><p>${t.description}</p><button type="button" class="cordel-btn ${canBuy ? 'gold' : ''}" data-buy-talent="${t.id}" ${canBuy ? '' : 'disabled'}>${owned ? '✅ Aprendido' : lockedByReq ? '🔒 Requer anterior' : `Aprender · 🎖️ ${t.cost}`}</button></div>`;
    }).join('');
    const cosmeticCards = COSMETICS_BY_VALUE.map((c) => {
      const unlockedCosmetic = cosmeticUnlocked(c, save.data.achievements.unlocked);
      const equipped =
        progression.cosmetics.equippedHat === c.id || progression.cosmetics.equippedSkin === c.id;
      return `<div class="camp-power"><div class="camp-power-head"><span>${c.icon}</span> <b>${c.name}</b><span class="camp-power-stock">${c.kind === 'hat' ? 'Chapéu' : 'Skin'}</span></div><p>${unlockedCosmetic ? (equipped ? 'Equipado em todo o bando.' : 'Liberado por conquista.') : '🔒 Vença a conquista correspondente para liberar.'}</p><button type="button" class="cordel-btn ${equipped ? 'primary' : unlockedCosmetic ? 'gold' : ''}" data-equip-cosmetic="${c.id}" ${unlockedCosmetic ? '' : 'disabled'} aria-pressed="${equipped}">${equipped ? '✅ Equipado · Desequipar' : 'Equipar no bando'}</button></div>`;
    }).join('');
    const talentsSection = `<p class="camp-level-meta">Bônus permanentes comprados com Créditos. Cada ramo exige o talento anterior.</p><div class="camp-powers">${talentCards}</div>`;
    const skinsSection = `<p class="camp-level-meta">Liberados por conquistas. Equipar veste todo o bando; tocar de novo desequipa.</p><div class="camp-powers">${cosmeticCards}</div>`;
    const heroes = save.getHeroes();
    const selectedHero = save.getSelectedHero();
    const totalKills = save.data.stats.totalKills || 0;
    const heroCards = heroes
      .map((h) => {
        const progress = h.unlockKills ? Math.min(100, (totalKills / h.unlockKills) * 100) : 100;
        return `<div class="camp-power camp-hero-card ${h.selected ? 'selected' : ''} ${h.unlocked ? '' : 'locked'}">
          <div class="camp-power-head"><span class="hero-portrait" style="background:${h.cssColor}" aria-hidden="true">${h.icon}${h.unlocked ? '' : '<span class="lock-badge">🔒</span>'}</span> <b>${h.name}</b><span class="camp-power-stock">${h.selected ? '✅ Escolhido' : h.unlocked ? 'Liberado' : `💀 ${h.unlockKills.toLocaleString('pt-BR')}`}</span></div>
          <p>${h.description}</p>
          <p><strong>${h.ability.icon} ${h.ability.name}</strong> — ${h.ability.description} Recarga ${h.ability.cooldownSec}s.</p>
          <p>Colocar em campo: 🪙 ${h.deployCost} Réis · um por partida.</p>
          ${
            h.unlocked
              ? `<button type="button" class="cordel-btn ${h.selected ? 'primary' : 'gold'}" data-select-hero="${h.id}" ${h.selected ? 'disabled' : ''}>${h.selected ? '✅ Herói da partida' : 'Escolher herói'}</button>`
              : `<div class="hero-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${h.unlockKills}" aria-valuenow="${Math.min(totalKills, h.unlockKills)}" aria-label="Progresso para liberar ${h.name}"><span style="width:${progress.toFixed(1)}%"></span></div>
                 <p>🔒 Faltam ${h.missingKills.toLocaleString('pt-BR')} abates no total histórico (${totalKills.toLocaleString('pt-BR')}/${h.unlockKills.toLocaleString('pt-BR')}).</p>`
          }
        </div>`;
      })
      .join('');
    const heroesSection = `<p class="camp-level-meta">Escolha antes da partida. Um herói padrão já vem liberado; os demais liberam pelo total histórico de abates, sem gastar o saldo de personagens. Em batalha, arraste ou toque na carta do herói e coloque em campo.</p><div class="camp-powers">${heroCards}</div>`;
    const bandoSection = `<p class="camp-level-meta">${TOWER_LIST.filter((d) => save.isTowerUnlocked(d)).length}/${TOWER_LIST.length} liberados. Libere com abates ou créditos, ou grátis pela conquista.</p><div class="camp-heroes">${heroChips}</div>`;

    const claimable =
      (dailyReward.claimedToday ? 0 : 1) +
      weeklyMissions.filter((m) => m.done && !m.claimed).length;
    const lockedHeroes = TOWER_LIST.filter((d) => !save.isTowerUnlocked(d)).length;
    const equippedCount =
      (progression.cosmetics.equippedHat ? 1 : 0) + (progression.cosmetics.equippedSkin ? 1 : 0);
    const fnBtn = (panel, icon, label, badge) =>
      `<button type="button" class="cordel-btn camp-fn-btn" data-camp-panel="${panel}" aria-haspopup="dialog" aria-expanded="${this.openPanel === panel}"><span class="camp-fn-icon" aria-hidden="true">${icon}</span><span>${label}</span>${badge ? `<span class="camp-fn-badge">${badge}</span>` : ''}</button>`;
    const functionsNav = `<nav class="camp-functions" aria-label="Funções do acampamento">
          ${fnBtn('herois', selectedHero.icon, 'Heróis', selectedHero.shortName)}
          ${fnBtn('bando', '🤠', 'Bando', lockedHeroes ? `${lockedHeroes} 🔒` : '')}
          ${fnBtn('desafios', '📋', 'Desafios semanais', claimable ? `${claimable} 🎁` : '')}
          ${fnBtn('talentos', '🌳', 'Talentos', `${progression.talents.length}/${TALENTS.length}`)}
          ${fnBtn('skins', '🎩', 'Skins', equippedCount ? `${equippedCount} ✅` : '')}
          <button type="button" class="cordel-btn gold camp-fn-btn" data-camp-shop aria-haspopup="dialog"><span class="camp-fn-icon" aria-hidden="true">🏪</span><span>Armaria</span><span class="camp-fn-badge">🧨 feitiços</span></button>
        </nav>`;

    const PANELS = {
      herois: { title: '👑 Heróis do Cangaço', body: heroesSection },
      bando: { title: '🤠 Bando — liberar personagens', body: bandoSection },
      desafios: { title: '📋 Desafios semanais', body: retentionSection },
      talentos: { title: '🌳 Árvore de Talentos', body: talentsSection },
      skins: { title: '🎩 Coleção de Chapéus e Skins', body: skinsSection },
    };
    const panel = PANELS[this.openPanel];
    const panelOverlay = panel
      ? `<div class="camp-panel-overlay" data-camp-panel-overlay>
          <div class="camp-panel-box cordel-panel" role="dialog" aria-modal="true" aria-label="${panel.title}">
            <div class="camp-panel-head"><h2>${panel.title}</h2>
              <button type="button" class="cordel-btn camp-panel-close" data-camp-panel-close aria-label="Fechar painel">✕</button></div>
            <div class="camp-panel-body">${panel.body}</div>
          </div>
        </div>`
      : '';

    this.el.innerHTML = `
      <div class="camp-scene" aria-hidden="true">
        <div class="camp-sun"></div>
        <div class="camp-cloud camp-cloud-a"></div>
        <div class="camp-cloud camp-cloud-b"></div>
        <div class="camp-moon"></div>
        <div class="camp-stars"></div>
        <div class="camp-hill camp-hill-back"></div>
        <div class="camp-hill camp-hill-front"></div>
        <div class="camp-cactus camp-cactus-left">🌵</div>
        <div class="camp-cactus camp-cactus-right">🌵</div>
        <div class="camp-fire"><span class="camp-flame flame-a"></span><span class="camp-flame flame-b"></span><span class="camp-flame flame-c"></span><span class="camp-logs"></span></div>
        <div class="camp-crew">
          <span class="camp-crew-member crew-1">🤠</span>
          <span class="camp-crew-member crew-2">🪗</span>
          <span class="camp-crew-member crew-3">👑</span>
          <span class="camp-crew-member crew-4">🌿</span>
          <span class="camp-crew-member crew-5">🔫</span>
        </div>
        ${
          reducedMotion
            ? ''
            : `<video class="camp-banner-video" autoplay muted loop playsinline
          preload="metadata" disablepictureinpicture tabindex="-1"
          poster="${publicAssetUrl('/banner-cangaceiros-fogueira.jpg?v=2')}">
          <source src="${publicAssetUrl('/banner-cangaceiros-fogueira.mp4?v=2')}" type="video/mp4" />
        </video>`
        }
      </div>
      <div class="camp-content">
        <header class="camp-header">
          <h1 class="camp-title"><span class="camp-title-main">Lampião</span> <span class="camp-title-accent">Defense</span></h1>
          <p class="camp-subtitle">🌵 Acampamento do bando — prepare os bonecos antes da horda!</p>
          <div class="camp-wallet">
            <span class="stat-chip credits">🎖️ ${save.getCredits()} Créditos</span>
            <span class="stat-chip">💀 ${save.getKillBalance().toLocaleString('pt-BR')} abates p/ liberar</span>
            <span class="stat-chip">⭐ ${save.getTotalStars()}/360</span>
            <span class="stat-chip">🏅 ${save.getAchievements().unlockedCount} conquistas</span>
            ${save.getEndlessRecord().bestWaves ? `<span class="stat-chip">♾️ Recorde sem limites: ${save.getEndlessRecord().bestWaves} ondas</span>` : ''}
            ${freePlay ? '<span class="stat-chip">🆓 Modo Livre</span>' : ''}
          </div>
        </header>

        ${
          this.photoMode
            ? `<div class="camp-photo-controls" role="group" aria-label="Modo foto do acampamento">
            <button type="button" class="cordel-btn primary" data-photo-share>📸 Compartilhar foto</button>
            <button type="button" class="cordel-btn" data-photo-exit>✕ Sair do modo foto</button>
          </div>`
            : ''
        }
        <section class="cordel-panel camp-level" aria-label="Escolher nível">
          <div class="camp-level-nav">
            <button type="button" class="cordel-btn" data-camp-prev ${level <= 1 ? 'disabled' : ''} aria-label="Nível anterior">◀</button>
            <div class="camp-level-info">
              <div class="camp-level-name">Nível ${level}/120${level > 100 ? ' · Capítulo 2' : ''} · ${cfg.title}</div>
              <div class="camp-level-meta">${cfg.biome.name} · ${cfg.biomeGameplay.icon} ${cfg.biomeGameplay.name}${cfg.modifier ? ` · ${cfg.modifier.icon} ${cfg.modifier.name}` : ''} · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
              <div class="camp-level-meta">${cfg.biomeGameplay.description}</div>
              <div class="camp-level-meta">🌊 10 ondas · 👥 ${enemies} inimigos${carts ? ` · 🐂 ${carts} carros de boi` : ''}${bosses ? ` · 💀 ${bosses} chefes` : ''}</div>
            </div>
            <button type="button" class="cordel-btn" data-camp-next ${level >= unlocked ? 'disabled' : ''} aria-label="Próximo nível liberado">▶</button>
          </div>
          ${mapPreviewHtml(level, { compact: true })}
          <div class="camp-level-meta camp-selected-hero">${selectedHero.icon} Herói da partida: <strong>${selectedHero.name}</strong> · ${selectedHero.ability.icon} ${selectedHero.ability.name} · colocar por 🪙 ${selectedHero.deployCost} Réis</div>
          <div class="camp-actions">
            <button type="button" class="cordel-btn primary camp-start" data-camp-start aria-label="Jogar nível ${level}">▶ JOGAR · Nível ${level}</button>
            <button type="button" class="cordel-btn gold" data-camp-daily>📅 Desafio do Dia</button>
            <button type="button" class="cordel-btn gold" data-camp-coop>👥 Coop em Sala</button>
            <button type="button" class="cordel-btn" data-camp-levels>🗺️ Todos os níveis</button>
          </div>
        </section>

        ${functionsNav}

        <nav class="camp-nav" aria-label="Acampamento">
          <button type="button" class="cordel-btn camp-round-btn" data-camp-achievements><span class="camp-round-icon" aria-hidden="true">🏅</span><span>Conquistas</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-ranking><span class="camp-round-icon" aria-hidden="true">🏆</span><span>Ranking</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-account><span class="camp-round-icon" aria-hidden="true">👤</span><span>Conta</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-help><span class="camp-round-icon" aria-hidden="true">❓</span><span>Como jogar</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-photo><span class="camp-round-icon" aria-hidden="true">📸</span><span>Foto</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-settings aria-haspopup="dialog"><span class="camp-round-icon" aria-hidden="true">⚙️</span><span>Configurações</span></button>
          ${canInstallPwa() ? '<button type="button" class="cordel-btn camp-round-btn" data-camp-install><span class="camp-round-icon" aria-hidden="true">📲</span><span>Instalar app</span></button>' : ''}
        </nav>
      </div>
      ${panelOverlay}
    `;

    // Se o vídeo falhar, some e a cena CSS por baixo vira o banner.
    const bannerVideo = this.el.querySelector('.camp-banner-video');
    if (bannerVideo) {
      bannerVideo.muted = true;
      const hideVideo = () => bannerVideo.classList.add('video-failed');
      bannerVideo.addEventListener('error', hideVideo);
      bannerVideo.querySelector('source')?.addEventListener('error', hideVideo);
      bannerVideo.play?.().catch(() => {});
    }

    const on = (selector, fn) => this.el.querySelector(selector)?.addEventListener('click', fn);
    on('[data-camp-prev]', () => {
      this.selectedLevel = Math.max(1, level - 1);
      this.render();
    });
    on('[data-camp-next]', () => {
      this.selectedLevel = Math.min(unlocked, level + 1);
      this.render();
    });
    on('[data-camp-start]', () => this.callbacks.onStartLevel?.(level));
    on('[data-camp-daily]', () => this.callbacks.onStartDaily?.());
    on('[data-camp-coop]', () => this.callbacks.onOpenCoop?.());
    on('[data-camp-levels]', () => this.callbacks.onOpenLevels?.());
    on('[data-camp-shop]', () => this.callbacks.onOpenShop?.());
    on('[data-camp-achievements]', () => this.callbacks.onOpenAchievements?.());
    on('[data-camp-ranking]', () => this.callbacks.onOpenRanking?.());
    on('[data-camp-account]', () => this.callbacks.onOpenAccount?.());
    on('[data-camp-help]', () => this.callbacks.onOpenHelp?.());
    on('[data-camp-photo]', () => {
      this.photoMode = true;
      this.render();
      this.el.querySelector('[data-photo-share]')?.focus();
    });
    on('[data-photo-exit]', () => {
      this.photoMode = false;
      this.render();
    });
    on('[data-photo-share]', () => this.shareCampPhoto());
    on('[data-camp-settings]', () => this.callbacks.onOpenSettings?.());
    on('[data-camp-install]', async () => {
      await promptPwaInstall();
      this.render();
    });
    this.el.querySelectorAll('[data-select-hero]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (this.callbacks.onSelectHero?.(btn.dataset.selectHero)?.ok) this.render();
      })
    );
    this.el.querySelectorAll('[data-buy-character]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.callbacks.onBuyCharacter?.(btn.dataset.buyCharacter)?.ok) this.render();
      });
    });
    this.el.querySelectorAll('[data-unlock-kills]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.callbacks.onUnlockCharacterWithKills?.(btn.dataset.unlockKills)?.ok) this.render();
      });
    });
    on('[data-claim-daily]', () => {
      if (this.callbacks.onClaimDailyReward?.()) this.render();
    });
    this.el.querySelectorAll('[data-claim-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.callbacks.onClaimWeeklyMission?.(btn.dataset.claimMission)) this.render();
      });
    });
    this.el.querySelectorAll('[data-buy-talent]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (this.callbacks.onBuyTalent?.(btn.dataset.buyTalent)?.ok) this.render();
      })
    );
    this.el.querySelectorAll('[data-equip-cosmetic]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (this.callbacks.onEquipCosmetic?.(btn.dataset.equipCosmetic)?.ok) this.render();
      })
    );
    this.el.querySelectorAll('[data-camp-panel]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.openPanel = btn.dataset.campPanel;
        this._panelJustOpened = true;
        this.render();
      })
    );
    on('[data-camp-panel-close]', () => {
      this.openPanel = null;
      this.render();
    });
    const overlay = this.el.querySelector('[data-camp-panel-overlay]');
    overlay?.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.openPanel = null;
        this.render();
      }
    });
    if (this._panelJustOpened && this.openPanel) {
      this._panelJustOpened = false;
      this.el.querySelector('[data-camp-panel-close]')?.focus();
    }
  }

  /** Modo foto: gera imagem do acampamento com estatísticas e compartilha. */
  async shareCampPhoto() {
    const save = this.saveManager;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, 1350);
    sky.addColorStop(0, '#3ec2f0');
    sky.addColorStop(0.55, '#ffe9a8');
    sky.addColorStop(1, '#8fd14f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1080, 1350);
    try {
      const img = new Image();
      img.src = publicAssetUrl('/banner-cangaceiros-fogueira.jpg?v=2');
      await img.decode();
      const scale = Math.max(1080 / img.width, 620 / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (1080 - w) / 2, (620 - h) / 2, w, h);
    } catch {
      ctx.font = '180px serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔥', 540, 380);
    }
    ctx.fillStyle = 'rgba(255,248,226,0.96)';
    ctx.strokeStyle = '#241105';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(54, 660, 972, 600, 36);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#241105';
    ctx.textAlign = 'center';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('Lampião Defense', 540, 770);
    ctx.font = '800 42px system-ui, sans-serif';
    const lines = [
      `⭐ ${save.getTotalStars()}/360 estrelas · 🏅 ${save.getAchievements().unlockedCount} conquistas`,
      `🎖️ ${save.getCredits().toLocaleString('pt-BR')} créditos · 🏆 ${save.getWeeklyScore().toLocaleString('pt-BR')} pts na semana`,
      `🗺️ Nível liberado: ${save.getUnlockedLevel()}/120`,
      '🌵 Acampamento do bando',
      shareBaseUrl(),
    ];
    lines.forEach((line, i) => ctx.fillText(line, 540, 865 + i * 72));
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      this.callbacks.onShowToast?.('📸 Não consegui gerar a foto agora.');
      return;
    }
    const file = new File([blob], 'lampiao-defense-acampamento.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: 'Lampião Defense',
          text: '🌵 Meu acampamento no Lampião Defense!',
          files: [file],
        });
        return;
      }
      throw new Error('Compartilhar arquivo indisponível');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.callbacks.onShowToast?.('📸 Foto do acampamento baixada!');
    }
  }
}
