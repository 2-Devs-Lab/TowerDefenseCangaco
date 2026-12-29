/**
 * Compra antecipada de personagens com Créditos permanentes.
 *
 * A liberação gratuita continua sendo a conquista de campanha. Pagar é um
 * atalho caro, pensado para exigir várias fases de economia: os preços
 * crescem com o nível/poder do personagem e o Lampião é o mais caro.
 * Módulo puro compartilhado por cliente, servidor e testes.
 */
export const CHARACTER_UNLOCK_CREDIT_COSTS = Object.freeze({
  arrependido: 650,
  luneta: 1100,
  sanfoneiro: 1400,
  cisterna: 1900,
  curandeira: 2400,
  lampiao: 4200,
});

export const PURCHASABLE_CHARACTER_IDS = Object.freeze(Object.keys(CHARACTER_UNLOCK_CREDIT_COSTS));

export function getCharacterUnlockCreditCost(typeId) {
  return CHARACTER_UNLOCK_CREDIT_COSTS[typeId] || 0;
}

/**
 * Desbloqueio por cangaceiros mortos (pedido do Ramon): abates viram moeda.
 * O saldo gastável é totalKills - killsSpent; liberar consome a meta.
 * Escala com o poder, Lampião bem mais caro. Alternativas que continuam
 * valendo: conquista de nível (grátis) e compra cara com Créditos.
 */
export const CHARACTER_UNLOCK_KILL_COSTS = Object.freeze({
  arrependido: 1000,
  luneta: 3000,
  sanfoneiro: 5000,
  cisterna: 8000,
  curandeira: 12000,
  lampiao: 20000,
});

export function getCharacterUnlockKillCost(typeId) {
  return CHARACTER_UNLOCK_KILL_COSTS[typeId] || 0;
}

/** Conquista gratuita de cada personagem comprável (nunca cobrar duplicado). */
export const CHARACTER_UNLOCK_ACHIEVEMENTS = Object.freeze({
  arrependido: 'nivel-10',
  luneta: 'nivel-25',
  sanfoneiro: 'nivel-35',
  cisterna: 'nivel-50',
  curandeira: 'nivel-65',
  lampiao: 'nivel-85',
});

/** Abates já gastos: inteiro são, nunca acima do total histórico. */
export function normalizeKillsSpent(killsSpent, totalKills) {
  const total = Math.max(0, Math.round(Number(totalKills) || 0));
  const spent = Math.round(Number(killsSpent) || 0);
  if (!Number.isFinite(spent)) return 0;
  return Math.max(0, Math.min(total, spent));
}

/** Saldo de abates gastáveis, separado do total histórico/ranking. */
export function killBalance(totalKills, killsSpent) {
  const total = Math.max(0, Math.round(Number(totalKills) || 0));
  return Math.max(0, total - normalizeKillsSpent(killsSpent, total));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Só personagens compráveis e somente `true` sobrevivem à normalização. */
export function normalizePurchasedCharacters(input) {
  const raw = isPlainObject(input) ? input : {};
  const purchased = {};
  for (const id of PURCHASABLE_CHARACTER_IDS) {
    if (raw[id] === true) purchased[id] = true;
  }
  return purchased;
}

/** Compra permanente nunca regride ao mesclar save local e nuvem. */
export function mergePurchasedCharacters(a, b) {
  return {
    ...normalizePurchasedCharacters(a),
    ...normalizePurchasedCharacters(b),
  };
}
