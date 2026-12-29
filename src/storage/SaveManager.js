const STORAGE_KEY = 'volante_sertao_save_v1';

const DEFAULT_SAVE = {
  version: 1,
  unlockedLevel: 1,
  currentLevel: 1,
  starsByLevel: {},
  settings: {
    autoCall: false,
    defaultSpeed: 1,
    muted: false,
    freePlayUnlocked: false,
  },
  stats: {
    totalKills: 0,
    totalBossesDefeated: 0,
    levelsCompleted: 0,
  },
};

/**
 * Gerenciador de persistência em localStorage (TASK-08.1).
 * Tolera ambiente sem localStorage ou JSON corrompido sem quebrar o jogo.
 */
export class SaveManager {
  constructor() {
    this.data = this._load();
  }

  _load() {
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        settings: { ...DEFAULT_SAVE.settings, ...(parsed.settings || {}) },
        stats: { ...DEFAULT_SAVE.stats, ...(parsed.stats || {}) },
        starsByLevel: { ...(parsed.starsByLevel || {}) },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  save() {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignora erro de cota ou modo privado
    }
  }

  getUnlockedLevel() {
    return this.data.settings.freePlayUnlocked ? 100 : this.data.unlockedLevel;
  }

  getStars(level) {
    return this.data.starsByLevel[String(level)] || 0;
  }

  getTotalStars() {
    return Object.values(this.data.starsByLevel).reduce((acc, s) => acc + (Number(s) || 0), 0);
  }

  recordVictory({ level, stars, kills = 0, bossKills = 0 }) {
    const key = String(level);
    const prev = this.data.starsByLevel[key] || 0;
    if (stars > prev) {
      this.data.starsByLevel[key] = stars;
    }
    if (level >= this.data.unlockedLevel && level < 100) {
      this.data.unlockedLevel = level + 1;
    }
    this.data.currentLevel = Math.min(100, level + 1);
    this.data.stats.totalKills += kills;
    this.data.stats.totalBossesDefeated += bossKills;
    this.data.stats.levelsCompleted += 1;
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
