/**
 * Salas coop no servidor (issue #90): tempo real via SSE (server-sent
 * events) + POST de ações — sem dependência nova e sem custo extra na
 * hospedagem atual. O estado da sala vive em memória nesta instância;
 * login, estoque de poderes e recompensa em créditos passam pelo
 * PostgreSQL. Salas expiram e ações têm rate limit.
 */

import { CoopRoom, COOP_TOWER_CATALOG, generateRoomCode, parseRoomCode } from '../src/core/Coop.js';
import { getStartingReis, getWaveCompletionBonus } from '../src/campaign/BalanceCurves.js';
import { normalizePowerStock } from '../src/core/Powers.js';
import { sanitizeAchievements, sanitizeShopUnlocks } from './security.mjs';
import { publicRoomSummary } from '../src/core/Expansion.js';
import { currentWeekKey } from '../src/core/Retention.js';

export class CoopService {
  /**
   * deps: { query, isDbReady, createLimiter, joinLimiter, actionLimiter }
   * query(sql, params) -> {rows}; limiters têm check(key).
   */
  constructor(deps) {
    this.query = deps.query;
    this.isDbReady = deps.isDbReady;
    this.createLimiter = deps.createLimiter;
    this.joinLimiter = deps.joinLimiter;
    this.actionLimiter = deps.actionLimiter;
    this.rooms = new Map(); // code -> { room, clients:Set<res> }
    this._sweepTimer = setInterval(() => this.sweep(), 60 * 1000);
    this._sweepTimer.unref?.();
  }

  sweep(now = Date.now()) {
    for (const [code, entry] of this.rooms) {
      if (entry.room.isExpired(now) || entry.room.playerCount === 0) {
        for (const res of entry.clients) {
          try {
            res.end();
          } catch {
            // cliente já desconectado
          }
        }
        this.rooms.delete(code);
      }
    }
  }

  _entry(code) {
    const parsed = parseRoomCode(code);
    if (!parsed) return null;
    const entry = this.rooms.get(parsed);
    if (!entry || entry.room.isExpired()) {
      if (entry) this.rooms.delete(parsed);
      return null;
    }
    return entry;
  }

  _payload(entry, event) {
    entry.seq = (entry.seq || 0) + 1;
    return `event: coop\ndata: ${JSON.stringify({ ...event, seq: entry.seq })}\n\n`;
  }

  _broadcast(entry, event) {
    const payload = this._payload(entry, event);
    for (const res of entry.clients) {
      try {
        res.write(payload);
      } catch {
        entry.clients.delete(res);
      }
    }
  }

  _broadcastSnapshot(entry) {
    this._broadcast(entry, { type: 'snapshot', room: entry.room.snapshot() });
  }

  async _userProgress(userId) {
    const res = await this.query(
      'SELECT achievements_json, shop_unlocks_json, power_stock_json, unlocked_level, total_kills FROM user_progress WHERE user_id = $1',
      [userId]
    );
    return res.rows[0] || null;
  }

  createRoom(user, { level, isPublic } = {}, ipKey) {
    const limit = this.createLimiter.check(`${ipKey}:${user.id}`);
    if (!limit.allowed) return { status: 429, error: 'Muitas salas criadas. Aguarde um pouco.' };
    // Um jogador, uma sala por vez: sai das salas em espera e não
    // abandona uma partida em andamento para criar outra.
    for (const entry of this.rooms.values()) {
      if (!entry.room.players.has(user.id)) continue;
      if (entry.room.phase === 'playing') {
        return { status: 409, error: 'Você já está numa partida coop em andamento.' };
      }
      if (entry.room.phase === 'waiting') entry.room.removePlayer(user.id);
    }
    let code = generateRoomCode();
    while (this.rooms.has(code)) code = generateRoomCode();
    const room = new CoopRoom({
      code,
      host: { id: user.id, username: user.username },
      level,
      isPublic,
      startingReisForLevel: getStartingReis,
      waveBonusFor: getWaveCompletionBonus,
    });
    const entry = { room, clients: new Set(), seq: 0 };
    this.rooms.set(code, entry);
    return { status: 201, room: room.snapshot(user.id) };
  }

  listPublicRooms() {
    this.sweep();
    return [...this.rooms.values()]
      .map((e) => publicRoomSummary(e.room))
      .filter(Boolean)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 30);
  }

  joinRoom(user, code, ipKey) {
    const limit = this.joinLimiter.check(`${ipKey}:${user.id}`);
    if (!limit.allowed) return { status: 429, error: 'Muitas tentativas de entrada. Aguarde.' };
    const entry = this._entry(code);
    if (!entry) return { status: 404, error: 'Sala não encontrada ou expirada.' };
    const result = entry.room.addPlayer({ id: user.id, username: user.username });
    if (!result.ok) return { status: 409, error: result.error };
    this._broadcast(entry, result.event);
    this._broadcastSnapshot(entry);
    return { status: 200, room: entry.room.snapshot(user.id) };
  }

  getRoom(user, code) {
    const entry = this._entry(code);
    if (!entry) return { status: 404, error: 'Sala não encontrada ou expirada.' };
    if (!entry.room.players.has(user.id)) return { status: 403, error: 'Entre na sala primeiro.' };
    return { status: 200, room: entry.room.snapshot(user.id) };
  }

  canSubscribe(user, code) {
    const entry = this._entry(code);
    return Boolean(entry && entry.room.players.has(user.id));
  }

  /** Assina o SSE da sala; retorna false se não puder assinar. */
  subscribe(user, code, res) {
    const entry = this._entry(code);
    if (!entry || !entry.room.players.has(user.id)) return false;
    entry.clients.add(res);
    entry.room.setConnected(user.id, true);
    res.write(this._payload(entry, { type: 'snapshot', room: entry.room.snapshot(user.id) }));
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25 * 1000);
    heartbeat.unref?.();
    res.on('close', () => {
      clearInterval(heartbeat);
      entry.clients.delete(res);
      entry.room.setConnected(user.id, false);
      this._broadcastSnapshot(entry);
    });
    this._broadcastSnapshot(entry);
    return true;
  }

  async _validateTowerUnlock(userId, typeId) {
    const def = COOP_TOWER_CATALOG[typeId];
    if (!def?.unlockAchievementId) return true;
    const progress = await this._userProgress(userId);
    const achievements = sanitizeAchievements(progress?.achievements_json || {});
    if (achievements.unlocked[def.unlockAchievementId]) return true;
    const shopUnlocks = sanitizeShopUnlocks(progress?.shop_unlocks_json || {});
    return shopUnlocks.characters[typeId] === true;
  }

  async _powerStock(userId) {
    const progress = await this._userProgress(userId);
    return normalizePowerStock(progress?.power_stock_json || {});
  }

  /** Baixa 1 poder do estoque no banco; false se sem estoque. */
  async _consumePowerStock(userId, powerId) {
    const stock = await this._powerStock(userId);
    if ((stock[powerId] || 0) <= 0) return false;
    stock[powerId] -= 1;
    await this.query('UPDATE user_progress SET power_stock_json = $2::jsonb WHERE user_id = $1', [
      userId,
      JSON.stringify(stock),
    ]);
    return true;
  }

  /** Paga créditos da vitória coop uma única vez por jogador/sala. */
  async _grantVictoryCredits(entry, event) {
    if (!entry.room.claimReward()) return;
    try {
      const host = entry.room.players.get(entry.room.hostId);
      await this.query(
        `INSERT INTO coop_weekly_results (week_key, room_code, host_user_id, host_username, players, player_count, level, stars, kills, score)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10)
         ON CONFLICT (week_key, room_code) DO NOTHING`,
        [
          currentWeekKey(),
          entry.room.code,
          entry.room.hostId,
          host?.username || 'Bando',
          JSON.stringify([...entry.room.players.values()].map((p) => p.username)),
          entry.room.playerCount,
          entry.room.level,
          event.stars || 1,
          event.kills || 0,
          event.weeklyScore || 0,
        ]
      );
    } catch {
      /* ranking semanal é best-effort */
    }
    const amount = Math.max(0, Math.min(320, Math.round(event.creditsEach) || 0));
    if (amount <= 0) return;
    for (const player of entry.room.players.values()) {
      try {
        await this.query(
          'UPDATE user_progress SET credits = LEAST(50000, credits + $2) WHERE user_id = $1',
          [player.id, amount]
        );
      } catch {
        // Recompensa é best-effort; a vitória já foi anunciada.
      }
    }
  }

  /**
   * Executa uma ação do jogador na sala. Retorna {status, event?|error}.
   * Ações aceitas são retransmitidas a todos via SSE.
   */
  async act(user, code, action, ipKey) {
    const entry = this._entry(code);
    if (!entry) return { status: 404, error: 'Sala não encontrada ou expirada.' };
    const room = entry.room;
    if (!room.players.has(user.id)) return { status: 403, error: 'Você não está nesta sala.' };
    const type = String(action?.type || '');
    // Relatos de combate são frequentes; ações de sala têm limite próprio.
    const isReport = ['report_kill', 'report_leak', 'report_wave_complete', 'report_heal'].includes(
      type
    );
    if (!isReport) {
      const limit = this.actionLimiter.check(`${ipKey}:${user.id}`);
      if (!limit.allowed) return { status: 429, error: 'Muitas ações. Aguarde um instante.' };
    }

    let result;
    switch (type) {
      case 'ready':
        result = room.setReady(user.id, action.ready);
        break;
      case 'set_level':
        result = room.setLevel(user.id, action.level);
        break;
      case 'start':
        result = room.start(user.id);
        break;
      case 'leave': {
        result = room.removePlayer(user.id);
        if (result.ok) {
          this._broadcast(entry, result.event);
          if (result.event.empty) this.rooms.delete(room.code);
          else this._broadcastSnapshot(entry);
          return { status: 200, event: result.event };
        }
        break;
      }
      case 'place_tower': {
        if (!(await this._validateTowerUnlock(user.id, action.typeId))) {
          return { status: 403, error: 'Personagem ainda não liberado na sua conta.' };
        }
        result = room.placeTower(user.id, action);
        break;
      }
      case 'place_hero': {
        const progress = await this._userProgress(user.id);
        result = room.placeHero(user.id, action, {
          totalKills: Number(progress?.total_kills) || 0,
        });
        break;
      }
      case 'set_target':
        result = room.setTarget(user.id, action);
        break;
      case 'upgrade_tower':
        result = room.upgradeTower(user.id, action);
        break;
      case 'specialize_tower':
        result = room.specializeTower(user.id, action);
        break;
      case 'overcharge_tower':
        result = room.overchargeTower(user.id, action);
        break;
      case 'sell_tower':
        result = room.sellTower(user.id, action);
        break;
      case 'use_power': {
        // Estoque conferido antes de gastar o cooldown da sala.
        const stock = await this._powerStock(user.id);
        if ((stock[action.powerId] || 0) <= 0) {
          return { status: 409, error: 'Sem estoque deste poder. Compre no acampamento.' };
        }
        result = room.usePower(user.id, action);
        if (result.ok) await this._consumePowerStock(user.id, action.powerId);
        break;
      }
      case 'start_wave':
        result = room.startWave(user.id, Date.now(), {
          activeEnemies: action.activeEnemies,
          queuedEnemies: action.queuedEnemies,
        });
        break;
      case 'set_speed':
        result = room.setSpeed(user.id, Number(action.speed));
        break;
      case 'set_paused':
        result = room.setPaused(user.id, action.paused);
        break;
      case 'report_kill':
        result = room.reportKill(user.id, action);
        break;
      case 'report_leak':
        result = room.reportLeak(user.id, action);
        break;
      case 'report_wave_complete':
        result = room.reportWaveComplete(user.id, action);
        break;
      case 'report_heal':
        result = room.reportHeal(user.id, action);
        break;
      case 'start_endless':
        result = room.startEndless(user.id);
        break;
      case 'chat':
        result = room.chat(user.id, action);
        break;
      case 'set_public':
        result = room.setPublic(user.id, action.isPublic);
        break;
      case 'use_ability':
        result = room.useAbility(user.id, action);
        break;
      case 'emote':
        result = room.emote(user.id, action);
        break;
      case 'map_ping':
        result = room.ping(user.id, action);
        break;
      default:
        return { status: 400, error: 'Ação coop inválida.' };
    }

    if (!result?.ok) return { status: 409, error: result?.error || 'Ação recusada.' };
    if (result.event.type === 'match_victory') {
      await this._grantVictoryCredits(entry, result.event);
    }
    this._broadcast(entry, result.event);
    // Relatos frequentes (abate/vazamento/cura) não precisam de snapshot
    // completo: o próprio evento carrega Réis/vidas atualizados.
    const lightReport = [
      'kill_credited',
      'kill_duplicate',
      'leak_duplicate',
      'heal_noop',
      'emote',
      'map_ping',
      'chat',
    ].includes(result.event.type);
    if (!lightReport) this._broadcastSnapshot(entry);
    return { status: 200, event: result.event, room: room.snapshot(user.id) };
  }
}
