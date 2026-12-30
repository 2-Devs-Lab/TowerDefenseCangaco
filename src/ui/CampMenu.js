import { TOWER_LIST } from '../entities/Tower.js';
import { POWER_LIST, POWER_STOCK_CAP } from '../core/Powers.js';
import { generateLevelConfig, generateWavesForLevel } from '../campaign/index.js';
import { COSMETICS, TALENTS, cosmeticUnlocked } from '../core/Expansion.js';

/**
 * Acampamento (menu pré-nível): banner em vídeo dos cangaceiros em roda
 * de fogueira (loop mudo; cena CSS cartunesca é o fallback), título grande,
 * botão verde gigante JOGAR e botões redondos embaixo,
 * escolha de nível com prévia da horda, Armaria/upgrades, compra de
 * poderes com Créditos e o elenco de 10 personagens com liberação visível.
 * A batalha fica limpa: daqui sai só o botão de iniciar.
 */
export class CampMenu {
  constructor({ saveManager, callbacks }) {
    this.saveManager = saveManager;
    this.callbacks = callbacks;
    this.photoMode = false;
    this.el = document.getElementById('camp-menu');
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
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
    const retentionSection = `<section class="cordel-panel camp-section" aria-label="Recompensa diária e missões semanais">
          <h2>🎁 Retenção do bando</h2>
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
            .join('')}</div>
        </section>`;

    const powerCards = POWER_LIST.map((def) => {
      const stock = save.getPowerStock(def.id);
      const full = stock >= POWER_STOCK_CAP;
      const canBuy = !full && save.getCredits() >= def.creditCost;
      return `<div class="camp-power">
        <div class="camp-power-head"><span aria-hidden="true">${def.icon}</span> <b>${def.name}</b>
          <span class="camp-power-stock" aria-label="Estoque ${stock} de ${POWER_STOCK_CAP}">×${stock}</span></div>
        <p>${def.description}</p>
        <button type="button" class="cordel-btn ${canBuy ? 'gold' : ''}" data-buy-power="${def.id}"
          ${canBuy ? '' : 'disabled'} aria-label="Comprar ${def.name} por ${def.creditCost} créditos">
          ${full ? 'Estoque cheio' : `Comprar · 🎖️ ${def.creditCost}`}
        </button>
      </div>`;
    }).join('');

    const progression = save.getProgression();
    const talentCards = TALENTS.map((t) => {
      const owned = progression.talents.includes(t.id);
      const lockedByReq = t.requires && !progression.talents.includes(t.requires);
      const canBuy = !owned && !lockedByReq && save.getCredits() >= t.cost;
      return `<div class="camp-power"><div class="camp-power-head"><span>${t.icon}</span> <b>${t.name}</b><span class="camp-power-stock">${t.branch} ${t.tier}</span></div><p>${t.description}</p><button type="button" class="cordel-btn ${canBuy ? 'gold' : ''}" data-buy-talent="${t.id}" ${canBuy ? '' : 'disabled'}>${owned ? '✅ Aprendido' : lockedByReq ? '🔒 Requer anterior' : `Aprender · 🎖️ ${t.cost}`}</button></div>`;
    }).join('');
    const cosmeticCards = COSMETICS.map((c) => {
      const unlockedCosmetic = cosmeticUnlocked(c, save.data.achievements.unlocked);
      const equipped =
        progression.cosmetics.equippedHat === c.id || progression.cosmetics.equippedSkin === c.id;
      return `<div class="camp-power"><div class="camp-power-head"><span>${c.icon}</span> <b>${c.name}</b><span class="camp-power-stock">${c.kind === 'hat' ? 'Chapéu' : 'Skin'}</span></div><p>${unlockedCosmetic ? 'Liberado por conquista.' : '🔒 Vença a conquista correspondente para liberar.'}</p><button type="button" class="cordel-btn ${equipped ? 'primary' : unlockedCosmetic ? 'gold' : ''}" data-equip-cosmetic="${c.id}" ${unlockedCosmetic ? '' : 'disabled'}>${equipped ? '✅ Equipado' : 'Equipar no bando'}</button></div>`;
    }).join('');
    const progressionSection = `<section class="cordel-panel camp-section" aria-label="Talentos e coleção"><h2>🌳 Árvore de Talentos</h2><p class="camp-level-meta">Bônus permanentes comprados com Créditos. Cada ramo exige o talento anterior.</p><div class="camp-powers">${talentCards}</div><h2>🎩 Coleção de Chapéus e Skins</h2><p class="camp-level-meta">Liberados por conquistas e equipados em todo o bando.</p><div class="camp-powers">${cosmeticCards}</div></section>`;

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
          poster="/banner-cangaceiros-fogueira.jpg?v=2">
          <source src="/banner-cangaceiros-fogueira.mp4?v=2" type="video/mp4" />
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
          <div class="camp-actions">
            <button type="button" class="cordel-btn primary camp-start" data-camp-start aria-label="Jogar nível ${level}">▶ JOGAR · Nível ${level}</button>
            <button type="button" class="cordel-btn gold" data-camp-daily>📅 Desafio do Dia</button>
            <button type="button" class="cordel-btn gold" data-camp-coop>👥 Coop em Sala</button>
            <button type="button" class="cordel-btn" data-camp-levels>🗺️ Todos os níveis</button>
          </div>
        </section>

        ${retentionSection}
        ${progressionSection}

        <section class="cordel-panel camp-section" aria-label="Personagens do bando">
          <h2>🤠 Bando (${TOWER_LIST.filter((d) => save.isTowerUnlocked(d)).length}/${TOWER_LIST.length} liberados)</h2>
          <div class="camp-heroes">${heroChips}</div>
        </section>

        <section class="cordel-panel camp-section" aria-label="Poderes">
          <h2>🧨 Poderes (comprados com Créditos, usados na batalha)</h2>
          <div class="camp-powers">${powerCards}</div>
        </section>

        <nav class="camp-nav" aria-label="Acampamento">
          <button type="button" class="cordel-btn gold camp-round-btn" data-camp-shop><span class="camp-round-icon" aria-hidden="true">🏪</span><span>Armaria</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-achievements><span class="camp-round-icon" aria-hidden="true">🏅</span><span>Conquistas</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-ranking><span class="camp-round-icon" aria-hidden="true">🏆</span><span>Ranking</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-account><span class="camp-round-icon" aria-hidden="true">👤</span><span>Conta</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-help><span class="camp-round-icon" aria-hidden="true">❓</span><span>Como jogar</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-photo><span class="camp-round-icon" aria-hidden="true">📸</span><span>Foto</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-music aria-pressed="${save.data.settings.music !== false}"><span class="camp-round-icon" aria-hidden="true">🪗</span><span>Música</span></button>
          <button type="button" class="cordel-btn camp-round-btn" data-camp-mute aria-pressed="${save.data.settings.muted === true}"><span class="camp-round-icon" aria-hidden="true">${save.data.settings.muted ? '🔇' : '🔊'}</span><span>Som</span></button>
        </nav>
      </div>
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
    on('[data-camp-music]', () => {
      this.callbacks.onToggleMusic?.();
      this.render();
    });
    on('[data-camp-mute]', () => {
      this.callbacks.onToggleMute?.();
      this.render();
    });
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
    this.el.querySelectorAll('[data-buy-power]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.callbacks.onBuyPower?.(btn.dataset.buyPower)) this.render();
      });
    });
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
      img.src = '/banner-cangaceiros-fogueira.jpg?v=2';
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
      window.location.origin,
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
