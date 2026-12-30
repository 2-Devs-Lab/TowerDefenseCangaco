import { PRNG, levelSeed } from '../utils/PRNG.js';
import { getBiomeForLevel } from '../scene/BiomeConfig.js';
import { getStartingReis } from './BalanceCurves.js';
import { getBiomeGameplay } from '../core/Depth.js';
import { MODIFIERS, getModifierForLevel, getRegionalBossConfig } from './Modifiers.js';
import { chapterTwoMap } from '../core/Expansion.js';

const PLACE_PREFIXES = [
  'Trilha',
  'Passagem',
  'Cânion',
  'Boqueirão',
  'Vereda',
  'Lajedo',
  'Encruzilhada',
  'Desfiladeiro',
  'Riacho',
  'Trincheira',
];

const PLACE_SUFFIXES = [
  'do Mandacaru',
  'da Asa Branca',
  'do Seridó',
  'do Sol Forte',
  'da Pedra Branca',
  'do Xique-Xique',
  'da Serra Vermelha',
  'do Poço Fundo',
  'da Caatinga',
  'do Juazeiro',
];

/**
 * Arquétipos de rotas não auto-intersectantes (coordenadas em mundo [-9.5..9.5]).
 * O gerador aplica pequenas perturbações determinísticas + espelhamento para criar
 * 100 mapas distintos e sempre 100% jogáveis com amplo espaço para torres.
 */
const SINGLE_PATH_TEMPLATES = [
  // S-Curve clássico (estilo imagem de referência!)
  [
    [-9.6, -5.2],
    [-5.6, -5.0],
    [-5.0, 0.5],
    [-4.4, 5.6],
    [-0.5, 5.5],
    [-0.1, 0.0],
    [0.4, -5.6],
    [4.6, -5.4],
    [5.2, 0.4],
    [6.0, 4.8],
    [8.8, 4.8],
  ],
  // Ferradura Dupla
  [
    [-9.6, 5.4],
    [-5.5, 5.2],
    [-5.2, -4.8],
    [-0.2, -5.0],
    [0.2, 4.8],
    [4.8, 4.6],
    [5.2, -4.4],
    [8.8, -4.4],
  ],
  // Espiral Aberta do Sertão
  [
    [-9.6, -6.0],
    [5.8, -5.8],
    [6.0, 5.6],
    [-5.4, 5.4],
    [-5.2, -1.2],
    [1.6, -1.2],
    [1.8, 2.2],
    [8.8, 2.2],
  ],
  // Ziguezague do Cânion
  [
    [-9.6, -2.5],
    [-4.2, -2.6],
    [-3.6, -6.0],
    [1.8, -5.8],
    [2.0, 0.0],
    [-3.4, 0.8],
    [-3.0, 5.8],
    [4.4, 5.6],
    [5.4, 0.6],
    [8.8, 0.6],
  ],
];

const BIFURCATED_TEMPLATES = [
  {
    branchA: [
      [-9.6, -5.8],
      [-4.2, -5.8],
      [-2.2, -2.2],
      [2.6, -5.4],
      [6.2, -2.2],
      [8.8, 0.0],
    ],
    branchB: [
      [-9.6, 5.8],
      [-4.2, 5.8],
      [-2.0, 2.2],
      [2.6, 5.4],
      [6.2, 2.2],
      [8.8, 0.0],
    ],
  },
  {
    branchA: [
      [-9.6, 0.0],
      [-5.6, 0.0],
      [-3.8, -5.6],
      [2.4, -5.6],
      [4.8, -1.6],
      [8.8, 0.0],
    ],
    branchB: [
      [-9.6, 0.0],
      [-5.6, 0.0],
      [-3.8, 5.6],
      [2.4, 5.6],
      [4.8, 1.6],
      [8.8, 0.0],
    ],
  },
];

function jitterWaypoints(points, prng, flipZ) {
  const zSign = flipZ ? -1 : 1;
  return points.map(([x, z], idx) => {
    const isEdge = idx === 0 || idx === points.length - 1;
    const jx = isEdge ? 0 : prng.range(-0.45, 0.45);
    const jz = isEdge ? 0 : prng.range(-0.45, 0.45);
    return {
      x: Number((x + jx).toFixed(2)),
      z: Number((z * zSign + jz).toFixed(2)),
    };
  });
}

/**
 * Gera deterministicamente a definição completa de qualquer nível (1 a 100).
 * Opções (desafio diário): seed própria muda mapa/props sem mudar o nível
 * equivalente de balanceamento; modifierId força o modificador do dia.
 */
export function generateLevelConfig(level, options = {}) {
  const L = Math.max(1, Math.min(120, Math.round(level)));
  const seed = Number.isInteger(options.seed) ? options.seed >>> 0 : levelSeed(L, 0);
  const prng = new PRNG(seed);
  const biome = getBiomeForLevel(L);
  const modifier = options.modifierId
    ? MODIFIERS[options.modifierId] || null
    : getModifierForLevel(L);
  const regionalBoss = getRegionalBossConfig(L);

  const isBifurcated = Boolean(modifier?.bifurcated);
  const flipZ = prng.chance(0.5);

  let routes;
  const authored = chapterTwoMap(L);
  if (authored) {
    routes = authored.routes;
  } else if (isBifurcated) {
    const tpl =
      BIFURCATED_TEMPLATES[(Math.floor(L / 10) + prng.int(0, 1)) % BIFURCATED_TEMPLATES.length];
    routes = [jitterWaypoints(tpl.branchA, prng, flipZ), jitterWaypoints(tpl.branchB, prng, flipZ)];
    // Garante que ambas as ramificações convergem exatamente no mesmo ponto da vila
    const endPoint = routes[0][routes[0].length - 1];
    routes[1][routes[1].length - 1] = { ...endPoint };
  } else {
    const tplIdx = (L - 1) % SINGLE_PATH_TEMPLATES.length;
    routes = [jitterWaypoints(SINGLE_PATH_TEMPLATES[tplIdx], prng, flipZ)];
  }

  // Zonas especiais de lama e cascalho quando o modificador está ativo (ou no bioma Encosta do Riacho)
  const biomeGameplay = getBiomeGameplay(biome.id);
  const terrainZones = [...biomeGameplay.terrainZones];
  if (modifier?.hasTerrainZones && terrainZones.length === 0) {
    terrainZones.push(
      { type: 'mud', routeIndex: 0, tStart: 0.25, tEnd: 0.44 },
      { type: 'gravel', routeIndex: 0, tStart: 0.6, tEnd: 0.78 }
    );
  }

  const villagePos = routes[0][routes[0].length - 1];
  const spawnPositions = routes.map((r) => r[0]);

  const title =
    options.title ||
    (L === 1
      ? 'Trilha do Mandacaru'
      : L === 100
        ? 'Cerco Final da Fortaleza'
        : authored
          ? authored.name
          : `${prng.pick(PLACE_PREFIXES)} ${prng.pick(PLACE_SUFFIXES)}`);

  return {
    level: L,
    seed,
    title,
    chapter: L > 100 ? 2 : 1,
    biome,
    biomeGameplay,
    modifier,
    regionalBoss,
    routes,
    spawnPositions,
    villagePos,
    terrainZones,
    totalWaves: 10,
    startingReis: getStartingReis(L),
    maxLives: 20,
    mapSize: 22,
    overchargeUnlocked: L >= 15,
  };
}
