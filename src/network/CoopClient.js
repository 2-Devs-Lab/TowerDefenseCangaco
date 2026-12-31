/**
 * Cliente coop (issue #90): REST para criar/entrar/agir na sala e
 * EventSource (SSE) para receber o estado autoritativo do servidor.
 * Reconexão: o EventSource reconecta sozinho e o servidor reenvia o
 * snapshot completo ao assinar — recarregar a página volta para a sala.
 */
import { apiUrl } from '../platform/Platform.js';

/** Snapshot/evento velho não pode desfazer pausa, torre ou onda nova. */
export function shouldAcceptCoopSeq(lastSeq, seq) {
  if (!Number.isFinite(seq)) return true;
  return seq > (Number(lastSeq) || 0);
}

export class CoopClient {
  constructor({ onEvent, onSnapshot } = {}) {
    this.onEvent = onEvent;
    this.onSnapshot = onSnapshot;
    this.code = null;
    this.eventSource = null;
    this.lastSeq = 0;
    this._reconnectTimer = null;
    this._reconnectAttempts = 0;
    this._intentionalDisconnect = false;
  }

  async _request(path, options = {}) {
    try {
      const res = await fetch(apiUrl(path), {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: { error: 'Servidor indisponível no momento.' } };
    }
  }

  async createRoom(level, isPublic = true) {
    const r = await this._request('/api/coop/rooms', {
      method: 'POST',
      body: JSON.stringify({ level, isPublic }),
    });
    if (r.ok) this.code = r.data.room.code;
    return r;
  }

  async listPublicRooms() {
    return this._request('/api/coop/rooms');
  }
  async weeklyRanking() {
    return this._request('/api/coop/ranking/weekly');
  }

  async joinRoom(code) {
    const r = await this._request(`/api/coop/rooms/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: '{}',
    });
    if (r.ok) this.code = r.data.room.code;
    return r;
  }

  async fetchRoom(code = this.code) {
    if (!code) return { ok: false, status: 0, data: {} };
    return this._request(`/api/coop/rooms/${encodeURIComponent(code)}`);
  }

  async act(action) {
    if (!this.code) return { ok: false, status: 0, data: { error: 'Fora de sala.' } };
    return this._request(`/api/coop/rooms/${encodeURIComponent(this.code)}/actions`, {
      method: 'POST',
      body: JSON.stringify(action),
    });
  }

  connect(code = this.code) {
    const previousCode = this.code;
    this._closeEventSource();
    if (!code || typeof EventSource === 'undefined') return false;
    if (previousCode !== code) {
      this.lastSeq = 0;
      this._reconnectAttempts = 0;
    }
    this._intentionalDisconnect = false;
    this.code = code;
    this.eventSource = new EventSource(
      apiUrl(`/api/coop/rooms/${encodeURIComponent(code)}/events`),
      {
        withCredentials: true,
      }
    );
    this.eventSource.addEventListener('coop', (message) => {
      let event;
      try {
        event = JSON.parse(message.data);
      } catch {
        return;
      }
      if (!shouldAcceptCoopSeq(this.lastSeq, event.seq)) return;
      if (Number.isFinite(event.seq)) this.lastSeq = event.seq;
      this._reconnectAttempts = 0;
      if (event.type === 'snapshot') this.onSnapshot?.(event.room);
      else this.onEvent?.(event);
    });
    this.eventSource.onerror = () => {
      // EventSource tenta sozinho; se fechar de vez, backoff próprio
      // evita ficar fora da sala até o jogador trocar de aba.
      if (this._intentionalDisconnect || this.eventSource?.readyState !== EventSource.CLOSED) {
        return;
      }
      this._scheduleReconnect();
    };
    return true;
  }

  _scheduleReconnect() {
    if (!this.code || this._reconnectTimer) return;
    const delay = Math.min(15000, 750 * 2 ** this._reconnectAttempts);
    this._reconnectAttempts += 1;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (!this._intentionalDisconnect && this.code) this.connect(this.code);
    }, delay);
  }

  _closeEventSource() {
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    this._reconnectTimer = null;
    this.eventSource?.close();
    this.eventSource = null;
  }

  /**
   * Ressincroniza ao voltar do tab/foco (issue #92): reconecta o SSE e
   * o servidor reenvia o snapshot completo — pausa, velocidade, torres,
   * vidas e onda voltam a bater com o bando sem duplicar relatos
   * (abates/vazamentos são deduplicados no servidor pelo id do inimigo).
   */
  resync() {
    if (!this.code) return false;
    return this.connect(this.code);
  }

  disconnect() {
    this._intentionalDisconnect = true;
    this._closeEventSource();
    this.code = null;
    this.lastSeq = 0;
    this._reconnectAttempts = 0;
  }
}
