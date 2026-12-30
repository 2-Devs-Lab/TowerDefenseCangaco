/**
 * Jogabilidade e configurações: lógica pura compartilhada por cliente,
 * servidor e testes (sem DOM/Three).
 */

export const ALLOWED_SPEEDS = Object.freeze([1, 2, 4, 6]);
export const QUALITY_MODES = Object.freeze(['auto', 'low', 'medium', 'high']);
export const TEXT_SCALES = Object.freeze(['normal', 'large', 'xlarge']);

export const DEFAULT_SETTINGS = Object.freeze({
  autoCall: false,
  defaultSpeed: 1,
  muted: false,
  music: true,
  musicVolume: 0.8,
  sfxVolume: 0.9,
  freePlayUnlocked: false,
  tutorialDone: false,
  menusHidden: false,
  dailyCardMinimized: false,
  textScale: 'normal',
  highContrast: false,
  colorblind: false,
  reduceMotion: false,
  vibration: true,
  qualityMode: 'auto',
  settingsUpdatedAt: 0,
});

function clamp01(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}

function clampTimestamp(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  // Teto em 2100: relógio absurdo não vence merge para sempre.
  return Math.min(4102444800000, Math.round(n));
}

/** Whitelist completa das configurações; campo estranho nunca persiste. */
export function normalizeSettings(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    autoCall: input.autoCall === true,
    defaultSpeed: ALLOWED_SPEEDS.includes(Number(input.defaultSpeed))
      ? Number(input.defaultSpeed)
      : 1,
    muted: input.muted === true,
    music: input.music !== false,
    musicVolume: clamp01(input.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clamp01(input.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    freePlayUnlocked: input.freePlayUnlocked === true,
    tutorialDone: input.tutorialDone === true,
    menusHidden: input.menusHidden === true,
    dailyCardMinimized: input.dailyCardMinimized === true,
    textScale: TEXT_SCALES.includes(input.textScale) ? input.textScale : 'normal',
    highContrast: input.highContrast === true,
    colorblind: input.colorblind === true,
    reduceMotion: input.reduceMotion === true,
    vibration: input.vibration !== false,
    qualityMode: QUALITY_MODES.includes(input.qualityMode) ? input.qualityMode : 'auto',
    settingsUpdatedAt: clampTimestamp(input.settingsUpdatedAt),
  };
}

/**
 * Merge local/nuvem das configurações: a escolha mais recente vence.
 * Modo Livre é local (nunca vem da nuvem) e tutorial concluído não regride.
 */
export function mergeSettings(localRaw, cloudRaw) {
  const local = normalizeSettings(localRaw);
  const cloud = normalizeSettings(cloudRaw);
  const winner = cloud.settingsUpdatedAt > local.settingsUpdatedAt ? cloud : local;
  return {
    ...winner,
    freePlayUnlocked: local.freePlayUnlocked,
    tutorialDone: local.tutorialDone || cloud.tutorialDone,
    settingsUpdatedAt: Math.max(local.settingsUpdatedAt, cloud.settingsUpdatedAt),
  };
}

/**
 * Bônus de chamar a próxima onda com a horda ainda em campo.
 * Cresce com o risco (inimigos vivos + na fila) e com o nível, com teto
 * para não virar farm chamando onda em cima de onda.
 */
export function earlyCallBonus({
  level = 1,
  activeEnemies = 0,
  queuedEnemies = 0,
  autoCallTimer = 0,
} = {}) {
  const lvl = Math.max(1, Math.min(120, Math.round(Number(level)) || 1));
  const risk =
    Math.max(0, Math.round(Number(activeEnemies)) || 0) +
    Math.max(0, Math.round(Number(queuedEnemies)) || 0);
  const timer = Math.max(0, Math.min(10, Number(autoCallTimer) || 0));
  if (risk <= 0 && timer <= 0.5) return 0;
  const raw = 10 + lvl * 0.55 + Math.min(45, risk * 1.35) + timer * 3;
  return Math.max(8, Math.min(140, Math.round(raw)));
}

function previewPoint(point, bounds = { x: 10.5, z: 7.5 }) {
  const x = Math.max(-bounds.x, Math.min(bounds.x, Number(point?.x) || 0));
  const z = Math.max(-bounds.z, Math.min(bounds.z, Number(point?.z) || 0));
  return {
    x: Number((((x + bounds.x) / (bounds.x * 2)) * 200).toFixed(1)),
    y: Number((((z + bounds.z) / (bounds.z * 2)) * 140).toFixed(1)),
  };
}

/**
 * Modelo puro da prévia de mapa de um nível: rotas normalizadas para SVG
 * (viewBox 200×140), entradas, vila, bioma e dificuldade legível.
 */
export function levelPreviewModel(cfg, waves = []) {
  const routes = Array.isArray(cfg?.routes) ? cfg.routes : [];
  const allPoints = [...routes.flat(), cfg?.villagePos].filter(Boolean);
  const bounds = {
    x: Math.max(10.5, ...allPoints.map((p) => Math.abs(Number(p.x) || 0))),
    z: Math.max(7.5, ...allPoints.map((p) => Math.abs(Number(p.z) || 0))),
  };
  const routePaths = routes.map((route) =>
    route
      .map((point, index) => {
        const p = previewPoint(point, bounds);
        return `${index === 0 ? 'M' : 'L'}${p.x} ${p.y}`;
      })
      .join(' ')
  );
  const spawns = routes.map((route) => previewPoint(route[0], bounds));
  const village = previewPoint(cfg?.villagePos || routes[0]?.[routes[0].length - 1], bounds);

  let enemies = 0;
  let carts = 0;
  let bosses = 0;
  for (const wave of waves || []) {
    for (const group of wave.groups || []) {
      enemies += group.count || 0;
      if (group.typeId === 'carro_boi') carts += group.count || 0;
      if (group.stats?.isBoss) bosses += group.count || 0;
    }
  }

  const level = Math.max(1, Math.min(120, Math.round(Number(cfg?.level)) || 1));
  let difficultyScore = 1 + Math.floor((level - 1) / 28);
  if (routes.length > 1) difficultyScore += 1;
  if (cfg?.modifier) difficultyScore += 1;
  if (level % 10 === 0 || bosses >= 2) difficultyScore += 1;
  difficultyScore = Math.max(1, Math.min(5, difficultyScore));
  const difficultyLabel = ['Leve', 'Moderada', 'Dura', 'Extrema', 'Pesadelo do Sertão'][
    difficultyScore - 1
  ];

  return {
    level,
    title: cfg?.title || `Nível ${level}`,
    biomeName: cfg?.biome?.name || 'Sertão',
    biomeSubtitle: cfg?.biome?.subtitle || '',
    groundColor: cfg?.biome?.groundCenter || '#8fd14f',
    edgeColor: cfg?.biome?.groundEdge || '#57962c',
    roadColor: cfg?.biome?.roadInner || '#f7ecd0',
    routePaths,
    spawns,
    village,
    routeCount: routes.length,
    modifierName: cfg?.modifier?.name || null,
    modifierIcon: cfg?.modifier?.icon || null,
    biomeGameplayName: cfg?.biomeGameplay?.name || null,
    enemies,
    carts,
    bosses,
    difficultyScore,
    difficultyLabel,
    difficultyIcons: '💀'.repeat(difficultyScore),
  };
}
