import {
  VILLAGE_SHOP_ITEMS,
  computeCreditsReward,
  getTowerUnlockKey,
} from '../campaign/ShopConfig.js';
import {
  computeDailyStreak,
  isBetterDailyResult,
  normalizeDailyResult,
  normalizeDailyResults,
} from '../core/DailyChallenge.js';
import {
  emptyAchievementState,
  evaluateAchievements,
  mergeAchievementStates,
  normalizeAchievementState,
  seedAchievementStatsFromSave,
} from '../core/Achievements.js';
import {
  POWER_DEFS,
  POWER_STOCK_CAP,
  emptyPowerStock,
  mergePowerStocks,
  normalizePowerStock,
} from '../core/Powers.js';
import {
  chooseMilestonePower,
  endlessCreditsEntitlement,
  isEndlessMilestone,
  mergeEndlessRecords,
  normalizeEndlessRecord,
} from '../core/EndlessMode.js';
import {
  CHARACTER_UNLOCK_ACHIEVEMENTS,
  getCharacterUnlockCreditCost,
  getCharacterUnlockKillCost,
  killBalance,
  mergePurchasedCharacters,
  normalizeKillsSpent,
  normalizePurchasedCharacters,
} from '../core/CharacterUnlocks.js';
import {
  claimDailyReward,
  claimWeeklyMission,
  dailyRewardStatus,
  emptyRetentionState,
  mergeRetentionStates,
  normalizeRetentionState,
  recordRetentionEvent,
  weeklyMissionStatus,
} from '../core/Retention.js';
import {
  COSMETICS,
  HERO_DEFS,
  TALENTS,
  cosmeticUnlocked,
  emptyProgressionState,
  heroDef,
  heroUnlocked,
  mergeProgressionStates,
  normalizeProgressionState,
  talentBonuses,
} from '../core/Expansion.js';
import { DEFAULT_SETTINGS, mergeSettings, normalizeSettings } from '../core/Gameplay.js';

const STORAGE_KEY = 'volante_sertao_save_v1';

const DEFAULT_SAVE = {
  version: 2,
  unlockedLevel: 1,
  currentLevel: 1,
  credits: 0,
  starsByLevel: {},
  shopUnlocks: {
    towers: {},
    characters: {},
    village: {
      village_hp: 0,
      starting_reis: 0,
      sell_refund: 0,
    },
  },
  settings: { ...DEFAULT_SETTINGS },
  stats: {
    totalKills: 0,
    // Abates já consumidos liberando personagens: saldo = total - gastos.
    killsSpent: 0,
    totalBossesDefeated: 0,
    levelsCompleted: 0,
  },
  recentMatches: [],
  achievements: emptyAchievementState(),
  dailyResults: {},
  powerStock: emptyPowerStock(),
  endlessRecord: normalizeEndlessRecord(null),
  retention: emptyRetentionState(),
  progression: emptyProgressionState(),
};

/**
 * Gerenciador de persistência em localStorage com migração v1 -> v2,
 * Créditos permanentes da Loja (EPIC-10) e sincronização com conta PostgreSQL (EPIC-11).
 */
export class SaveManager {
  constructor() {
    this.data = this._load();
    this._onChangeCallbacks = new Set();
    this._pendingAchievementToasts = [];
    // Conquistas justificadas por save antigo desbloqueiam de uma vez,
    // sem toast em massa: o resumo fica para a UI mostrar uma única vez.
    this.retroactiveAchievements = this.refreshAchievements();
    if (this.retroactiveAchievements.length > 0) this.save();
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
        characters: normalizePurchasedCharacters(parsed?.shopUnlocks?.characters),
        village: {
          ...base.shopUnlocks.village,
          ...(parsed?.shopUnlocks?.village || {}),
        },
      },
      settings: normalizeSettings(parsed?.settings),
      stats: {
        ...base.stats,
        ...(parsed?.stats || {}),
        totalKills: Math.max(0, Math.round(Number(parsed?.stats?.totalKills) || 0)),
        killsSpent: normalizeKillsSpent(
          parsed?.stats?.killsSpent,
          Math.max(0, Math.round(Number(parsed?.stats?.totalKills) || 0))
        ),
      },
      recentMatches: Array.isArray(parsed?.recentMatches) ? parsed.recentMatches.slice(0, 30) : [],
      achievements: normalizeAchievementState(parsed?.achievements),
      dailyResults: normalizeDailyResults(parsed?.dailyResults),
      powerStock: normalizePowerStock(parsed?.powerStock),
      endlessRecord: normalizeEndlessRecord(parsed?.endlessRecord),
      retention: normalizeRetentionState(parsed?.retention),
      progression: normalizeProgressionState(parsed?.progression),
    };
    merged.achievements = seedAchievementStatsFromSave(merged);
    merged.progression = normalizeProgressionState(
      merged.progression,
      merged.achievements.unlocked,
      merged.settings.freePlayUnlocked ? null : merged.stats.totalKills
    );
    merged.unlockedLevel = Math.max(
      1,
      Math.min(120, Math.round(Number(merged.unlockedLevel) || 1))
    );
    merged.currentLevel = Math.max(1, Math.min(120, Math.round(Number(merged.currentLevel) || 1)));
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
    const characters = mergePurchasedCharacters(
      prev.shopUnlocks.characters,
      cloud.shopUnlocks?.characters
    );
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
      shopUnlocks: { towers, characters, village },
      settings: mergeSettings(prev.settings, cloud.settings),
      achievements: mergeAchievementStates(prev.achievements, cloud.achievements),
      powerStock: mergePowerStocks(prev.powerStock, cloud.powerStock),
      endlessRecord: mergeEndlessRecords(prev.endlessRecord, cloud.endlessRecord),
      retention: mergeRetentionStates(prev.retention, cloud.retention),
      progression: mergeProgressionStates(
        prev.progression,
        cloud.progression,
        null,
        prev.settings.freePlayUnlocked
          ? null
          : Math.max(prev.stats.totalKills, Number(cloud.stats?.totalKills) || 0)
      ),
      stats: {
        totalKills: Math.max(prev.stats.totalKills, Number(cloud.stats?.totalKills) || 0),
        killsSpent: Math.max(prev.stats.killsSpent || 0, Number(cloud.stats?.killsSpent) || 0),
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
    const retroactive = this.refreshAchievements();
    if (retroactive.length > 0) {
      this.retroactiveAchievements = [...(this.retroactiveAchievements || []), ...retroactive];
    }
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
      settings: normalizeSettings({ ...this.data.settings, freePlayUnlocked: false }),
      stats: this.data.stats,
      achievements: normalizeAchievementState(this.data.achievements),
      powerStock: normalizePowerStock(this.data.powerStock),
      endlessRecord: normalizeEndlessRecord(this.data.endlessRecord),
      retention: normalizeRetentionState(this.data.retention),
      progression: normalizeProgressionState(
        this.data.progression,
        this.data.achievements.unlocked,
        this.data.stats.totalKills
      ),
    };
  }

  getUnlockedLevel() {
    return this.data.settings.freePlayUnlocked ? 120 : this.data.unlockedLevel;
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

  /**
   * Personagem liberado para construir: básicos sempre; os demais por
   * conquista de campanha ou compra antecipada cara com Créditos.
   * Modo Livre libera todos sem gravar compra.
   */
  isTowerUnlocked(def) {
    if (!def?.unlockAchievementId) return true;
    if (this.data.settings.freePlayUnlocked) return true;
    if (this.hasPurchasedCharacter(def.id)) return true;
    return Boolean(this.data.achievements.unlocked[def.unlockAchievementId]);
  }

  hasPurchasedCharacter(typeId) {
    return this.data.shopUnlocks.characters?.[typeId] === true;
  }

  /**
   * Compra antecipada de personagem bloqueado. Não cobra de novo se já
   * liberado por conquista/compra/Modo Livre e não vende sem saldo.
   */
  buyCharacter(typeId) {
    const cost = getCharacterUnlockCreditCost(typeId);
    if (!cost) return { ok: false, reason: 'not-purchasable', cost: 0, credits: this.getCredits() };
    if (this.data.settings.freePlayUnlocked || this.hasPurchasedCharacter(typeId)) {
      return { ok: false, reason: 'already-unlocked', cost, credits: this.getCredits() };
    }
    // Conquista correspondente já libera de graça: nunca cobrar duplicado.
    const achievementId = CHARACTER_UNLOCK_ACHIEVEMENTS[typeId];
    if (achievementId && this.data.achievements.unlocked[achievementId]) {
      return { ok: false, reason: 'already-unlocked', cost, credits: this.getCredits() };
    }
    if (this.data.credits < cost) {
      return {
        ok: false,
        reason: 'insufficient-credits',
        cost,
        credits: this.getCredits(),
        missing: cost - this.getCredits(),
      };
    }
    this.data.credits -= cost;
    this.data.shopUnlocks.characters = normalizePurchasedCharacters({
      ...this.data.shopUnlocks.characters,
      [typeId]: true,
    });
    this.data.achievements.stats.shopPurchases += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return { ok: true, reason: 'purchased', cost, credits: this.getCredits() };
  }

  /** Saldo de cangaceiros mortos gastáveis (total histórico menos gastos). */
  getKillBalance() {
    return killBalance(this.data.stats.totalKills, this.data.stats.killsSpent);
  }

  /**
   * Libera personagem consumindo abates (meta do Ramon: 1.000, 3.000…).
   * Não cobra de novo se já liberado por conquista/compra/Modo Livre.
   * O total histórico e o ranking não mudam: só o saldo cai.
   */
  unlockCharacterWithKills(typeId) {
    const cost = getCharacterUnlockKillCost(typeId);
    const balance = this.getKillBalance();
    if (!cost) return { ok: false, reason: 'not-purchasable', cost: 0, balance };
    if (this.data.settings.freePlayUnlocked || this.hasPurchasedCharacter(typeId)) {
      return { ok: false, reason: 'already-unlocked', cost, balance };
    }
    const achievementId = CHARACTER_UNLOCK_ACHIEVEMENTS[typeId];
    if (achievementId && this.data.achievements.unlocked[achievementId]) {
      return { ok: false, reason: 'already-unlocked', cost, balance };
    }
    if (balance < cost) {
      return { ok: false, reason: 'insufficient-kills', cost, balance, missing: cost - balance };
    }
    this.data.stats.killsSpent = normalizeKillsSpent(
      (this.data.stats.killsSpent || 0) + cost,
      this.data.stats.totalKills
    );
    this.data.shopUnlocks.characters = normalizePurchasedCharacters({
      ...this.data.shopUnlocks.characters,
      [typeId]: true,
    });
    this.data.achievements.stats.shopPurchases += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return { ok: true, reason: 'unlocked', cost, balance: this.getKillBalance() };
  }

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
    if (!this.data.settings.freePlayUnlocked) this.data.achievements.stats.shopPurchases += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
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
    if (!this.data.settings.freePlayUnlocked) this.data.achievements.stats.shopPurchases += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return true;
  }

  getShopBonusLives() {
    const rank = this.getVillageUpgradeRank('village_hp');
    if (rank <= 0) return this.getTalentBonuses().bonusLives;
    const def = VILLAGE_SHOP_ITEMS.find((i) => i.id === 'village_hp');
    return (def?.ranks[rank - 1]?.value || 0) + this.getTalentBonuses().bonusLives;
  }

  getShopBonusStartingReis() {
    const rank = this.getVillageUpgradeRank('starting_reis');
    if (rank <= 0) return this.getTalentBonuses().startingReis;
    const def = VILLAGE_SHOP_ITEMS.find((i) => i.id === 'starting_reis');
    return (def?.ranks[rank - 1]?.value || 0) + this.getTalentBonuses().startingReis;
  }

  getShopSellRefundRate() {
    const rank = this.getVillageUpgradeRank('sell_refund');
    const base =
      rank <= 0
        ? 0.7
        : VILLAGE_SHOP_ITEMS.find((i) => i.id === 'sell_refund')?.ranks[rank - 1]?.value || 0.7;
    return Math.min(0.95, base + this.getTalentBonuses().sellRefundBonus);
  }

  // --- Poderes consumíveis (issue #86) ---

  getPowerStock(powerId) {
    return this.data.powerStock[powerId] || 0;
  }

  /** Compra 1 poder com Créditos permanentes. Retorna false sem saldo/estoque cheio. */
  buyPower(powerId) {
    const def = POWER_DEFS[powerId];
    if (!def) return false;
    if (this.getPowerStock(powerId) >= POWER_STOCK_CAP) return false;
    if (this.data.credits < def.creditCost) return false;
    this.data.credits -= def.creditCost;
    this.data.powerStock[powerId] = this.getPowerStock(powerId) + 1;
    if (!this.data.settings.freePlayUnlocked) {
      this.data.achievements.stats.powersPurchased += 1;
      this._pendingAchievementToasts.push(...this.refreshAchievements());
    }
    this.save();
    return true;
  }

  /**
   * Consome 1 poder do estoque ao usar em batalha.
   * Modo Livre usa sem gastar estoque nem gravar conquista.
   */
  consumePower(powerId) {
    if (!POWER_DEFS[powerId]) return false;
    if (this.data.settings.freePlayUnlocked) return true;
    if (this.getPowerStock(powerId) <= 0) return false;
    this.data.powerStock[powerId] -= 1;
    this._recordRetention({ type: 'power' });
    this.data.achievements.stats.powersUsed += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return true;
  }

  /** Espelha localmente o poder baixado pelo servidor no coop. */
  mirrorCoopPowerUsed(powerId) {
    if (!POWER_DEFS[powerId] || this.data.settings.freePlayUnlocked) return;
    this.data.powerStock[powerId] = Math.max(0, this.getPowerStock(powerId) - 1);
    this._recordRetention({ type: 'power' });
    this.data.achievements.stats.powersUsed += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
  }

  getEndlessRecord() {
    return normalizeEndlessRecord(this.data.endlessRecord);
  }

  /**
   * Onda sem limites sobrevivida: paga o delta de créditos da corrida
   * (anti-farm sublinear com teto) e, a cada 25 ondas, concede 1 poder
   * ao estoque. Modo Livre não grava recorde, créditos nem prêmio.
   * `state` é o estado da corrida {level, wavesSurvived, creditsAwarded}.
   */
  recordEndlessWave(state, random = Math.random) {
    const result = { creditsDelta: 0, milestonePower: null, milestoneCredits: 0 };
    if (this.data.settings.freePlayUnlocked) return result;
    const entitlement = endlessCreditsEntitlement(state.level, state.wavesSurvived);
    result.creditsDelta = Math.max(0, entitlement - (state.creditsAwarded || 0));
    if (result.creditsDelta > 0) {
      state.creditsAwarded = entitlement;
      this.data.credits += result.creditsDelta;
      this.data.achievements.stats.totalCreditsEarned += result.creditsDelta;
    }
    if (isEndlessMilestone(state.wavesSurvived)) {
      const def = chooseMilestonePower(this.data.powerStock, random);
      if (def) {
        this.data.powerStock[def.id] = this.getPowerStock(def.id) + 1;
        result.milestonePower = def;
      } else {
        // Estoques cheios: o prêmio vira créditos para não se perder.
        result.milestoneCredits = 20;
        this.data.credits += 20;
        this.data.achievements.stats.totalCreditsEarned += 20;
      }
    }
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return result;
  }

  /** Encerra a corrida sem limites gravando o recorde (nunca regride). */
  recordEndlessRun({ level, wavesSurvived }) {
    const record = this.getEndlessRecord();
    if (this.data.settings.freePlayUnlocked) return { record, isNewRecord: false };
    const waves = Math.max(0, Math.round(wavesSurvived) || 0);
    const isNewRecord = waves > record.bestWaves;
    this.data.endlessRecord = normalizeEndlessRecord({
      bestWaves: Math.max(record.bestWaves, waves),
      bestLevel: isNewRecord ? level : record.bestLevel,
      runs: record.runs + 1,
      totalWaves: record.totalWaves + waves,
    });
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return { record: this.getEndlessRecord(), isNewRecord };
  }

  // --- Registro de Partidas ---

  // --- Retenção: recompensa diária, missões e ranking semanal ---
  getDailyRewardStatus() {
    return dailyRewardStatus(this.data.retention);
  }
  getWeeklyMissions() {
    return weeklyMissionStatus(this.data.retention);
  }
  getWeeklyScore() {
    return normalizeRetentionState(this.data.retention).week.score;
  }
  claimDailyReward() {
    if (this.data.settings.freePlayUnlocked) return null;
    const claimed = claimDailyReward(this.data.retention);
    if (!claimed) return null;
    this.data.retention = claimed.state;
    this.data.credits += claimed.credits;
    this.data.achievements.stats.totalCreditsEarned += claimed.credits;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return claimed;
  }
  claimWeeklyMission(missionId) {
    if (this.data.settings.freePlayUnlocked) return null;
    const claimed = claimWeeklyMission(this.data.retention, missionId);
    if (!claimed) return null;
    this.data.retention = claimed.state;
    this.data.credits += claimed.credits;
    this.data.achievements.stats.totalCreditsEarned += claimed.credits;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return claimed;
  }
  _recordRetention(event) {
    if (this.data.settings.freePlayUnlocked) return;
    this.data.retention = recordRetentionEvent(this.data.retention, event).state;
  }

  getProgression() {
    return normalizeProgressionState(
      this.data.progression,
      this.data.achievements.unlocked,
      this.data.settings.freePlayUnlocked ? null : this.data.stats.totalKills
    );
  }
  getHeroes() {
    const state = this.getProgression().heroes;
    return HERO_DEFS.map((def) => ({
      ...def,
      unlocked: heroUnlocked(def, this.data.stats.totalKills, this.data.settings.freePlayUnlocked),
      selected: state.selectedId === def.id,
      missingKills: Math.max(0, def.unlockKills - this.data.stats.totalKills),
    }));
  }
  getSelectedHero() {
    const state = this.getProgression().heroes;
    const def = heroDef(state.selectedId);
    return heroUnlocked(def, this.data.stats.totalKills, this.data.settings.freePlayUnlocked)
      ? def
      : HERO_DEFS[0];
  }
  selectHero(heroId) {
    const def = HERO_DEFS.find((h) => h.id === heroId);
    if (!def) return { ok: false, reason: 'unknown' };
    if (!heroUnlocked(def, this.data.stats.totalKills, this.data.settings.freePlayUnlocked)) {
      return {
        ok: false,
        reason: 'locked',
        missingKills: def.unlockKills - this.data.stats.totalKills,
        hero: def,
      };
    }
    const state = this.getProgression();
    this.data.progression = {
      ...state,
      heroes: {
        selectedId: def.id,
        unlockedIds: this.getHeroes()
          .filter((h) => h.unlocked)
          .map((h) => h.id),
        updatedAt: Date.now(),
      },
    };
    this.save();
    return { ok: true, hero: def };
  }
  getTalentBonuses() {
    return talentBonuses(this.getProgression());
  }
  buyTalent(talentId) {
    const def = TALENTS.find((t) => t.id === talentId);
    if (!def) return { ok: false, reason: 'unknown' };
    const state = this.getProgression();
    if (state.talents.includes(talentId)) return { ok: false, reason: 'owned' };
    if (def.requires && !state.talents.includes(def.requires))
      return { ok: false, reason: 'requires', requires: def.requires };
    if (this.data.settings.freePlayUnlocked) return { ok: false, reason: 'free-play' };
    if (this.data.credits < def.cost)
      return { ok: false, reason: 'insufficient-credits', missing: def.cost - this.data.credits };
    this.data.credits -= def.cost;
    this.data.progression = normalizeProgressionState(
      { ...state, talents: [...state.talents, talentId] },
      this.data.achievements.unlocked,
      this.data.settings.freePlayUnlocked ? null : this.data.stats.totalKills
    );
    this.data.achievements.stats.shopPurchases += 1;
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
    return { ok: true, talent: def, credits: this.data.credits };
  }
  /** Equipa; tocar de novo no item equipado desequipa (volta ao padrão). */
  equipCosmetic(cosmeticId) {
    const state = this.getProgression();
    if (!cosmeticId) {
      this.data.progression = {
        ...state,
        cosmetics: { equippedHat: null, equippedSkin: null, updatedAt: Date.now() },
      };
      this.save();
      return { ok: true, equipped: false };
    }
    const def = COSMETICS.find((c) => c.id === cosmeticId);
    if (!def || !cosmeticUnlocked(def, this.data.achievements.unlocked))
      return { ok: false, reason: 'locked' };
    const key = def.kind === 'hat' ? 'equippedHat' : 'equippedSkin';
    const equipped = state.cosmetics[key] !== cosmeticId;
    this.data.progression = normalizeProgressionState(
      {
        ...state,
        cosmetics: {
          ...state.cosmetics,
          [key]: equipped ? cosmeticId : null,
          updatedAt: Date.now(),
        },
      },
      this.data.achievements.unlocked,
      this.data.settings.freePlayUnlocked ? null : this.data.stats.totalKills
    );
    this.save();
    return { ok: true, cosmetic: def, equipped };
  }

  recordVictory({
    level,
    stars,
    kills = 0,
    bossKills = 0,
    livesRemaining = 0,
    maxLives = 0,
    speed = 1,
    durationSec = 0,
  }) {
    const key = String(level);
    const prevStars = this.data.starsByLevel[key] || 0;
    const isFirstClear = prevStars === 0;
    const creditsEarned = computeCreditsReward({ level, stars, prevStars, isFirstClear });

    if (stars > prevStars) {
      this.data.starsByLevel[key] = stars;
    }
    if (level >= this.data.unlockedLevel && level < 120) {
      this.data.unlockedLevel = level + 1;
    }
    this.data.currentLevel = Math.min(120, level + 1);
    this.data.credits += creditsEarned;
    this.data.stats.totalKills += kills;
    this.data.stats.totalBossesDefeated += bossKills;
    this.data.stats.levelsCompleted += 1;
    this.data.achievements.stats.totalCreditsEarned += creditsEarned;
    if (maxLives > 0 && livesRemaining >= maxLives) {
      this.data.achievements.stats.perfectVictories += 1;
    }
    if (Number(speed) >= 4) this.data.achievements.stats.victoriesAtSpeed4 += 1;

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

    this._recordRetention({ type: 'victory', stars, kills, bosses: bossKills });
    const newAchievements = this.refreshAchievements();
    this.save();
    return {
      creditsEarned,
      isFirstClear,
      newStars: Math.max(0, stars - prevStars),
      newAchievements,
    };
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
    this._recordRetention({ type: 'defeat', kills, bosses: bossKills });
    this._pendingAchievementToasts.push(...this.refreshAchievements());
    this.save();
  }

  // --- Conquistas (issue #75) ---

  /**
   * Desbloqueia conquistas já atingidas e retorna as novas (para toast).
   * No Modo Livre nada desbloqueia nem grava.
   */
  refreshAchievements(now = new Date()) {
    if (this.data.settings.freePlayUnlocked) return [];
    const { newlyReached } = evaluateAchievements(this.data);
    const unlockedAt = now.toISOString();
    for (const item of newlyReached) {
      this.data.achievements.unlocked[item.id] = unlockedAt;
    }
    return newlyReached;
  }

  getAchievements() {
    return evaluateAchievements(this.data);
  }

  /** Consome o resumo retroativo para a UI mostrar uma única vez. */
  /** Conquistas novas aguardando toast (compras e ações de torre). */
  takePendingAchievementToasts() {
    const list = this._pendingAchievementToasts;
    this._pendingAchievementToasts = [];
    return list;
  }

  takeRetroactiveAchievements() {
    const list = this.retroactiveAchievements || [];
    this.retroactiveAchievements = [];
    return list;
  }

  _noteAchievementStat(mutator) {
    if (this.data.settings.freePlayUnlocked) return [];
    mutator(this.data.achievements.stats);
    const newAchievements = this.refreshAchievements();
    this._pendingAchievementToasts.push(...newAchievements);
    this.save();
    return newAchievements;
  }

  /** Coop (issue #90): registra partida/vitória/sem limites nas conquistas. */
  noteCoopMatch({
    players = 1,
    victory = false,
    endlessWaves = 0,
    creditsEarned = 0,
    countMatch = true,
    kills = 0,
  } = {}) {
    if (this.data.settings.freePlayUnlocked) return [];
    // Abates do coop entram no total e no saldo de desbloqueio.
    this.data.stats.totalKills += Math.max(0, Math.round(Number(kills) || 0));
    const stats = this.data.achievements.stats;
    if (countMatch) stats.coopMatchesPlayed += 1;
    if (victory) stats.coopVictories += 1;
    stats.coopMaxPlayers = Math.max(stats.coopMaxPlayers, Math.min(10, Math.round(players) || 1));
    stats.coopEndlessBestWaves = Math.max(
      stats.coopEndlessBestWaves,
      Math.max(0, Math.round(endlessWaves) || 0)
    );
    if (creditsEarned > 0) {
      this.data.credits += Math.round(creditsEarned);
      stats.totalCreditsEarned += Math.round(creditsEarned);
    }
    if (victory) this._recordRetention({ type: 'coopVictory', kills });
    const newAchievements = this.refreshAchievements();
    this._pendingAchievementToasts.push(...newAchievements);
    this.save();
    return newAchievements;
  }

  noteTowerBuilt(typeId) {
    return this._noteAchievementStat((stats) => {
      stats.towersBuilt += 1;
      if (!stats.towerTypesBuilt.includes(typeId)) stats.towerTypesBuilt.push(typeId);
      stats.maxTowerLevel = Math.max(stats.maxTowerLevel, 1);
    });
  }

  noteTowerUpgraded(level) {
    return this._noteAchievementStat((stats) => {
      stats.maxTowerLevel = Math.max(stats.maxTowerLevel, Number(level) || 0);
    });
  }

  noteSpecialization() {
    return this._noteAchievementStat((stats) => {
      stats.specializations += 1;
      stats.maxTowerLevel = Math.max(stats.maxTowerLevel, 4);
    });
  }

  noteOvercharge(rank) {
    return this._noteAchievementStat((stats) => {
      stats.maxOverchargeRank = Math.max(stats.maxOverchargeRank, Number(rank) || 0);
    });
  }

  // --- Desafio Diário (issue #76) ---

  getDailyResult(date) {
    return this.data.dailyResults[date] || null;
  }

  /**
   * Registra o fim de um Desafio do Dia sem tocar na campanha:
   * guarda só o melhor resultado da data e alimenta as conquistas
   * específicas (participação, vitória e sequência de dias).
   */
  recordDailyResult(rawResult) {
    const result = normalizeDailyResult(rawResult);
    if (!result || this.data.settings.freePlayUnlocked) {
      return {
        best: result ? this.getDailyResult(result.date) : null,
        isNewBest: false,
        newAchievements: [],
      };
    }
    // Abates do desafio contam para o saldo (sem tocar na campanha).
    this.data.stats.totalKills += Math.max(0, Math.round(Number(result.kills) || 0));
    const previous = this.getDailyResult(result.date);
    const attempts = (previous?.attempts || 0) + 1;
    const candidate = { ...result, attempts, playedAt: new Date().toISOString() };
    const isNewBest = isBetterDailyResult(candidate, previous);
    this.data.dailyResults[result.date] = isNewBest ? candidate : { ...previous, attempts };

    const results = Object.values(this.data.dailyResults);
    const stats = this.data.achievements.stats;
    stats.dailyChallengesPlayed = results.length;
    stats.dailyChallengesWon = results.filter((r) => r.result === 'victory').length;
    stats.maxDailyStreak = Math.max(
      stats.maxDailyStreak,
      computeDailyStreak(this.data.dailyResults)
    );

    this._recordRetention({
      type: 'daily',
      victory: result.result === 'victory',
      kills: result.kills,
    });
    const newAchievements = this.refreshAchievements();
    this.save();
    return { best: this.data.dailyResults[result.date], isNewBest, newAchievements };
  }

  setCurrentLevel(level) {
    this.data.currentLevel = Math.max(1, Math.min(120, level));
    this.save();
  }

  updateSettings(partial) {
    this.data.settings = normalizeSettings({
      ...this.data.settings,
      ...partial,
      settingsUpdatedAt: Date.now(),
    });
    this.save();
    return this.data.settings;
  }

  resetAll() {
    this.data = structuredClone(DEFAULT_SAVE);
    this.save();
  }
}
