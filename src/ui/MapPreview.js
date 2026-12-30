import { generateLevelConfig } from '../campaign/LevelGenerator.js';
import { generateWavesForLevel } from '../campaign/WaveGenerator.js';
import { levelPreviewModel } from '../core/Gameplay.js';
import { buildCoopRoutes, scaleWavesForCoop } from '../core/Coop.js';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** SVG da prévia do mapa: caminho, entradas, vila e bioma do nível. */
export function mapPreviewSvg(model, { compact = false } = {}) {
  const routes = model.routePaths
    .map(
      (path) => `
        <path d="${path}" fill="none" stroke="#3a2410" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
        <path d="${path}" fill="none" stroke="${esc(model.roadColor)}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${path}" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-dasharray="5 6" stroke-linecap="round" opacity="0.75"/>`
    )
    .join('');
  const spawns = model.spawns
    .map(
      (p) =>
        `<g><circle cx="${p.x}" cy="${p.y}" r="9" fill="#b02a1e" stroke="#fff7e0" stroke-width="2.5"/><text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-size="11">⚔️</text></g>`
    )
    .join('');
  return `
    <svg class="map-preview-svg ${compact ? 'compact' : ''}" viewBox="0 0 200 140" role="img"
      aria-label="Mapa do nível ${model.level}: ${esc(model.biomeName)}, ${model.routeCount} caminho(s), dificuldade ${esc(model.difficultyLabel)}">
      <defs>
        <linearGradient id="map-preview-${model.level}-${compact ? 'c' : 'f'}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${esc(model.groundColor)}"/>
          <stop offset="100%" stop-color="${esc(model.edgeColor)}"/>
        </linearGradient>
      </defs>
      <rect width="200" height="140" rx="12" fill="url(#map-preview-${model.level}-${compact ? 'c' : 'f'})"/>
      <circle cx="178" cy="18" r="11" fill="#ffd93b" stroke="#e8a400" stroke-width="2"/>
      <text x="12" y="22" font-size="15">🌵</text>
      <text x="166" y="126" font-size="15">🌵</text>
      ${routes}
      ${spawns}
      <g>
        <circle cx="${model.village.x}" cy="${model.village.y}" r="11" fill="#fff7e0" stroke="#8a4e18" stroke-width="2.5"/>
        <text x="${model.village.x}" y="${model.village.y + 5}" text-anchor="middle" font-size="14">🏠</text>
      </g>
    </svg>`;
}

export function levelMapModel(level, routeCount = null) {
  const cfg = generateLevelConfig(level);
  const waves = generateWavesForLevel(level, routeCount || cfg.routes.length);
  return { cfg, waves, model: levelPreviewModel(cfg, waves) };
}

/** Bloco completo da prévia: mapa + bioma + dificuldade + horda. */
export function mapPreviewHtml(level, { compact = false } = {}) {
  const { model } = levelMapModel(level);
  return `
    <div class="map-preview ${compact ? 'compact' : ''}">
      ${mapPreviewSvg(model, { compact })}
      <div class="map-preview-info">
        <div class="map-preview-title">🗺️ ${esc(model.title)}</div>
        <div class="map-preview-line"><strong>${esc(model.biomeName)}</strong>${model.biomeSubtitle ? ` · ${esc(model.biomeSubtitle)}` : ''}</div>
        <div class="map-preview-line">Dificuldade: <strong>${model.difficultyIcons} ${esc(model.difficultyLabel)}</strong> · ${model.routeCount} caminho(s)</div>
        <div class="map-preview-line">Horda: ${model.enemies} inimigos${model.carts ? ` · 🐂 ${model.carts} carro(s) de boi` : ''}${model.bosses ? ` · 👑 ${model.bosses} chefe(s)` : ''}</div>
        ${model.modifierName ? `<div class="map-preview-line">${esc(model.modifierIcon || '⚠️')} ${esc(model.modifierName)}</div>` : ''}
        ${model.biomeGameplayName ? `<div class="map-preview-line">🌵 ${esc(model.biomeGameplayName)}</div>` : ''}
        <div class="map-preview-legend">⚔️ entrada da horda · 🏠 vila para defender</div>
      </div>
    </div>`;
}

/** Prévia do mapa coop da sala (rotas maiores e horda escalada). */
export function coopMapPreviewHtml(level, playerCount = 1) {
  const cfg = generateLevelConfig(level);
  const { routes, villagePos } = buildCoopRoutes(level, playerCount);
  cfg.routes = routes;
  cfg.villagePos = villagePos;
  const waves = scaleWavesForCoop(generateWavesForLevel(level, routes.length), playerCount);
  const model = levelPreviewModel(cfg, waves);
  return `
    <div class="map-preview compact">
      ${mapPreviewSvg(model, { compact: true })}
      <div class="map-preview-info">
        <div class="map-preview-title">🗺️ Mapa coop · nível ${model.level}</div>
        <div class="map-preview-line"><strong>${esc(model.biomeName)}</strong> · ${model.routeCount} entradas</div>
        <div class="map-preview-line">Dificuldade: <strong>${model.difficultyIcons} ${esc(model.difficultyLabel)}</strong></div>
        <div class="map-preview-line">Horda escalada: ${model.enemies} inimigos${model.bosses ? ` · 👑 ${model.bosses} chefe(s)` : ''}</div>
        <div class="map-preview-legend">⚔️ entradas da horda · 🏠 vila para defender</div>
      </div>
    </div>`;
}
