/**
 * Modais de Conta (Login / Cadastro / Perfil + Histórico de Partidas)
 * e Ranking Global conectados ao PostgreSQL via ApiClient (TASK-11.4).
 */
export class AuthRankingModal {
  constructor({ apiClient, saveManager, onAuthChanged }) {
    this.apiClient = apiClient;
    this.saveManager = saveManager;
    this.onAuthChanged = onAuthChanged;

    this.authMode = 'login'; // 'login' | 'register'

    this.accountBackdrop = document.getElementById('account-modal');
    this.accountBody = document.getElementById('account-body');
    this.btnCloseAccount = document.getElementById('btn-close-account');

    this.rankingBackdrop = document.getElementById('ranking-modal');
    this.rankingBody = document.getElementById('ranking-body');
    this.btnCloseRanking = document.getElementById('btn-close-ranking');

    this.btnCloseAccount?.addEventListener('click', () => this.closeAll());
    this.btnCloseRanking?.addEventListener('click', () => this.closeAll());
    this.accountBackdrop?.addEventListener('click', (e) => {
      if (e.target === this.accountBackdrop) this.closeAll();
    });
    this.rankingBackdrop?.addEventListener('click', (e) => {
      if (e.target === this.rankingBackdrop) this.closeAll();
    });
  }

  closeAll() {
    this.accountBackdrop?.classList.add('hidden');
    this.rankingBackdrop?.classList.add('hidden');
  }

  async openAccount() {
    this.closeAll();
    this.accountBackdrop?.classList.remove('hidden');
    await this._renderAccount();
  }

  async openRanking() {
    this.closeAll();
    this.rankingBackdrop?.classList.remove('hidden');
    if (this.rankingBody) {
      this.rankingBody.innerHTML = `<div class="muted-note">Carregando classificação do sertão...</div>`;
    }
    const [res, weeklyRes] = await Promise.all([
      this.apiClient.getRanking(),
      this.apiClient.getWeeklyRanking(),
    ]);
    if (!this.rankingBody) return;

    const medals = ['🥇', '🥈', '🥉'];
    const weeklyList = weeklyRes.ok ? weeklyRes.data.ranking || [] : [];
    const weeklyMe = weeklyRes.ok ? weeklyRes.data.me : null;
    const localWeeklyScore = this.saveManager.getWeeklyScore?.() || 0;
    const weekLabel =
      weeklyRes.ok && weeklyRes.data.weekKey
        ? `Semana de ${weeklyRes.data.weekKey.split('-').reverse().join('/')}`
        : 'Semana atual';
    const weeklyRows = weeklyList
      .map((row) => {
        const rankNum = Number(row.rank);
        const isMe = this.apiClient.user && Number(row.user_id) === Number(this.apiClient.user.id);
        const badge = rankNum <= 3 ? medals[rankNum - 1] : `#${rankNum}`;
        return `<tr class="${isMe ? 'me-row' : ''}"><td><b>${badge}</b></td><td><b>${this._escape(row.username)}</b>${isMe ? ' (Você)' : ''}</td><td><b>${Number(row.weekly_score ?? 0).toLocaleString('pt-BR')}</b></td></tr>`;
      })
      .join('');
    const weeklySummary = weeklyMe
      ? `<div class="my-rank-banner">Sua semana: <b>#${weeklyMe.rank}</b> · <b>${Number(weeklyMe.weekly_score ?? 0).toLocaleString('pt-BR')}</b> pontos</div>`
      : this.apiClient.user
        ? `<div class="my-rank-banner">Você ainda não pontuou nesta semana${localWeeklyScore ? ` no servidor (neste aparelho: <b>${localWeeklyScore.toLocaleString('pt-BR')}</b> pontos; sincronize jogando logado)` : ''}. Vença um nível para entrar!</div>`
        : `<div class="my-rank-banner">Entre ou crie uma conta para aparecer no ranking semanal${localWeeklyScore ? ` (neste aparelho: <b>${localWeeklyScore.toLocaleString('pt-BR')}</b> pontos)` : ''}!</div>`;
    const weeklyHtml = `<h3>🏆 Ranking semanal</h3>
      <div class="muted-note">${weekLabel} · zera toda segunda-feira. Pontos por vitórias, abates, chefes, poderes e desafio do dia.</div>
      ${weeklySummary}
      ${
        !weeklyRes.ok
          ? `<div class="alert-box"><b>Ranking semanal indisponível no momento</b><br>${this._escape(weeklyRes.data?.error || 'Não foi possível carregar os pontos da semana. Tente de novo em instantes.')}</div>`
          : weeklyRows
            ? `<div class="table-scroll"><table class="cordel-table"><thead><tr><th>Pos.</th><th>Comandante</th><th>Pontos da semana</th></tr></thead><tbody>${weeklyRows}</tbody></table></div>`
            : '<div class="muted-note">Ninguém pontuou nesta semana ainda. Vença um nível e inaugure o ranking semanal!</div>'
      }
      <h3>🌎 Ranking global</h3>`;

    if (!res.ok) {
      this.rankingBody.innerHTML = `${weeklyHtml}
        <div class="alert-box">
          <b>Ranking Global indisponível no momento</b><br>
          ${this._escape(res.data?.error || 'Conecte o servidor ao banco PostgreSQL (DATABASE_URL) para ativar o ranking online.')}
        </div>`;
      return;
    }

    const list = res.data.ranking || [];
    const me = res.data.me;
    if (list.length === 0) {
      this.rankingBody.innerHTML = `${weeklyHtml}<div class="muted-note">Nenhum comandante registrado ainda no ranking global. Crie sua conta e inaugure!</div>`;
      return;
    }

    const rowsHtml = list
      .map((row) => {
        const rankNum = Number(row.rank);
        const isMe = this.apiClient.user && Number(row.user_id) === Number(this.apiClient.user.id);
        const badge = rankNum <= 3 ? medals[rankNum - 1] : `#${rankNum}`;
        return `
          <tr class="${isMe ? 'me-row' : ''}">
            <td><b>${badge}</b></td>
            <td><b>${this._escape(row.username)}</b>${isMe ? ' (Você)' : ''}</td>
            <td title="Nível máximo ${row.unlocked_level}/120">${row.levels_completed ?? 0} · Nv.${row.unlocked_level}</td>
            <td>⭐ ${row.total_stars}/300</td>
            <td>🏅 ${row.achievements_count ?? 0}/29</td>
            <td><b>${Number(row.ranking_score ?? 0).toLocaleString('pt-BR')}</b></td>
          </tr>
        `;
      })
      .join('');

    const mySummary = me
      ? `<div class="my-rank-banner">Sua posição atual: <b>#${me.rank}</b> · <b>${me.levels_completed ?? 0}</b> fases · ⭐ <b>${me.total_stars}/300</b> · 🏅 <b>${me.achievements_count ?? 0}/29</b> conquistas · <b>${Number(me.ranking_score ?? 0).toLocaleString('pt-BR')}</b> pontos</div>`
      : !this.apiClient.user
        ? `<div class="my-rank-banner">Entre ou crie uma conta para aparecer no Ranking Global!</div>`
        : '';

    this.rankingBody.innerHTML = `
      ${weeklyHtml}
      ${mySummary}
      <div class="muted-note">Pontos = nível × 40 + estrelas × 10 + conquistas × 30 + fases × 5. Com a dificuldade nova, fechar fase com 3 estrelas e caçar conquistas pesa de verdade.</div>
      <div class="table-scroll">
        <table class="cordel-table">
          <thead>
            <tr>
              <th>Pos.</th>
              <th>Comandante</th>
              <th>Fases</th>
              <th>⭐</th>
              <th>🏅</th>
              <th>Pontos</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  async _renderAccount(errorMsg = '') {
    if (!this.accountBody) return;
    const user = this.apiClient.user;

    if (!user) {
      const localMatches = this.saveManager.data.recentMatches || [];
      this.accountBody.innerHTML = `
        <div class="auth-tabs">
          <button type="button" class="cordel-btn ${this.authMode === 'login' ? 'active' : ''}" id="tab-login">Entrar</button>
          <button type="button" class="cordel-btn ${this.authMode === 'register' ? 'active' : ''}" id="tab-register">Criar Conta</button>
        </div>
        ${errorMsg ? `<div class="alert-box">${this._escape(errorMsg)}</div>` : ''}
        <form id="auth-form" class="auth-form">
          ${
            this.authMode === 'register'
              ? `
            <label>Nome de Comandante (usuário)
              <input type="text" name="username" required minlength="3" maxlength="24" placeholder="ex: capitao_sertanejo" />
            </label>
            <label>E-mail
              <input type="email" name="email" required placeholder="voce@email.com" />
            </label>
          `
              : `
            <label>Usuário ou E-mail
              <input type="text" name="identifier" required placeholder="seu usuário ou e-mail" />
            </label>
          `
          }
          <label>Senha
            <input type="password" name="password" required minlength="6" placeholder="mínimo 6 caracteres" />
          </label>
          <button type="submit" class="cordel-btn primary" style="margin-top:4px;">
            ${this.authMode === 'register' ? 'Criar Conta e Salvar Progresso no PostgreSQL' : 'Entrar na Conta'}
          </button>
          <div class="muted-note">
            Seu progresso local atual (Nível ${this.saveManager.data.unlockedLevel}, ⭐ ${this.saveManager.getTotalStars()}, 🎖️ ${this.saveManager.getCredits()} Créditos) será preservado ao cadastrar.
          </div>
        </form>
        ${this._renderHistorySection(localMatches, 'Histórico Local (Visitante)')}
      `;

      this.accountBody.querySelector('#tab-login')?.addEventListener('click', () => {
        this.authMode = 'login';
        this._renderAccount();
      });
      this.accountBody.querySelector('#tab-register')?.addEventListener('click', () => {
        this.authMode = 'register';
        this._renderAccount();
      });

      this.accountBody.querySelector('#auth-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        let res;
        if (this.authMode === 'register') {
          res = await this.apiClient.register({
            username: fd.get('username'),
            email: fd.get('email'),
            password: fd.get('password'),
            initialProgress: this.saveManager.exportForCloud(),
          });
        } else {
          res = await this.apiClient.login({
            identifier: fd.get('identifier'),
            password: fd.get('password'),
          });
        }

        if (!res.ok) {
          this._renderAccount(res.data?.error || 'Não foi possível autenticar.');
          return;
        }
        if (res.data.progress) {
          this.saveManager.applyCloudProgress(res.data.progress);
        }
        if (!this.saveManager.data.settings.freePlayUnlocked) {
          await this.apiClient.syncProgress(this.saveManager.exportForCloud());
        }
        this.onAuthChanged?.(res.data.user);
        this._renderAccount();
      });
      return;
    }

    // Usuário autenticado: exibe Perfil + Histórico do PostgreSQL
    this.accountBody.innerHTML = `
      <div class="profile-summary">
        <div>
          <div style="font-size:16px;font-weight:900;">🤠 ${this._escape(user.username)}</div>
          <div style="font-size:12px;opacity:0.75;">${this._escape(user.email || '')}</div>
        </div>
        <button class="cordel-btn danger" id="btn-logout">Sair</button>
      </div>
      <div class="summary-stats">
        <div>📍 Nível Desbloqueado: <b>${this.saveManager.data.unlockedLevel}/120</b></div>
        <div>⭐ Estrelas: <b>${this.saveManager.getTotalStars()}/300</b></div>
        <div>🎖️ Créditos: <b>${this.saveManager.getCredits()}</b></div>
        <div>💀 Abates Totais: <b>${this.saveManager.data.stats.totalKills}</b></div>
      </div>
      <div id="cloud-history-slot" class="muted-note">Carregando histórico do banco PostgreSQL...</div>
    `;

    this.accountBody.querySelector('#btn-logout')?.addEventListener('click', async () => {
      await this.apiClient.logout();
      this.onAuthChanged?.(null);
      this._renderAccount();
    });

    const histRes = await this.apiClient.getMyMatches();
    const slot = this.accountBody.querySelector('#cloud-history-slot');
    if (!slot) return;
    if (histRes.ok) {
      const normalized = (histRes.data.matches || []).map((m) => ({
        level: m.level,
        result: m.result,
        wavesCleared: m.waves_cleared,
        stars: m.stars,
        kills: m.kills,
        creditsEarned: m.credits_earned,
        playedAt: m.played_at,
      }));
      slot.outerHTML = this._renderHistorySection(normalized, 'Histórico de Partidas (PostgreSQL)');
    } else {
      slot.outerHTML = this._renderHistorySection(
        this.saveManager.data.recentMatches || [],
        'Histórico Local'
      );
    }
  }

  _renderHistorySection(matches, title) {
    if (!matches || matches.length === 0) {
      return `<div class="muted-note" style="margin-top:10px;"><b>${title}:</b> Nenhuma partida concluída ainda.</div>`;
    }
    const rows = matches
      .slice(0, 15)
      .map((m) => {
        const dt = m.playedAt
          ? new Date(m.playedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
          : '';
        const status =
          m.result === 'victory'
            ? `🏆 Vitória (${'★'.repeat(m.stars)})`
            : `💀 Derrota (Onda ${m.wavesCleared}/10)`;
        return `
          <tr>
            <td><b>Nv. ${m.level}</b></td>
            <td>${status}</td>
            <td>💀 ${m.kills}</td>
            <td>${m.creditsEarned > 0 ? `+🎖️${m.creditsEarned}` : '—'}</td>
            <td>${dt}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div style="margin-top:10px;">
        <div style="font-size:12px;font-weight:900;margin-bottom:4px;">📜 ${title}</div>
        <div class="table-scroll" style="max-height:210px;">
          <table class="cordel-table">
            <thead>
              <tr><th>Nível</th><th>Resultado</th><th>Abates</th><th>Créditos</th><th>Data</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  _escape(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
