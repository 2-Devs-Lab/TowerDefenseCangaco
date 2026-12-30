/**
 * Cliente coop (issue #90): REST para criar/entrar/agir na sala e
 * EventSource (SSE) para receber o estado autoritativo do servidor.
 * Reconexão: o EventSource reconecta sozinho e o servidor reenvia o
 * snapshot completo ao assinar — recarregar a página volta para a sala.
 */
import { apiUrl } from '../platform/Platform.js';

export class CoopClient {
  constructor({ onEvent, onSnapshot } = {}) {
    this.onEvent = onEvent;
    this.onSnapshot = onSnapshot;
    this.code = null;
    this.eventSource = null;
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
    this.disconnect();
    if (!code || typeof EventSource === 'undefined') return false;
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
      if (event.type === 'snapshot') this.onSnapshot?.(event.room);
      else this.onEvent?.(event);
    });
    return true;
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
    this.eventSource?.close();
    this.eventSource = null;
    this.code = null;
  }
}
