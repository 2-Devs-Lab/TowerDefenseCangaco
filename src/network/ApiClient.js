/**
 * Cliente HTTP leve para a API REST do Lampião Defense (/api/*) — EPIC-11.
 * Quando o jogo é aberto offline (file://) ou sem PostgreSQL configurado,
 * degrada suavemente para modo visitante (localStorage).
 */
import { apiUrl, platformConfig } from '../platform/Platform.js';

export class ApiClient {
  constructor() {
    this.user = null;
    this.online = Boolean(platformConfig.apiBase) || window.location?.protocol?.startsWith('http');
  }

  async _request(path, options = {}) {
    if (!this.online) {
      return {
        ok: false,
        status: 0,
        offline: true,
        data: { error: 'Modo offline (abra via servidor para Login e Ranking).' },
      };
    }
    try {
      const res = await fetch(apiUrl(path), {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
        ...options,
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, offline: Boolean(data.offlineMode), data };
    } catch {
      return {
        ok: false,
        status: 0,
        offline: true,
        data: { error: 'Servidor indisponível no momento.' },
      };
    }
  }

  async getSession() {
    const r = await this._request('/api/auth/me');
    if (r.ok) this.user = r.data.user || null;
    return r;
  }

  async register({ username, email, password, initialProgress }) {
    const r = await this._request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password, initialProgress }),
    });
    if (r.ok) this.user = r.data.user;
    return r;
  }

  async login({ identifier, password }) {
    const r = await this._request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (r.ok) this.user = r.data.user;
    return r;
  }

  async logout() {
    const r = await this._request('/api/auth/logout', { method: 'POST' });
    this.user = null;
    return r;
  }

  async syncProgress(progressPayload) {
    if (!this.user) return { ok: false, skipped: true };
    return this._request('/api/progress', {
      method: 'PUT',
      body: JSON.stringify(progressPayload),
    });
  }

  async recordMatch(matchPayload) {
    if (!this.user) return { ok: false, skipped: true };
    return this._request('/api/matches', {
      method: 'POST',
      body: JSON.stringify(matchPayload),
    });
  }

  async getMyMatches() {
    return this._request('/api/matches/me');
  }

  async getRanking() {
    return this._request('/api/ranking');
  }

  async getWeeklyRanking() {
    return this._request('/api/ranking/weekly');
  }
}
