/**
 * Modificadores especiais ativados a cada 10 níveis (e variações pontuais na reta final).
 */
export const MODIFIERS = Object.freeze({
  dust_storm: {
    id: 'dust_storm',
    name: 'Tempestade de Poeira',
    shortLabel: 'Poeira (-12% Alcance)',
    description: 'Vento forte e poeira densa reduzem o alcance dos personagens em 12%.',
    towerRangeMultiplier: 0.88,
    dustIntensity: 3.2,
    icon: '🌪️',
    badgeColor: '#c97a2b',
  },
  bifurcated_path: {
    id: 'bifurcated_path',
    name: 'Rotas Bifurcadas',
    shortLabel: '2 Rotas Simultâneas',
    description: 'O bando divide-se por dois caminhos convergindo na vila e no poço.',
    bifurcated: true,
    icon: '🔀',
    badgeColor: '#8c4b9e',
  },
  mud_gravel: {
    id: 'mud_gravel',
    name: 'Trechos de Lama e Cascalho',
    shortLabel: 'Lama & Cascalho',
    description: 'Cascalho acelera invasores (+18%) e lama seca reduz efeito de lentidão (-25%).',
    hasTerrainZones: true,
    icon: '🪨',
    badgeColor: '#6f6532',
  },
  ballistic_resist: {
    id: 'ballistic_resist',
    name: 'Couro Curtido',
    shortLabel: '+25% Resist. Balística',
    description: 'Gibões reforçados reduzem dano balístico em 25%. Use Bacamarteiro e Canhão!',
    ballisticResistance: 0.25,
    icon: '🛡️',
    badgeColor: '#a6382b',
  },
});

const CYCLE_ORDER = ['dust_storm', 'bifurcated_path', 'mud_gravel', 'ballistic_resist'];

/**
 * Retorna o modificador ativo para o nível (ou null se for nível padrão).
 * Todos os múltiplos de 10 recebem modificador garantido em ciclo determinístico:
 * - 10, 50, 90: Tempestade de Poeira
 * - 20, 60, 100: Rotas Bifurcadas
 * - 30, 70: Lama e Cascalho
 * - 40, 80: Couro Curtido (Resistência Balística)
 * Nos blocos avançados (61–100), níveis terminados em 5 também trazem modificadores temáticos.
 */
export function getModifierForLevel(level) {
  if (level % 10 === 0) {
    const cycleIdx = (level / 10 - 1) % CYCLE_ORDER.length;
    return MODIFIERS[CYCLE_ORDER[cycleIdx]];
  }
  if (level >= 65 && level % 10 === 5) {
    const altIdx = Math.floor((level - 65) / 10) % CYCLE_ORDER.length;
    return MODIFIERS[CYCLE_ORDER[altIdx]];
  }
  return null;
}

/**
 * Habilidades ativas dos Chefes de Região (níveis múltiplos de 10: 10, 20, ..., 100).
 */
export const REGIONAL_BOSS_ABILITIES = Object.freeze([
  {
    id: 'shield',
    name: 'Escudo de Couro Benzido',
    description: 'Ativa escudo temporário que absorve dano por 4s.',
    cooldown: 9.5,
    duration: 4.0,
    shieldFraction: 0.28,
    color: 0xf6c945,
  },
  {
    id: 'haste',
    name: 'Grito de Guerra do Bando',
    description: 'Acelera aliados próximos em +38% por 4s.',
    cooldown: 8.5,
    duration: 4.0,
    radius: 4.5,
    speedBonus: 0.38,
    color: 0xe6452e,
  },
  {
    id: 'heal',
    name: 'Meizinha do Coiteiro',
    description: 'Cura a si mesmo e aliados próximos em área.',
    cooldown: 10.0,
    duration: 1.2,
    radius: 4.6,
    healFraction: 0.14,
    color: 0x4cd964,
  },
]);

const REGIONAL_BOSS_TITLES = [
  'Capitão Trovão da Caatinga',
  'Corisco das Pedras',
  'Diabo Loiro do Seridó',
  'Sertanejo de Ferro',
  'Bandeira Brava do Riacho',
  'Cascavel da Encosta',
  'Braseiro da Serra',
  'Sombra de Carvão',
  'Comandante da Muralha',
  'Rei Absoluto do Cangaço',
];

export function getRegionalBossConfig(level) {
  if (level % 10 !== 0) return null;
  const idx = Math.max(0, level / 10 - 1) % REGIONAL_BOSS_TITLES.length;
  const ability = REGIONAL_BOSS_ABILITIES[idx % REGIONAL_BOSS_ABILITIES.length];
  return {
    title: REGIONAL_BOSS_TITLES[idx],
    ability,
  };
}
