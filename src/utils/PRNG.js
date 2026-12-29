/**
 * Gerador pseudoaleatório determinístico (Mulberry32).
 * Garante que o mesmo nível/onda gere sempre o mesmo mapa, props e composição.
 */
export class PRNG {
  /**
   * @param {number} seed Semente numérica inteira
   */
  constructor(seed = 1) {
    this.initialSeed = seed >>> 0;
    this._state = this.initialSeed || 1;
  }

  /**
   * Retorna número determinístico em [0, 1).
   * @returns {number}
   */
  next() {
    let t = (this._state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Número decimal em [min, max).
   */
  range(min, max) {
    return min + (max - min) * this.next();
  }

  /**
   * Inteiro inclusivo em [min, max].
   */
  int(min, max) {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    return Math.floor(this.next() * (hi - lo + 1)) + lo;
  }

  /**
   * Retorna true com probabilidade p em [0, 1].
   */
  chance(probability) {
    return this.next() < probability;
  }

  /**
   * Escolhe um elemento aleatório de um array não vazio.
   */
  pick(list) {
    if (!list || list.length === 0) return undefined;
    return list[Math.floor(this.next() * list.length)];
  }

  /**
   * Retorna cópia embaralhada (Fisher-Yates) sem mutar o array original.
   */
  shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /**
   * Cria um sub-gerador derivado com sal determinístico.
   */
  fork(salt = 1) {
    const mixed = Math.imul(this.initialSeed ^ (salt >>> 0), 2654435761) >>> 0;
    return new PRNG(mixed || 1);
  }
}

/**
 * Helper padrão de seed por nível e onda (campanha 100 × 10).
 */
export function levelSeed(level, wave = 0) {
  return (level * 7919 + wave * 104729 + 1337) >>> 0;
}
