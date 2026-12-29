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
