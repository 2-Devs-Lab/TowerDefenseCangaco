import { addDailyDays, getDailyDateString, isValidDailyDateString } from './DailyChallenge.js';

/**
 * Retenção: recompensa diária com sequência, missões semanais e pontos
 * do ranking semanal. Lógica pura compartilhada por cliente, testes e
 * servidor (anti-cheat): datas em America/Sao_Paulo, semana começando
 * na segunda-feira, tetos em tudo e nada de data futura.
 */

export const DAILY_REWARD_CREDITS = Object.freeze([15, 20, 25, 35, 45, 60, 90]);
export const WEEKLY_SCORE_CAP = 100_000;

export const WEEKLY_MISSIONS = Object.freeze([
  { id: 'vencer-3', icon: '🏆', name: 'Vencer 3 níveis', metric: 'wins', target: 3, reward: 60 },
  {
    id: 'abater-500',
    icon: '💀',
    name: 'Abater 500 cangaceiros',
    metric: 'kills',
    target: 500,
    reward: 60,
  },
  { id: 'poderes-5', icon: '🧨', name: 'Usar 5 poderes', metric: 'powers', target: 5, reward: 50 },
  {
    id: 'chefes-5',
    icon: '👑',
    name: 'Derrubar 5 chefes',
    metric: 'bosses',
    target: 5,
    reward: 70,
  },
  {
    id: 'desafio-2',
    icon: '📅',
    name: 'Concluir 2 desafios do dia',
    metric: 'daily',
    target: 2,
    reward: 50,
  },
]);

const METRIC_CAPS = { wins: 500, kills: 100_000, powers: 5_000, bosses: 5_000, daily: 14 };
const MISSION_IDS = new Set(WEEKLY_MISSIONS.map((m) => m.id));

function clampInt(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** Segunda-feira (AAAA-MM-DD) da semana de uma data civil. */
export function weekKeyForDate(dateStr) {
  if (!isValidDailyDateString(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=domingo
  const back = (dow + 6) % 7; // dias desde segunda
  return addDailyDays(dateStr, -back);
}

export function currentWeekKey(now = new Date()) {
  return weekKeyForDate(getDailyDateString(now));
}

export function emptyRetentionState(now = new Date()) {
  return {
    daily: { lastClaimDate: null, streak: 0, bestStreak: 0, totalClaims: 0 },
    week: {
      weekKey: currentWeekKey(now),
      score: 0,
      metrics: { wins: 0, kills: 0, powers: 0, bosses: 0, daily: 0 },
      claimedMissions: [],
    },
  };
}

function normalizeDaily(raw, today) {
  const out = { lastClaimDate: null, streak: 0, bestStreak: 0, totalClaims: 0 };
  if (!raw || typeof raw !== 'object') return out;
  if (isValidDailyDateString(raw.lastClaimDate) && raw.lastClaimDate <= today) {
    out.lastClaimDate = raw.lastClaimDate;
  }
  out.streak = out.lastClaimDate ? clampInt(raw.streak, 0, 3650) : 0;
  out.bestStreak = Math.max(out.streak, clampInt(raw.bestStreak, 0, 3650));
  out.totalClaims = clampInt(raw.totalClaims, 0, 100_000);
  return out;
}

function normalizeWeek(raw, today) {
  const thisWeek = weekKeyForDate(today);
  const out = emptyRetentionState(new Date(`${today}T12:00:00Z`)).week;
  if (!raw || typeof raw !== 'object') return out;
  // Semana passada/futura não vale: ranking e missões são da semana atual.
  if (raw.weekKey !== thisWeek) return out;
  out.score = clampInt(raw.score, 0, WEEKLY_SCORE_CAP);
  for (const metric of Object.keys(METRIC_CAPS)) {
    out.metrics[metric] = clampInt(raw.metrics?.[metric], 0, METRIC_CAPS[metric]);
  }
  out.claimedMissions = Array.isArray(raw.claimedMissions)
    ? [...new Set(raw.claimedMissions.filter((id) => MISSION_IDS.has(id)))]
    : [];
  return out;
}

export function normalizeRetentionState(raw, now = new Date()) {
  const today = getDailyDateString(now);
  return {
    daily: normalizeDaily(raw?.daily, today),
    week: normalizeWeek(raw?.week, today),
  };
}

/** Mescla sem regredir: maior sequência/reivindicações e progresso da semana. */
export function mergeRetentionStates(a, b, now = new Date()) {
  const left = normalizeRetentionState(a, now);
  const right = normalizeRetentionState(b, now);
  const dailyWinner =
    (right.daily.lastClaimDate || '') > (left.daily.lastClaimDate || '') ? right.daily : left.daily;
  const metrics = {};
  for (const metric of Object.keys(METRIC_CAPS)) {
    metrics[metric] = Math.max(left.week.metrics[metric], right.week.metrics[metric]);
  }
  return {
    daily: {
      ...dailyWinner,
      bestStreak: Math.max(left.daily.bestStreak, right.daily.bestStreak),
      totalClaims: Math.max(left.daily.totalClaims, right.daily.totalClaims),
    },
    week: {
      weekKey: left.week.weekKey,
      score: Math.max(left.week.score, right.week.score),
      metrics,
      claimedMissions: [...new Set([...left.week.claimedMissions, ...right.week.claimedMissions])],
    },
  };
}

export function dailyRewardForStreak(streak) {
  const idx = Math.min(DAILY_REWARD_CREDITS.length, Math.max(1, streak)) - 1;
  return DAILY_REWARD_CREDITS[idx];
}

/**
 * Estado da recompensa de hoje sem reivindicar: disponível, sequência
 * que resultaria e créditos. Sequência quebra se pulou um dia.
 */
export function dailyRewardStatus(state, now = new Date()) {
  const today = getDailyDateString(now);
  const daily = normalizeRetentionState(state, now).daily;
  const claimedToday = daily.lastClaimDate === today;
  const continues = daily.lastClaimDate === addDailyDays(today, -1);
  const nextStreak = claimedToday ? daily.streak : continues ? daily.streak + 1 : 1;
  return {
    today,
    claimedToday,
    streak: daily.streak,
    bestStreak: daily.bestStreak,
    nextStreak,
    reward: dailyRewardForStreak(nextStreak),
  };
}

/** Reivindica a recompensa do dia. Retorna novo estado ou null se já pegou. */
export function claimDailyReward(state, now = new Date()) {
  const status = dailyRewardStatus(state, now);
  if (status.claimedToday) return null;
  const next = normalizeRetentionState(state, now);
  next.daily = {
    lastClaimDate: status.today,
    streak: status.nextStreak,
    bestStreak: Math.max(next.daily.bestStreak, status.nextStreak),
    totalClaims: next.daily.totalClaims + 1,
  };
  return { state: next, credits: status.reward, streak: status.nextStreak };
}

/**
 * Registra evento da semana: métricas das missões + pontos do ranking
 * semanal. Eventos: victory{stars,kills,bosses}, defeat{kills,bosses},
 * power, daily{victory,kills}, coopVictory{kills}.
 */
export function recordRetentionEvent(state, event, now = new Date()) {
  const next = normalizeRetentionState(state, now);
  const kills = clampInt(event?.kills, 0, 5000);
  const bosses = clampInt(event?.bosses, 0, 20);
  let points = 0;
  if (event?.type === 'victory' || event?.type === 'coopVictory') {
    next.week.metrics.wins += 1;
    points += 100 + clampInt(event.stars, 0, 3) * 25;
  }
  if (event?.type === 'power') {
    next.week.metrics.powers += 1;
    points += 5;
  }
  if (event?.type === 'daily') {
    next.week.metrics.daily += 1;
    points += event.victory ? 80 : 30;
  }
  next.week.metrics.kills += kills;
  next.week.metrics.bosses += bosses;
  points += Math.floor(kills / 10) + bosses * 20;
  for (const metric of Object.keys(METRIC_CAPS)) {
    next.week.metrics[metric] = Math.min(METRIC_CAPS[metric], next.week.metrics[metric]);
  }
  next.week.score = Math.min(WEEKLY_SCORE_CAP, next.week.score + points);
  return { state: next, points };
}

export function weeklyMissionStatus(state, now = new Date()) {
  const week = normalizeRetentionState(state, now).week;
  return [...WEEKLY_MISSIONS]
    .sort(
      (a, b) => a.reward - b.reward || a.target - b.target || a.name.localeCompare(b.name, 'pt-BR')
    )
    .map((mission) => {
      const progress = Math.min(mission.target, week.metrics[mission.metric] || 0);
      return {
        ...mission,
        progress,
        done: progress >= mission.target,
        claimed: week.claimedMissions.includes(mission.id),
      };
    });
}

/** Reivindica missão semanal concluída. Null se incompleta/já reivindicada. */
export function claimWeeklyMission(state, missionId, now = new Date()) {
  const status = weeklyMissionStatus(state, now).find((m) => m.id === missionId);
  if (!status?.done || status.claimed) return null;
  const next = normalizeRetentionState(state, now);
  next.week.claimedMissions.push(missionId);
  return { state: next, credits: status.reward, mission: status };
}
