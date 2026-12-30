import { GAME_PHASE } from '../core/GameState.js';
import { TOWER_LIST } from '../entities/Tower.js';
import { POWER_LIST } from '../core/Powers.js';
import { VIBRATION_PATTERNS, formatDuration, vibrate } from '../core/Polish.js';

/**
 * Controla a HUD superior, barra destacada de Chefe, controles de onda/velocidade,
 * toasts e modais de Vitória / Derrota / Boas-Vindas (TASK-07.2 e TASK-07.5).
 */
export class HudController {
  constructor({ gameState, eventBus, waveSystem, soundManager, saveManager, callbacks }) {
    this.gameState = gameState;
    this.eventBus = eventBus;
    this.waveSystem = waveSystem;
    this.soundManager = soundManager;
    this.saveManager = saveManager;
    this.callbacks = callbacks;

    this._el = {
      lives: document.getElementById('hud-lives'),
      damageFlash: document.getElementById('damage-flash'),
      reis: document.getElementById('hud-reis'),
      credits: document.getElementById('hud-credits'),
      level: document.getElementById('hud-level'),
      biome: document.getElementById('hud-biome'),
      wave: document.getElementById('hud-wave'),
      modifier: document.getElementById('hud-modifier'),
      btnNextWave: document.getElementById('btn-next-wave'),
      btnToggleMenus: document.getElementById('btn-toggle-menus'),
      gameRoot: document.getElementById('game-root'),
      chkAutoCall: document.getElementById('chk-autocall'),
      btnPause: document.getElementById('btn-pause'),
      btnRestart: document.getElementById('btn-restart'),
      btnLevels: document.getElementById('btn-levels'),
      btnShop: document.getElementById('btn-shop'),
      btnRanking: document.getElementById('btn-ranking'),
      btnAchievements: document.getElementById('btn-achievements'),
      btnAccount: document.getElementById('btn-account'),
      btnMute: document.getElementById('btn-mute'),
      btnMusic: document.getElementById('btn-music'),
      btnHelp: document.getElementById('btn-help'),
      btnResetCam: document.getElementById('btn-reset-cam'),
      speedBtns: [1, 2, 4].map((s) => ({
        speed: s,
        el: document.getElementById(`btn-speed-${s}`),
      })),
      bossWrap: document.getElementById('boss-bar-wrap'),
      bossName: document.getElementById('boss-name'),
      bossAbility: document.getElementById('boss-ability'),
      bossHpText: document.getElementById('boss-hp-text'),
      bossFill: document.getElementById('boss-fill'),
      bossShield: document.getElementById('boss-shield'),
      toasts: document.getElementById('toast-container'),
      resultModal: document.getElementById('result-modal'),
      resultTitle: document.getElementById('result-title'),
      resultStars: document.getElementById('result-stars'),
      resultDesc: document.getElementById('result-desc'),
      resultStats: document.getElementById('result-stats'),
      btnResultPrimary: document.getElementById('btn-result-primary'),
      btnResultShop: document.getElementById('btn-result-shop'),
      btnResultShare: document.getElementById('btn-result-share'),
      btnResultRetry: document.getElementById('btn-result-retry'),
      btnResultLevels: document.getElementById('btn-result-levels'),
      btnResultCamp: document.getElementById('btn-result-camp'),
      btnResultEndless: document.getElementById('btn-result-endless'),
      btnExitCamp: document.getElementById('btn-exit-camp'),
      btnSpeedCycle: document.getElementById('btn-speed-cycle'),
      btnPauseSide: document.getElementById('btn-pause-side'),
      powerBar: document.getElementById('power-bar'),
      coopLeaveModal: document.getElementById('coop-leave-modal'),
      btnCoopLeaveConfirm: document.getElementById('btn-coop-leave-confirm'),
      btnCoopLeaveCancel: document.getElementById('btn-coop-leave-cancel'),
    };
    this._coopLeaveConfirm = null;

    this._bindControls();
    this._bindEvents();
    this.syncAll();
  }

  _bindControls() {
    this._el.btnNextWave?.addEventListener('click', () => this.callbacks.onStartWave?.());
    this._el.btnToggleMenus?.addEventListener('click', () => this.toggleMenus());

    this._el.chkAutoCall?.addEventListener('change', (e) => {
      const val = Boolean(e.target.checked);
      this.gameState.setAutoCall(val);
      this.saveManager.updateSettings({ autoCall: val });
    });

    for (const btn of this._el.speedBtns) {
      btn.el?.addEventListener('click', () => {
        // No coop quem decide é o servidor da sala (vale para todos).
        if (this.callbacks.onSetSpeed) this.callbacks.onSetSpeed(btn.speed);
        else {
          this.gameState.setSpeed(btn.speed);
          this.saveManager.updateSettings({ defaultSpeed: btn.speed });
        }
      });
    }

    this._el.btnPause?.addEventListener('click', () => this._togglePause());
    this._el.btnCoopLeaveConfirm?.addEventListener('click', () => {
      const confirm = this._coopLeaveConfirm;
      this.hideCoopLeaveConfirm();
      confirm?.();
    });
    this._el.btnCoopLeaveCancel?.addEventListener('click', () => this.hideCoopLeaveConfirm());
    this._el.btnRestart?.addEventListener('click', () => this.callbacks.onRestartLevel?.());
    this._el.btnLevels?.addEventListener('click', () => this.callbacks.onOpenLevels?.());
    this._el.btnShop?.addEventListener('click', () => this.callbacks.onOpenShop?.());
    this._el.btnRanking?.addEventListener('click', () => this.callbacks.onOpenRanking?.());
    this._el.btnAchievements?.addEventListener('click', () =>
      this.callbacks.onOpenAchievements?.()
    );
    this._el.btnAccount?.addEventListener('click', () => this.callbacks.onOpenAccount?.());
    this._el.btnResetCam?.addEventListener('click', () => this.callbacks.onResetCamera?.());
    this._el.btnHelp?.addEventListener('click', () => this.callbacks.onOpenHelp?.());

    this._el.btnMute?.addEventListener('click', () => {
      const muted = this.soundManager.toggleMute();
      this.saveManager.updateSettings({ muted });
      this._updateMuteBtn();
    });

    this._el.btnMusic?.addEventListener('click', () => {
      const music = this.soundManager.toggleMusic();
      this.saveManager.updateSettings({ music });
      this._updateMusicBtn();
      this.showToast(music ? '🪗 Música de cangaço ligada' : '🔇 Música desligada');
    });

    this._el.btnResultShare?.addEventListener('click', () => {
      // Vitória de qualquer modo compartilha em cordel; derrota do
      // desafio mantém o texto próprio do Desafio do Dia.
      if (this._lastVictory) this.callbacks.onShareVictory?.(this._lastVictory);
      else this.callbacks.onShareDaily?.(this.dailyContext?.date);
    });

    this._el.btnResultShop?.addEventListener('click', () => {
      this.hideResultModal();
      this.callbacks.onOpenShop?.();
    });

    this._el.btnResultRetry?.addEventListener('click', () => {
      this.hideResultModal();
      this.callbacks.onRestartLevel?.();
    });

    this._el.btnResultLevels?.addEventListener('click', () => {
      this.hideResultModal();
      this.callbacks.onOpenLevels?.();
    });

    this._el.btnResultCamp?.addEventListener('click', () => {
      this.hideResultModal();
      this.callbacks.onExitToCamp?.();
    });
    this._el.btnResultEndless?.addEventListener('click', () => {
      this.hideResultModal();
      this.callbacks.onStartEndless?.();
    });
    this._el.btnExitCamp?.addEventListener('click', () => this.callbacks.onExitToCamp?.());
    this._el.btnSpeedCycle?.addEventListener('click', () => {
      const next = this.gameState.speed === 1 ? 2 : this.gameState.speed === 2 ? 4 : 1;
      if (this.callbacks.onSetSpeed) this.callbacks.onSetSpeed(next);
      else {
        this.gameState.setSpeed(next);
        this.saveManager.updateSettings({ defaultSpeed: next });
      }
    });
    this._el.btnPauseSide?.addEventListener('click', () => this._togglePause());
    this._renderPowerBar();
  }

  _togglePause() {
    // No coop a pausa é global via servidor; solo pausa local.
    if (this.callbacks.onTogglePause) this.callbacks.onTogglePause();
    else this.gameState.togglePause();
  }

  /** Confirmação de saída da sala coop: cancelar não tem efeito algum. */
  showCoopLeaveConfirm(onConfirm) {
    this._coopLeaveConfirm = onConfirm;
    this._el.coopLeaveModal?.classList.remove('hidden');
    this._el.btnCoopLeaveCancel?.focus();
  }

  hideCoopLeaveConfirm() {
    this._coopLeaveConfirm = null;
    this._el.coopLeaveModal?.classList.add('hidden');
  }

  _bindEvents() {
    this.eventBus.on('state:reis', () => this._updateStats());
    this.eventBus.on('state:lives', () => this._updateStats());
    this.eventBus.on('state:wave', () => this._updateStats());
    this.eventBus.on('state:speed', () => this._updateSpeedBtns());
    this.eventBus.on('state:phase', ({ phase }) => {
      this._updatePauseBtn();
      if (phase === GAME_PHASE.DEFEAT) {
        this.soundManager.playDefeat();
        this._showDefeatModal();
      }
    });
    this.eventBus.on('wave:completed', ({ wave, bonus }) => {
      this.showToast(`Onda ${wave} vencida! +${bonus} Réis`);
      // Onda vencida: sai da tensão do chefe e o baião volta a
      // respirar na trilha de batalha até a próxima horda.
      this.soundManager.setMusicScene('battle', { intensity: 0.55 });
    });
    this.eventBus.on('boss:ability', ({ bossName, abilityName }) => {
      this.soundManager.playBossAbility();
      this.showToast(`⚡ ${bossName} usou ${abilityName}!`, 'boss');
    });
    this.eventBus.on('ui:toast', ({ message, type }) => {
      this.showToast(message, type);
    });
    this.eventBus.on('level:victoryProcessed', (payload) => {
      this._updateStats();
      this._showVictoryModal(payload);
    });
  }

  setAuthUser(user) {
    if (!this._el.btnAccount) return;
    this._el.btnAccount.textContent = user ? `🤠 ${user.username}` : '👤 Entrar';
    this._el.btnAccount.classList.toggle('active', Boolean(user));
  }

  setLevelMeta(levelConfig) {
    this.levelConfig = levelConfig;
    this.dailyContext = levelConfig.dailyDate
      ? { date: levelConfig.dailyDate, label: levelConfig.dailyLabel }
      : null;
    if (this._el.level) {
      this._el.level.textContent = levelConfig.dailyDate
        ? `📅 Desafio ${levelConfig.dailyLabel} · ${levelConfig.title}`
        : `Nível ${levelConfig.level}/100 · ${levelConfig.title}`;
    }
    if (this._el.biome) {
      this._el.biome.textContent = levelConfig.biome.name;
    }
    if (this._el.modifier) {
      if (levelConfig.modifier) {
        this._el.modifier.style.display = 'inline-flex';
        this._el.modifier.style.background = levelConfig.modifier.badgeColor;
        this._el.modifier.textContent = `${levelConfig.modifier.icon} ${levelConfig.modifier.shortLabel}`;
        this._el.modifier.title = levelConfig.modifier.description;
      } else {
        this._el.modifier.style.display = 'none';
      }
    }
    this.hideResultModal();
    this.syncAll();
  }

  syncAll() {
    this._updateStats();
    this._updateSpeedBtns();
    this._updatePauseBtn();
    this._updateMuteBtn();
    this._updateMusicBtn();
    this._applyMenusHidden(Boolean(this.saveManager.data.settings.menusHidden));
    this._renderPowerBar();
    if (this._el.chkAutoCall) {
      this._el.chkAutoCall.checked = this.gameState.autoCall;
    }
  }

  /**
   * Modo limpo: esconde menus/painéis (topo, desafio, dica de câmera,
   * tutorial e Auto-Call) deixando permanentes o painel de personagens, o botão
   * de onda e este botão. Barra de chefe, toasts e o painel da torre
   * clicado continuam, pois são retorno/contexto do combate.
   */
  toggleMenus() {
    const hidden = !this._el.gameRoot?.classList.contains('menus-hidden');
    this._applyMenusHidden(hidden);
    this.saveManager.updateSettings({ menusHidden: hidden });
    return hidden;
  }

  _applyMenusHidden(hidden) {
    this._el.gameRoot?.classList.toggle('menus-hidden', hidden);
    // Mobile: mapa amplia um pouco no modo limpo e volta ao mostrar.
    this.callbacks.onMenusHiddenChanged?.(hidden);
    if (!this._el.btnToggleMenus) return;
    this._el.btnToggleMenus.textContent = hidden ? '👁 Mostrar menus' : '🙈 Esconder menus';
    this._el.btnToggleMenus.setAttribute('aria-pressed', String(hidden));
    this._el.btnToggleMenus.setAttribute(
      'aria-label',
      hidden
        ? 'Mostrar menus escondidos'
        : 'Esconder menus, deixando só os personagens e o botão de onda'
    );
  }

  _pulse(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    // Reinicia a animação mesmo em pulsos seguidos.
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 380);
  }

  _updateStats() {
    // Juice (issue #95): chip pula ao ganhar réis; vida perdida pulsa
    // em vermelho e acende a vinheta de dano.
    if (this._lastReis !== undefined && this.gameState.reis > this._lastReis) {
      this._pulse(this._el.reis, 'pop-gain');
    }
    if (this._lastLives !== undefined && this.gameState.lives < this._lastLives) {
      this._pulse(this._el.lives, 'pop-hurt');
      this._pulse(this._el.damageFlash, 'on');
      vibrate(VIBRATION_PATTERNS.lifeLost);
    }
    this._lastReis = this.gameState.reis;
    this._lastLives = this.gameState.lives;
    if (this._el.lives) {
      this._el.lives.textContent = `❤️ ${this.gameState.lives}/${this.gameState.maxLives}`;
    }
    if (this._el.reis) {
      this._el.reis.textContent = `🪙 ${Number(this.gameState.reis).toLocaleString('pt-BR')} Réis`;
    }
    if (this._el.credits) {
      this._el.credits.textContent = `🎖️ ${this.saveManager.getCredits().toLocaleString('pt-BR')} Cr.`;
    }
    if (this._el.wave) {
      this._el.wave.textContent =
        this.gameState.wave > 10
          ? `♾️ Sem limites · onda ${this.gameState.wave - 10}`
          : `🌊 Onda ${this.gameState.wave}/${this.gameState.totalWaves}`;
    }
  }

  _updateSpeedBtns() {
    for (const btn of this._el.speedBtns) {
      btn.el?.classList.toggle('active', btn.speed === this.gameState.speed);
    }
    if (this._el.btnSpeedCycle) {
      this._el.btnSpeedCycle.textContent = `⏩ ${this.gameState.speed}x`;
      this._el.btnSpeedCycle.classList.toggle('active', this.gameState.speed > 1);
    }
  }

  /**
   * Barra de poderes em estoque na lateral da batalha (issue #86).
   * `cooldowns` é {powerId: segundosRestantes}; `targetingId` marca o
   * poder mirado aguardando toque no mapa. Modo Livre: estoque infinito.
   */
  renderPowerBar(cooldowns = {}, targetingId = null) {
    this._powerCooldowns = cooldowns;
    this._powerTargetingId = targetingId;
    this._renderPowerBar();
  }

  _renderPowerBar() {
    if (!this._el.powerBar) return;
    const freePlay = this.saveManager.data.settings.freePlayUnlocked;
    const cooldowns = this._powerCooldowns || {};
    this._el.powerBar.innerHTML = '';
    for (const def of POWER_LIST) {
      const stock = freePlay ? '∞' : this.saveManager.getPowerStock(def.id);
      const cd = Math.ceil(cooldowns[def.id] || 0);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cordel-btn power-btn${cd > 0 ? ' cooldown' : ''}${this._powerTargetingId === def.id ? ' targeting' : ''}`;
      btn.disabled = (!freePlay && stock <= 0) || cd > 0;
      btn.title = `${def.name} — ${def.description}${def.needsTarget ? ' Toque no mapa para mirar.' : ''}`;
      btn.setAttribute(
        'aria-label',
        `${def.name}, estoque ${stock}${cd > 0 ? `, recarregando ${cd} segundos` : ''}`
      );
      btn.innerHTML = `<span aria-hidden="true">${def.icon}</span><small>${cd > 0 ? `${cd}s` : `×${stock}`}</small>`;
      btn.addEventListener('click', () => this.callbacks.onUsePower?.(def.id));
      this._el.powerBar.appendChild(btn);
    }
  }

  _updatePauseBtn() {
    const paused = this.gameState.isPaused;
    if (this._el.btnPause) {
      this._el.btnPause.textContent = paused ? '▶ Retomar' : '⏸ Pausar';
      this._el.btnPause.classList.toggle('danger', paused);
    }
    if (this._el.btnPauseSide) {
      this._el.btnPauseSide.textContent = paused ? '▶' : '⏸';
      this._el.btnPauseSide.classList.toggle('danger', paused);
      this._el.btnPauseSide.setAttribute(
        'aria-label',
        paused ? 'Retomar batalha' : 'Pausar batalha'
      );
    }
  }

  _updateMuteBtn() {
    if (!this._el.btnMute) return;
    this._el.btnMute.textContent = this.soundManager.muted ? '🔇' : '🔊';
    this._el.btnMute.title = this.soundManager.muted ? 'Ativar som' : 'Silenciar';
  }

  _updateMusicBtn() {
    if (!this._el.btnMusic) return;
    const on = this.soundManager.musicEnabled;
    this._el.btnMusic.textContent = on ? '🪗' : '🚫';
    this._el.btnMusic.setAttribute('aria-pressed', String(on));
    this._el.btnMusic.title = on ? 'Desligar a música de cangaço' : 'Ligar a música de cangaço';
  }

  /**
   * Atualiza botão da próxima onda (com contagem de auto-call) e barra do Chefe em campo.
   */
  updateRealtime() {
    if (this._el.btnNextWave) {
      const canCall = this.waveSystem.canStartNextWave();
      this._el.btnNextWave.disabled = !canCall;
      const nextWaveNum = this.waveSystem.currentWaveIndex + 2;
      if (!this.waveSystem.hasNextWave()) {
        this._el.btnNextWave.textContent = 'Última Onda';
      } else if (this.waveSystem.autoCallTimer > 0.1) {
        this._el.btnNextWave.textContent = `▶ Onda ${nextWaveNum} (${Math.ceil(this.waveSystem.autoCallTimer)}s)`;
      } else if (this.waveSystem.endless) {
        this._el.btnNextWave.textContent = `▶ Sem limites ${nextWaveNum - 10}${(nextWaveNum - 10) % 5 === 0 ? ' 💀' : ''}`;
      } else if (this.waveSystem.currentWaveIndex < 0) {
        this._el.btnNextWave.textContent = '▶ Iniciar Onda 1';
      } else {
        this._el.btnNextWave.textContent = `▶ Onda ${nextWaveNum}${nextWaveNum === 5 || nextWaveNum === 10 ? ' 💀' : ''}`;
      }
    }

    const boss = this.waveSystem.getActiveBoss();
    if (!this._el.bossWrap) return;
    if (!boss) {
      this._el.bossWrap.classList.add('hidden');
      return;
    }

    this._el.bossWrap.classList.remove('hidden');
    if (this._el.bossName) this._el.bossName.textContent = `💀 ${boss.name}`;
    if (this._el.bossAbility) {
      this._el.bossAbility.textContent = boss.ability ? `${boss.ability.name}` : 'Chefe de Bando';
    }
    if (this._el.bossHpText) {
      const shieldTxt = boss.shieldHp > 0 ? ` (+${Math.round(boss.shieldHp)} Escudo)` : '';
      this._el.bossHpText.textContent = `${Math.round(boss.hp)} / ${boss.maxHp}${shieldTxt}`;
    }
    const hpPct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    if (this._el.bossFill) this._el.bossFill.style.width = `${hpPct}%`;

    const shieldPct = boss.shieldHp > 0 ? Math.min(100, (boss.shieldHp / boss.maxHp) * 100) : 0;
    if (this._el.bossShield) this._el.bossShield.style.width = `${shieldPct}%`;
  }

  showAchievementToasts(achievements = []) {
    for (const item of achievements) {
      const tower = TOWER_LIST.find((def) => def.unlockAchievementId === item.id);
      this.showToast(
        tower
          ? `🏅 ${item.title}! Novo personagem liberado: ${tower.icon} ${tower.name}!`
          : `🏅 Conquista desbloqueada: ${item.icon} ${item.title}!`,
        'achievement'
      );
    }
  }

  showToast(message, type = 'normal') {
    if (!this._el.toasts) return;
    const div = document.createElement('div');
    div.className = `toast-msg ${type === 'boss' ? 'boss' : type === 'achievement' ? 'achievement' : ''}`;
    div.textContent = message;
    this._el.toasts.appendChild(div);
    setTimeout(() => div.remove(), 3100);
  }

  _showVictoryModal(payload) {
    const {
      level,
      stars,
      creditsEarned = 0,
      kills = 0,
      bossKills = 0,
      durationSec = 0,
      livesRemaining,
      maxLives,
      daily,
      coop,
    } = payload;
    if (!this._el.resultModal) return;
    this._lastVictory = { ...payload, bossKills, durationSec };
    vibrate(VIBRATION_PATTERNS.victory);
    if (this._el.btnResultShare) {
      this._el.btnResultShare.style.display = 'inline-flex';
      this._el.btnResultShare.textContent = '📣 Compartilhar em cordel';
    }
    if (this._el.btnResultEndless) {
      this._el.btnResultEndless.style.display = daily ? 'none' : 'inline-flex';
      if (coop) this._el.btnResultEndless.textContent = '♾️ Sem limites coop: continuar juntos';
    }
    if (coop) {
      this._el.resultTitle.textContent = `🏆 Vitória coop no Nível ${level}!`;
      this._el.resultStars.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      this._el.resultDesc.textContent = `O bando de ${coop.players} defendeu a vila com metade das vidas! (+🎖️ ${creditsEarned} Créditos para cada um)`;
      this._el.resultStats.innerHTML = `
        <div>❤️ Vida restante: <b>${livesRemaining}/${maxLives}</b></div>
        <div>💀 Inimigos abatidos: <b>${kills}</b></div>
        <div>👑 Chefes derrubados: <b>${bossKills}</b></div>
        <div>⏱️ Tempo de peleja: <b>${formatDuration(durationSec)}</b></div>
        <div>👥 Sala: <b>${coop.code}</b> · ${coop.players} jogadores</div>
        <div>🎖️ Créditos ganhos: <b>+${creditsEarned}</b> (Total: ${this.saveManager.getCredits()})</div>
        <div>🏆 Pontos da semana: <b>${this.saveManager.getWeeklyScore().toLocaleString('pt-BR')}</b></div>
      `;
      this._el.btnResultPrimary.style.display = 'none';
      this._el.resultModal.classList.remove('hidden');
      return;
    }
    if (daily) {
      this._el.resultTitle.textContent = `🏆 Desafio vencido! (${daily.label})`;
      this._el.resultStars.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      this._el.resultDesc.textContent =
        'Mesmo bando pra todo mundo, e a sua volante aguentou o rojão. Compartilha o feito!';
      this._el.resultStats.innerHTML = `
        <div>❤️ Vida restante: <b>${livesRemaining}/${maxLives}</b></div>
        <div>💀 Inimigos abatidos: <b>${kills}</b></div>
        <div>👑 Chefes derrubados: <b>${bossKills}</b></div>
        <div>⏱️ Tempo de peleja: <b>${formatDuration(durationSec)}</b></div>
        <div>📅 Desafio: <b>${daily.label}</b> · nível equivalente ${level}</div>
        <div>🏆 Pontos da semana: <b>${this.saveManager.getWeeklyScore().toLocaleString('pt-BR')}</b></div>
      `;
      this._el.btnResultPrimary.style.display = 'inline-flex';
      this._el.btnResultPrimary.textContent = '↩ Voltar à campanha';
      this._el.btnResultPrimary.onclick = () => {
        this.hideResultModal();
        this.callbacks.onExitDaily?.();
      };
      this._el.resultModal.classList.remove('hidden');
      return;
    }
    this._el.resultTitle.textContent =
      level === 100 ? '🏆 Sertão Salvo! (Nível 100)' : `Vitória no Nível ${level}!`;
    this._el.resultStars.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
    this._el.resultDesc.textContent =
      level === 100
        ? `Você defendeu o sertão contra todas as 1.000 ondas! (+🎖️ ${creditsEarned} Créditos)`
        : `A vila e o poço resistiram ao bando! (+🎖️ ${creditsEarned} Créditos para a Armaria)`;
    this._el.resultStats.innerHTML = `
      <div>🌊 Ondas vencidas: <b>10/10</b></div>
      <div>❤️ Vida restante: <b>${livesRemaining}/${maxLives}</b></div>
      <div>💀 Inimigos abatidos: <b>${kills}</b></div>
      <div>👑 Chefes derrubados: <b>${bossKills}</b></div>
      <div>⏱️ Tempo de peleja: <b>${formatDuration(durationSec)}</b></div>
      <div>🎖️ Créditos ganhos: <b>+${creditsEarned}</b> (Total: ${this.saveManager.getCredits()})</div>
      <div>⭐ Estrelas totais: <b>${this.saveManager.getTotalStars()}/300</b></div>
      <div>🏆 Pontos da semana: <b>${this.saveManager.getWeeklyScore().toLocaleString('pt-BR')}</b></div>
    `;

    if (level < 100) {
      this._el.btnResultPrimary.style.display = 'inline-flex';
      this._el.btnResultPrimary.textContent = `▶ Próximo Nível (${level + 1})`;
      this._el.btnResultPrimary.onclick = () => {
        this.hideResultModal();
        (this.callbacks.onNextLevelCamp || this.callbacks.onLoadLevel)?.(level + 1);
      };
    } else {
      this._el.btnResultPrimary.style.display = 'none';
    }

    this._el.resultModal.classList.remove('hidden');
  }

  _showDefeatModal() {
    if (!this._el.resultModal) return;
    this._lastVictory = null;
    if (this._el.btnResultEndless) this._el.btnResultEndless.style.display = 'none';
    const daily = this.dailyContext;
    const coop = this.coopContext;
    const endless = coop ? null : this.callbacks.getEndlessSummary?.();
    if (this._el.btnResultShare) {
      this._el.btnResultShare.style.display = daily ? 'inline-flex' : 'none';
    }
    this._el.resultTitle.textContent = coop
      ? coop.endless
        ? '♾️ Fim do sem limites coop'
        : '💀 Derrota coop'
      : endless
        ? '♾️ Fim da corrida sem limites'
        : daily
          ? `Derrota no Desafio (${daily.label})`
          : 'Derrota na Trincheira';
    this._el.resultStars.textContent = '☆☆☆';
    this._el.resultDesc.textContent = coop
      ? coop.endless
        ? `A horda infinita venceu o bando na onda sem limites ${coop.endlessWaves + 1}. Sobreviveram ${coop.endlessWaves} ondas juntos!`
        : `O bando alcançou o poço na Onda ${this.gameState.wave}/10. Com metade das vidas, cada vazamento dói o dobro — ajustem a defesa e tentem de novo!`
      : endless
        ? `A horda infinita venceu na onda sem limites ${endless.wavesSurvived + 1}. ${endless.isNewRecord ? '🏆 Novo recorde!' : `Recorde: ${endless.record.bestWaves} ondas.`}`
        : daily
          ? `O bando alcançou o poço na Onda ${this.gameState.wave}/${this.gameState.totalWaves}. O desafio de hoje continua aberto: tenta de novo ou compartilha a queda!`
          : `O bando alcançou o poço na Onda ${this.gameState.wave}/${this.gameState.totalWaves}. Ajuste sua estratégia de personagens!`;
    this._el.resultStats.innerHTML = coop
      ? `
      <div>👥 Sala: <b>${coop.code}</b> · ${coop.players} jogadores</div>
      <div>🌊 ${coop.endless ? `Ondas sem limites sobrevividas: <b>${coop.endlessWaves}</b>` : `Onda alcançada: <b>${this.gameState.wave}/10</b>`}</div>
    `
      : endless
        ? `
      <div>♾️ Ondas sem limites sobrevividas: <b>${endless.wavesSurvived}</b></div>
      <div>🏆 Recorde: <b>${endless.record.bestWaves} ondas</b>${endless.record.bestLevel ? ` (nível ${endless.record.bestLevel})` : ''}</div>
      <div>🎖️ Créditos da corrida: <b>+${endless.creditsAwarded}</b></div>
    `
        : daily
          ? `
      <div>📅 Desafio: <b>${daily.label}</b></div>
      <div>🌊 Onda alcançada: <b>${this.gameState.wave}/10</b></div>
    `
          : `
      <div>📍 Nível: <b>${this.gameState.level}/100</b></div>
      <div>🌊 Onda alcançada: <b>${this.gameState.wave}/10</b></div>
    `;
    if (daily && !coop) {
      this._el.btnResultPrimary.style.display = 'inline-flex';
      this._el.btnResultPrimary.textContent = '↩ Voltar à campanha';
      this._el.btnResultPrimary.onclick = () => {
        this.hideResultModal();
        this.callbacks.onExitDaily?.();
      };
    } else {
      this._el.btnResultPrimary.style.display = 'none';
    }
    this._el.resultModal.classList.remove('hidden');
  }

  hideResultModal() {
    this._el.resultModal?.classList.add('hidden');
  }
}
