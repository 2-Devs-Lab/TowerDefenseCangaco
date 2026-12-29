import {
  VILLAGE_SHOP_ITEMS,
  computeCreditsReward,
  getTowerUnlockKey,
} from '../campaign/ShopConfig.js';

const STORAGE_KEY = 'volante_sertao_save_v1';

const DEFAULT_SAVE = {
  version: 2,
  unlockedLevel: 1,
  currentLevel: 1,
  credits: 0,
  starsByLevel: {},
  shopUnlocks: {
    towers: {},
    village: {
      village_hp: 0,
      starting_reis: 0,
      sell_refund: 0,
    },
  },
  settings: {
    autoCall: false,
    defaultSpeed: 1,
    muted: false,
    freePlayUnlocked: false,
    tutorialDone: false,
  },
  stats: {
    totalKills: 0,
    totalBossesDefeated: 0,
    levelsCompleted: 0,
  },
  recentMatches: [],
};

/**
 * Gerenciador de persistência em localStorage com migração v1 -> v2,
 * Créditos permanentes da Loja (EPIC-10) e sincronização com conta PostgreSQL (EPIC-11).
 */
export class SaveManager {
  constructor() {
    this.data = this._load();
    this._onChangeCallbacks = new Set();
  }

  onChange(fn) {
    this._onChangeCallbacks.add(fn);
    return () => this._onChangeCallbacks.delete(fn);
  }

  _notify() {
    for (const fn of this._onChangeCallbacks) {
      try {
        fn(this.data);
      } catch {
        // Ignora erro de listener isolado
      }
    }
  }

  _load() {
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return this._normalize(parsed);
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  _normalize(parsed) {
    const base = structuredClone(DEFAULT_SAVE);
    const merged = {
      ...base,
      ...parsed,
      version: 2,
      credits: Number.isFinite(parsed?.credits) ? Math.max(0, Math.round(parsed.credits)) : 0,
      starsByLevel: { ...(parsed?.starsByLevel || {}) },
      shopUnlocks: {
        towers: { ...(parsed?.shopUnlocks?.towers || {}) },
        village: {
          ...base.shopUnlocks.village,
          ...(parsed?.shopUnlocks?.village || {}),
        },
      },
      settings: { ...base.settings, ...(parsed?.settings || {}) },
      stats: { ...base.stats, ...(parsed?.stats || {}) },
      recentMatches: Array.isArray(parsed?.recentMatches) ? parsed.recentMatches.slice(0, 30) : [],
    };
    return merged;
  }

  save() {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignora erro de cota ou modo privado
    }
    this._notify();
  }

  /**
   * Aplica progresso vindo do servidor PostgreSQL mesclando com segurança (nunca regride).
   */
  applyCloudProgress(cloud) {
    if (!cloud) return;
    const prev = this.data;
    const stars = { ...prev.starsByLevel };
    for (const [k, v] of Object.entries(cloud.starsByLevel || {})) {
      stars[k] = Math.max(stars[k] || 0, Number(v) || 0);
    }

    const towers = { ...prev.shopUnlocks.towers, ...(cloud.shopUnlocks?.towers || {}) };
    const village = { ...prev.shopUnlocks.village };
    for (const k of Object.keys(village)) {
      village[k] = Math.max(village[k] || 0, Number(cloud.shopUnlocks?.village?.[k]) || 0);
    }

    this.data = this._normalize({
      ...prev,
      unlockedLevel: Math.max(prev.unlockedLevel, Number(cloud.unlockedLevel) || 1),
      currentLevel: Number(cloud.currentLevel) || prev.currentLevel,
      credits: Math.max(prev.credits, Number(cloud.credits) || 0),
      starsByLevel: stars,
      shopUnlocks: { towers, village },
      stats: {
        totalKills: Math.max(prev.stats.totalKills, Number(cloud.stats?.totalKills) || 0),
        totalBossesDefeated: Math.max(
          prev.stats.totalBossesDefeated,
          Number(cloud.stats?.totalBossesDefeated) || 0
        ),
        levelsCompleted: Math.max(
          prev.stats.levelsCompleted,
          Number(cloud.stats?.levelsCompleted) || 0
        ),
      },
    });
    this.save();
  }

  exportForCloud() {
    return {
      unlockedLevel: this.data.unlockedLevel,
      currentLevel: this.data.currentLevel,
      credits: this.data.credits,
      totalStars: this.getTotalStars(),
      starsByLevel: this.data.starsByLevel,
      shopUnlocks: this.data.shopUnlocks,
      settings: { ...this.data.settings, freePlayUnlocked: false },
      stats: this.data.stats,
    };
  }

  getUnlockedLevel() {
    return this.data.settings.freePlayUnlocked ? 100 : this.data.unlockedLevel;
  }

  getCredits() {
    return this.data.credits || 0;
  }

  getStars(level) {
    return this.data.starsByLevel[String(level)] || 0;
  }

  getTotalStars() {
    return Object.values(this.data.starsByLevel).reduce((acc, s) => acc + (Number(s) || 0), 0);
  }

  // --- Desbloqueios da Armaria / Loja (EPIC-10) ---

  isTowerTierUnlocked(typeId, tierKey) {
    if (this.data.settings.freePlayUnlocked) return true;
    return Boolean(this.data.shopUnlocks.towers[getTowerUnlockKey(typeId, tierKey)]);
  }

  unlockTowerTier(typeId, tierKey, cost) {
    const key = getTowerUnlockKey(typeId, tierKey);
    if (this.data.shopUnlocks.towers[key]) return false;
    if (this.data.credits < cost) return false;
    this.data.credits -= cost;
    this.data.shopUnlocks.towers[key] = true;
    this.save();
    return true;
  }

  getVillageUpgradeRank(itemId) {
    return this.data.shopUnlocks.village[itemId] || 0;
  }

  upgradeVillageItem(itemId) {
    const def = VILLAGE_SHOP_ITEMS.find((i) => i.id === itemId);
    if (!def) return false;
    const currentRank = this.getVillageUpgradeRank(itemId);
    const nextRankDef = def.ranks[currentRank];
    if (!nextRankDef || this.data.credits < nextRankDef.cost) return false;

    this.data.credits -= nextRankDef.cost;
    this.data.shopUnlocks.village[itemId] = currentRank + 1;
    this.save();
    return true;
  }

  getShopBonusLives() {
    const rank = this.getVillageUpgradeRank('village_hp');
    if (rank <= 0) return 0;
    const def = VILLAGE_SHOP_ITEMS.find((i) => i.id === 'village_hp');
    return def?.ranks[rank - 1]?.value || 0;
  }

  getShopBonusStartingReis() {
    const rank = this.getVillageUpgradeRank('starting_reis');
    if (rank <= 0) return 0;
    const def = VILLAGE_SHOP_ITEMS.find((i) => i.id === 'starting_reis');
    return def?.ranks[rank - 1]?.value || 0;
  }

  getShopSellRefundRate() {
    const rank = this.getVillageUpgradeRank('sell_refund');
    if (rank <= 0) return 0.7;
    const def = VILLAGE_SHOP_ITEMS.find((i) => i.id === 'sell_refund');
    return def?.ranks[rank - 1]?.value || 0.7;
  }

  // --- Registro de Partidas ---

  recordVictory({ level, stars, kills = 0, bossKills = 0, livesRemaining = 0, durationSec = 0 }) {
    const key = String(level);
    const prevStars = this.data.starsByLevel[key] || 0;
    const isFirstClear = prevStars === 0;
    const creditsEarned = computeCreditsReward({ level, stars, prevStars, isFirstClear });

    if (stars > prevStars) {
      this.data.starsByLevel[key] = stars;
    }
    if (level >= this.data.unlockedLevel && level < 100) {
      this.data.unlockedLevel = level + 1;
    }
    this.data.currentLevel = Math.min(100, level + 1);
    this.data.credits += creditsEarned;
    this.data.stats.totalKills += kills;
    this.data.stats.totalBossesDefeated += bossKills;
    this.data.stats.levelsCompleted += 1;

    this.data.recentMatches.unshift({
      level,
      result: 'victory',
      wavesCleared: 10,
      stars,
      kills,
      bossKills,
      creditsEarned,
      livesRemaining,
      durationSec,
      playedAt: new Date().toISOString(),
    });
    this.data.recentMatches = this.data.recentMatches.slice(0, 30);

    this.save();
    return { creditsEarned, isFirstClear, newStars: Math.max(0, stars - prevStars) };
  }

  recordDefeat({ level, wavesCleared = 0, kills = 0, bossKills = 0, durationSec = 0 }) {
    this.data.stats.totalKills += kills;
    this.data.stats.totalBossesDefeated += bossKills;
    this.data.recentMatches.unshift({
      level,
      result: 'defeat',
      wavesCleared,
      stars: 0,
      kills,
      bossKills,
      creditsEarned: 0,
      livesRemaining: 0,
      durationSec,
      playedAt: new Date().toISOString(),
    });
    this.data.recentMatches = this.data.recentMatches.slice(0, 30);
    this.save();
  }

  setCurrentLevel(level) {
    this.data.currentLevel = Math.max(1, Math.min(100, level));
    this.save();
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }

  resetAll() {
    this.data = structuredClone(DEFAULT_SAVE);
    this.save();
  }
}
