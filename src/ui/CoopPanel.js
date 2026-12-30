import { COOP_MAX_PLAYERS, COOP_QUICK_CHAT, coopMapSpec } from '../core/Coop.js';
import { COOP_EMOTES, COOP_PING_KINDS } from '../core/Expansion.js';
import { coopMapPreviewHtml } from './MapPreview.js';

/**
 * Painel coop (issue #90): criar/entrar em sala por código, sala de
 * espera com jogadores/pronto/nível, e chat rápido na espera e na
 * batalha. Renderiza a partir do snapshot autoritativo do servidor.
 */
export class CoopPanel {
  constructor({ callbacks }) {
    this.callbacks = callbacks;
    this.el = document.getElementById('coop-panel');
    this.room = null;
    this.meId = null;
    this.chatLog = [];
    this.visible = false;
    this.publicRooms = [];
    this.weeklyRanking = [];
    this.pingKind = 'defender';
  }

  show() {
    this.visible = true;
    this.callbacks.onRefreshLobby?.();
    this.el?.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.visible = false;
    this.publicRooms = [];
    this.weeklyRanking = [];
    this.pingKind = 'defender';
    this.el?.classList.add('hidden');
  }

  setRoom(room, meId) {
    this.room = room;
    if (!room) {
      this.chatLog = [];
      this.meId = null;
    }
    if (meId) this.meId = meId;
    if (this.visible) this.render();
    this._renderBattleBar();
  }

  setLobbyData({ rooms = [], ranking = [] } = {}) {
    this.publicRooms = rooms;
    this.weeklyRanking = ranking;
    if (this.visible && !this.room) this.render();
  }
  pushChat(event) {
    this.chatLog.push(event);
    this.chatLog = this.chatLog.slice(-30);
    if (this.visible) this.render();
    this._renderBattleBar();
  }

  get inBattle() {
    return this.room && this.room.phase !== 'waiting';
  }

  render() {
    if (!this.el || !this.visible) return;
    const room = this.room;
    if (!room) {
      this.el.innerHTML = `
        <div class="coop-box cordel-panel">
          <div class="coop-head">
            <h2>👥 Coop em Sala</h2>
            <button type="button" class="cordel-btn" data-coop-close aria-label="Fechar coop">✕</button>
          </div>
          <p class="coop-note">Jogue com até ${COOP_MAX_PLAYERS} pessoas no mesmo mapa maior, com metade das vidas e horda mais forte. Só quem está logado cria ou entra na sala.</p>
          <div class="coop-actions">
            <button type="button" class="cordel-btn primary" data-coop-create>➕ Criar sala pública</button>
            <button type="button" class="cordel-btn" data-coop-create-private>🔒 Criar privada</button>
            <button type="button" class="cordel-btn" data-coop-refresh>↻ Salas abertas</button>
          </div>
          <div class="coop-public" aria-label="Salas públicas abertas">
            <h3>🌐 Salas abertas</h3>
            ${this.publicRooms.length ? this.publicRooms.map((r) => `<div class="coop-public-row"><span><b>${escapeHtml(r.code)}</b> · nível ${r.level} · ${escapeHtml(r.host)} · ${r.players}/${r.maxPlayers}</span><button type="button" class="cordel-btn gold" data-coop-join-public="${escapeHtml(r.code)}">Entrar</button></div>`).join('') : '<p class="coop-note">Nenhuma sala pública aguardando agora. Crie a primeira!</p>'}
          </div>
          <div class="coop-public" aria-label="Ranking semanal coop">
            <h3>🏆 Ranking coop da semana</h3>
            ${
              this.weeklyRanking.length
                ? this.weeklyRanking
                    .slice(0, 5)
                    .map(
                      (r) =>
                        `<div class="coop-public-row"><span>${r.rank}º ${escapeHtml(r.host_username)} · nível ${r.level} · ${r.player_count} jogadores</span><b>${r.score} pts</b></div>`
                    )
                    .join('')
                : '<p class="coop-note">Vençam uma sala coop para entrar no ranking da semana.</p>'
            }
          </div>
          <form class="coop-join" data-coop-join-form>
            <label for="coop-code-input">Código da sala</label>
            <div class="coop-join-row">
              <input id="coop-code-input" name="code" placeholder="SERTAO-7K2P" autocomplete="off" maxlength="12" />
              <button type="submit" class="cordel-btn gold">Entrar</button>
            </div>
          </form>
          <p class="coop-error" data-coop-error role="alert"></p>
        </div>`;
      this._bindLobby();
      return;
    }

    const isHost = room.hostId === this.meId;
    const spec = coopMapSpec(room.players.length);
    const players = room.players
      .map(
        (p) => `<li class="coop-player ${p.connected ? '' : 'offline'}">
          <span>${p.id === room.hostId ? '👑' : '🤠'} ${escapeHtml(p.username)}${p.id === this.meId ? ' (você)' : ''}</span>
          <span>${p.connected ? (p.ready ? '✅ pronto' : '⏳ aguardando') : '📴 caiu'}</span>
        </li>`
      )
      .join('');
    const chat = this.chatLog
      .slice(-6)
      .map(
        (m) =>
          `<div class="coop-chat-msg"><b>${escapeHtml(m.username)}:</b> ${escapeHtml(m.text)}</div>`
      )
      .join('');
    const phrases = COOP_QUICK_CHAT.map(
      (p) =>
        `<button type="button" class="cordel-btn coop-phrase" data-coop-phrase="${p.id}">${p.text}</button>`
    ).join('');

    this.el.innerHTML = `
      <div class="coop-box cordel-panel">
        <div class="coop-head">
          <h2>👥 Sala ${room.code}</h2>
          <button type="button" class="cordel-btn" data-coop-close aria-label="Fechar painel">✕</button>
        </div>
        <p class="coop-note">Compartilhe o código <b>${room.code}</b> ou o link com o bando.
          <button type="button" class="cordel-btn gold" data-coop-copy>📋 Copiar link</button></p>
        <p class="coop-note">🗺️ Mapa maior (${spec.mapSize}×${spec.mapSize}, ${spec.entrances} entradas) ·
          ❤️ ${spec.maxLives} vidas (metade) · 👥 ${room.players.length}/${COOP_MAX_PLAYERS} jogadores ·
          horda ×${spec.countMultiplier} em quantidade e ×${spec.hpMultiplier} em vida</p>
        <div class="coop-level-row">
          <span>Nível da partida:</span>
          ${
            isHost && room.phase === 'waiting'
              ? `<button type="button" class="cordel-btn" data-coop-level-down aria-label="Diminuir nível">◀</button>
                 <b>${room.level}</b>
                 <button type="button" class="cordel-btn" data-coop-level-up aria-label="Aumentar nível">▶</button>`
              : `<b>${room.level}</b>`
          }
        </div>
        ${room.phase === 'waiting' ? coopMapPreviewHtml(room.level, room.players.length) : ''}
        <p class="coop-note">${room.isPublic === false ? '🔒 Sala privada (só por código/link)' : '🌐 Sala pública (aparece no lobby)'} ${isHost && room.phase === 'waiting' ? `<button type="button" class="cordel-btn" data-coop-visibility>${room.isPublic === false ? 'Tornar pública' : 'Tornar privada'}</button>` : ''}</p>
        <ul class="coop-players">${players}</ul>
        <div class="coop-actions">
          ${
            room.phase === 'waiting'
              ? `${isHost ? '' : `<button type="button" class="cordel-btn gold" data-coop-ready>✅ Estou pronto</button>`}
                 ${isHost ? `<button type="button" class="cordel-btn primary" data-coop-start>▶ Iniciar partida</button>` : '<span class="coop-note">Aguardando o dono iniciar…</span>'}`
              : `<span class="coop-note">Partida em andamento — onda ${room.wave}, ❤️ ${room.lives}/${room.maxLives}</span>`
          }
          <button type="button" class="cordel-btn danger" data-coop-leave>🚪 Sair da sala</button>
        </div>
        <div class="coop-chat" aria-label="Chat rápido">${chat || '<div class="coop-chat-msg">Sem mensagens ainda.</div>'}</div>
        <div class="coop-phrases">${phrases}</div>
        <p class="coop-error" data-coop-error role="alert"></p>
      </div>`;
    this._bindRoom(isHost);
  }

  _bindLobby() {
    this.el.querySelector('[data-coop-close]')?.addEventListener('click', () => this.hide());
    this.el
      .querySelector('[data-coop-create]')
      ?.addEventListener('click', () => this.callbacks.onCreate?.(true));
    this.el
      .querySelector('[data-coop-create-private]')
      ?.addEventListener('click', () => this.callbacks.onCreate?.(false));
    this.el
      .querySelector('[data-coop-refresh]')
      ?.addEventListener('click', () => this.callbacks.onRefreshLobby?.());
    this.el
      .querySelectorAll('[data-coop-join-public]')
      .forEach((b) =>
        b.addEventListener('click', () => this.callbacks.onJoin?.(b.dataset.coopJoinPublic))
      );
    this.el.querySelector('[data-coop-join-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = new FormData(e.target).get('code');
      this.callbacks.onJoin?.(String(code || ''));
    });
  }

  _bindRoom() {
    const on = (sel, fn) => this.el.querySelector(sel)?.addEventListener('click', fn);
    on('[data-coop-close]', () => this.hide());
    on('[data-coop-copy]', () => this.callbacks.onCopyLink?.());
    on('[data-coop-ready]', () => this.callbacks.onReady?.());
    on('[data-coop-start]', () => this.callbacks.onStart?.());
    on('[data-coop-leave]', () => this.callbacks.onLeave?.());
    on('[data-coop-visibility]', () => this.callbacks.onSetPublic?.(this.room.isPublic === false));
    on('[data-coop-level-down]', () =>
      this.callbacks.onSetLevel?.(Math.max(1, this.room.level - 1))
    );
    on('[data-coop-level-up]', () =>
      this.callbacks.onSetLevel?.(Math.min(120, this.room.level + 1))
    );
    this.el
      .querySelectorAll('[data-coop-phrase]')
      .forEach((btn) =>
        btn.addEventListener('click', () => this.callbacks.onChat?.(btn.dataset.coopPhrase))
      );
  }

  showError(message) {
    const el = this.el?.querySelector('[data-coop-error]');
    if (el) el.textContent = message || '';
  }

  /** Barra enxuta durante a batalha coop: sala, jogadores e chat rápido. */
  _renderBattleBar() {
    const bar = document.getElementById('coop-battle-bar');
    if (!bar) return;
    if (!this.inBattle) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    const room = this.room;
    const last = this.chatLog[this.chatLog.length - 1];
    bar.classList.remove('hidden');
    bar.innerHTML = `
      <span class="coop-battle-info">👥 ${room.code} · ${room.players.length} no bando · ❤️ ${room.lives}/${room.maxLives}</span>
      ${last ? `<span class="coop-battle-chat"><b>${escapeHtml(last.username)}:</b> ${escapeHtml(last.text)}</span>` : ''}
      <span class="coop-battle-phrases">${COOP_EMOTES.map((e) => `<button type="button" class="cordel-btn coop-phrase" data-coop-emote="${e.id}" title="${e.text}">${e.icon}</button>`).join('')}
      ${COOP_PING_KINDS.map((e) => `<button type="button" class="cordel-btn coop-phrase ${this.pingKind === e.id ? 'primary' : ''}" data-coop-ping-kind="${e.id}" title="Marcar no mapa: ${e.text} (clique no mapa)">${e.icon}</button>`).join('')}</span>
      <span class="coop-battle-phrases">${COOP_QUICK_CHAT.slice(0, 5)
        .map(
          (p) =>
            `<button type="button" class="cordel-btn coop-phrase" data-coop-phrase="${p.id}" title="${p.text}">${p.text.split(' ')[0]}</button>`
        )
        .join('')}</span>`;
    bar
      .querySelectorAll('[data-coop-emote]')
      .forEach((b) =>
        b.addEventListener('click', () => this.callbacks.onEmote?.(b.dataset.coopEmote))
      );
    bar.querySelectorAll('[data-coop-ping-kind]').forEach((b) =>
      b.addEventListener('click', () => {
        this.pingKind = b.dataset.coopPingKind;
        this.callbacks.onPingKind?.(this.pingKind);
        this._renderBattleBar();
      })
    );
    bar
      .querySelectorAll('[data-coop-phrase]')
      .forEach((btn) =>
        btn.addEventListener('click', () => this.callbacks.onChat?.(btn.dataset.coopPhrase))
      );
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
