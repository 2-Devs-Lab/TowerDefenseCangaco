import { sanitizeAchievements } from './security.mjs';

/**
 * Critério do Ranking Global (issue #75/#77):
 *
 * Pontuação = nível desbloqueado × 40
 *           + estrelas totais × 10   (3 estrelas por fase valem muito na dificuldade nova)
 *           + conquistas × 30
 *           + fases concluídas × 5
 *
 * Desempate: mais abates; persistindo o empate, quem alcançou primeiro
 * (updated_at mais antigo). A contagem de conquistas nunca vem de um número
 * solto do cliente: é derivada dos ids desbloqueados após a whitelist de
 * sanitizeAchievements.
 */

export const RANKING_WEIGHTS = {
  unlockedLevel: 40,
  totalStars: 10,
  achievementsCount: 30,
  levelsCompleted: 5,
};

export function countAchievements(achievements) {
  return Object.keys(sanitizeAchievements(achievements).unlocked).length;
}

export function rankingScore(row) {
  return (
    (Number(row.unlocked_level ?? row.unlockedLevel) || 0) * RANKING_WEIGHTS.unlockedLevel +
    (Number(row.total_stars ?? row.totalStars) || 0) * RANKING_WEIGHTS.totalStars +
    (Number(row.achievements_count ?? row.achievementsCount) || 0) *
      RANKING_WEIGHTS.achievementsCount +
    (Number(row.levels_completed ?? row.levelsCompleted) || 0) * RANKING_WEIGHTS.levelsCompleted
  );
}

/** Comparador equivalente ao ORDER BY do SQL, para testes e ordenação local. */
export function compareRankingRows(a, b) {
  const byScore = rankingScore(b) - rankingScore(a);
  if (byScore !== 0) return byScore;
  const byKills =
    (Number(b.total_kills ?? b.totalKills) || 0) - (Number(a.total_kills ?? a.totalKills) || 0);
  if (byKills !== 0) return byKills;
  return String(a.updated_at ?? '').localeCompare(String(b.updated_at ?? ''));
}

/** Expressão SQL da pontuação, espelhando rankingScore. */
export const RANKING_SCORE_SQL = `(
  p.unlocked_level * ${RANKING_WEIGHTS.unlockedLevel}
  + p.total_stars * ${RANKING_WEIGHTS.totalStars}
  + COALESCE(p.achievements_count, 0) * ${RANKING_WEIGHTS.achievementsCount}
  + p.levels_completed * ${RANKING_WEIGHTS.levelsCompleted}
)`;
