/**
 * Poderes consumíveis do Lampião Defense (issue #86).
 *
 * Módulo puro (sem DOM/Three): catálogo, preços em Créditos permanentes,
 * estoque persistido e validação compartilhados por cliente, testes e
 * anti-cheat do servidor. Poderes são comprados no acampamento (menu
 * pré-nível) e usados na batalha com um toque; o estoque é limitado para
 * não virar botão de vitória infinita.
 */

export const POWER_STOCK_CAP = 9;

export const POWER_DEFS = Object.freeze({
  chuva_de_balas: {
    id: 'chuva_de_balas',
    name: 'Chuva de Balas',
    icon: '🌧️',
    description: 'A volante inteira atira de uma vez: dano em todos os inimigos em campo.',
    creditCost: 45,
    cooldownSec: 20,
    // Dano escala com o nível para continuar relevante sem apagar chefes.
    damageBase: 90,
    damagePerLevel: 14,
    needsTarget: false,
  },
  poeira_do_sertao: {
    id: 'poeira_do_sertao',
    name: 'Poeira do Sertão',
    icon: '🌪️',
    description: 'Tempestade de poeira congela a horda por alguns segundos.',
    creditCost: 35,
    cooldownSec: 25,
    stunDuration: 3.2,
    slowFactor: 0.65,
    slowDuration: 5,
    needsTarget: false,
  },
  reforco_volante: {
    id: 'reforco_volante',
    name: 'Reforço da Volante',
    icon: '🐎',
    description: 'Soldados temporários entram atirando nos inimigos mais avançados.',
    creditCost: 50,
    cooldownSec: 30,
    durationSec: 12,
    shotsPerSec: 3,
    damageBase: 26,
    damagePerLevel: 4,
    needsTarget: false,
  },
  dinamite: {
    id: 'dinamite',
    name: 'Dinamite',
    icon: '🧨',
    description: 'Explosão enorme onde você tocar no mapa.',
    creditCost: 30,
    cooldownSec: 12,
    damageBase: 260,
    damagePerLevel: 38,
    aoeRadius: 3.4,
    needsTarget: true,
  },
  fogueira_sao_joao: {
    id: 'fogueira_sao_joao',
    name: 'Fogueira de São João',
    icon: '🔥',
    description: 'Acende uma fogueira no caminho que queima quem passar por ela.',
    creditCost: 40,
    cooldownSec: 25,
    durationSec: 10,
    aoeRadius: 2.6,
    burnDpsBase: 34,
    burnDpsPerLevel: 5,
    needsTarget: true,
  },
});

export function comparePowersByCost(a, b) {
  return a.creditCost - b.creditCost || a.name.localeCompare(b.name, 'pt-BR');
}

/** Feitiços sempre do mais barato ao mais caro (Armaria e barra de batalha). */
export const POWER_LIST = Object.freeze(Object.values(POWER_DEFS).sort(comparePowersByCost));
export const POWER_IDS = Object.freeze(POWER_LIST.map((p) => p.id));

function clampInt(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** Estoque válido: só ids do catálogo, inteiros entre 0 e o teto. */
export function normalizePowerStock(input) {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const stock = {};
  for (const id of POWER_IDS) {
    stock[id] = clampInt(raw[id], 0, POWER_STOCK_CAP);
  }
  return stock;
}

export function emptyPowerStock() {
  return normalizePowerStock({});
}

/** Mescla estoques sem regredir (nuvem × local): maior quantidade vence. */
export function mergePowerStocks(a, b) {
  const left = normalizePowerStock(a);
  const right = normalizePowerStock(b);
  const merged = {};
  for (const id of POWER_IDS) merged[id] = Math.max(left[id], right[id]);
  return merged;
}

/** Dano de um poder no nível dado (escala suave com a campanha). */
export function powerDamage(def, level = 1) {
  const lvl = Math.max(1, Math.min(120, Math.round(Number(level) || 1)));
  return Math.round((def.damageBase || 0) + (def.damagePerLevel || 0) * (lvl - 1));
}

export function powerBurnDps(def, level = 1) {
  const lvl = Math.max(1, Math.min(120, Math.round(Number(level) || 1)));
  return Math.round((def.burnDpsBase || 0) + (def.burnDpsPerLevel || 0) * (lvl - 1));
}
