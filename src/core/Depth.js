/**
 * Profundidade: identidade jogável dos biomas e sinergias entre
 * personagens próximos. Lógica pura para cliente, simulação e testes.
 *
 * Bioma não é só cor: cada um favorece um estilo e cobra outro, sem
 * mudar a régua extrema-mas-justa (bônus e custos pequenos e legíveis).
 */
export const BIOME_GAMEPLAY = Object.freeze({
  caatinga_seca: {
    id: 'caatinga_seca',
    icon: '☀️',
    name: 'Sol Rachando',
    description: 'Calor seco: balístico +8% de dano, invasores +3% de velocidade.',
    damageByType: { ballistic: 1.08 },
    enemySpeedMultiplier: 1.03,
    terrainZones: [],
  },
  pedra_serido: {
    id: 'pedra_serido',
    icon: '🪨',
    name: 'Eco do Cânion',
    description: 'Pedra devolve o estrondo: explosivo e perfuração +10% de dano.',
    damageByType: { explosive: 1.1, pierce: 1.1 },
    enemySpeedMultiplier: 1,
    terrainZones: [{ type: 'gravel', routeIndex: 0, tStart: 0.42, tEnd: 0.58 }],
  },
  encosta_riacho: {
    id: 'encosta_riacho',
    icon: '💧',
    name: 'Leito do Riacho',
    description: 'Lama no caminho e controle +20% mais forte.',
    damageByType: { control: 1.2, support: 1.1 },
    enemySpeedMultiplier: 1,
    terrainZones: [
      { type: 'mud', routeIndex: 0, tStart: 0.25, tEnd: 0.44 },
      { type: 'gravel', routeIndex: 0, tStart: 0.6, tEnd: 0.78 },
    ],
  },
  serra_queimada: {
    id: 'serra_queimada',
    icon: '🔥',
    name: 'Cinza Quente',
    description: 'Queimadura +25% e explosivo +5%, mas a horda vem +4% rápida.',
    damageByType: { explosive: 1.05 },
    burnMultiplier: 1.25,
    enemySpeedMultiplier: 1.04,
    terrainZones: [],
  },
  fortaleza_sertao: {
    id: 'fortaleza_sertao',
    icon: '🏰',
    name: 'Muralha do Sertão',
    description: 'Posição fortificada: perfuração +12% e alcance +4%.',
    damageByType: { pierce: 1.12 },
    rangeMultiplier: 1.04,
    enemySpeedMultiplier: 1,
    terrainZones: [],
  },
});

export function getBiomeGameplay(biomeId) {
  return BIOME_GAMEPLAY[biomeId] || BIOME_GAMEPLAY.caatinga_seca;
}

export function biomeDamageMultiplier(biomeId, damageType) {
  return getBiomeGameplay(biomeId).damageByType?.[damageType] || 1;
}

/**
 * Sinergias por proximidade (raio em unidades de mundo). Cada par vale
 * uma vez por personagem, sem empilhar o mesmo bônus várias vezes.
 */
export const SYNERGIES = Object.freeze([
  {
    id: 'forro-da-cura',
    icon: '🪗',
    name: 'Forró da Cura',
    pair: ['sanfoneiro', 'curandeira'],
    radius: 3.2,
    description: 'Sanfona e Curandeira juntas: cura da vila +50%.',
    healMultiplier: 1.5,
  },
  {
    id: 'olho-e-fole',
    icon: '🔭',
    name: 'Olho e Fole',
    pair: ['luneta', 'sanfoneiro'],
    radius: 3.4,
    description: 'Luneta perto da Sanfona: +10% de dano.',
    damageMultiplier: 1.1,
    appliesTo: 'luneta',
  },
  {
    id: 'laco-e-polvora',
    icon: '🪢',
    name: 'Laço e Pólvora',
    pair: ['lacador', 'bacamarte'],
    radius: 3.0,
    description: 'Bacamarte perto do Vaqueiro: +12% de dano em área.',
    damageMultiplier: 1.12,
    appliesTo: 'bacamarte',
  },
  {
    id: 'reza-e-agua',
    icon: '🙏',
    name: 'Reza e Água Benta',
    pair: ['beato', 'cisterna'],
    radius: 3.0,
    description: 'Beato perto da Cisterna: lentidão +15% mais forte.',
    slowMultiplier: 1.15,
    appliesTo: 'cisterna',
  },
  {
    id: 'guarda-do-rei',
    icon: '👑',
    name: 'Guarda do Rei',
    pair: ['lampiao', 'volante'],
    radius: 3.4,
    description: 'Volante perto do Lampião: +15% de cadência.',
    fireRateMultiplier: 1.15,
    appliesTo: 'volante',
  },
]);

/**
 * Bônus de sinergia de um personagem dado o elenco em campo.
 * towers: [{typeId,x,z}] (aceita também {def:{id}}).
 */
export function synergyBonusFor(tower, towers = []) {
  const typeId = tower?.typeId || tower?.def?.id;
  const bonus = {
    damageMultiplier: 1,
    fireRateMultiplier: 1,
    healMultiplier: 1,
    slowMultiplier: 1,
    active: [],
  };
  if (!typeId) return bonus;
  for (const synergy of SYNERGIES) {
    if (!synergy.pair.includes(typeId)) continue;
    if (synergy.appliesTo && synergy.appliesTo !== typeId) continue;
    const partnerId = synergy.pair.find((id) => id !== typeId);
    const near = towers.some((other) => {
      if (other === tower) return false;
      const otherId = other?.typeId || other?.def?.id;
      if (otherId !== partnerId) return false;
      return Math.hypot(other.x - tower.x, other.z - tower.z) <= synergy.radius;
    });
    if (!near) continue;
    bonus.damageMultiplier *= synergy.damageMultiplier || 1;
    bonus.fireRateMultiplier *= synergy.fireRateMultiplier || 1;
    bonus.healMultiplier *= synergy.healMultiplier || 1;
    bonus.slowMultiplier *= synergy.slowMultiplier || 1;
    bonus.active.push(synergy.id);
  }
  return bonus;
}
