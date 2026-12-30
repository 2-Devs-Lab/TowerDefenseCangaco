import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  VIBRATION_PATTERNS,
  buildVictoryShareText,
  formatDuration,
  vibrate,
} from '../src/core/Polish.js';
import { computeMenusHiddenZoom } from '../src/scene/IsometricCamera.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Ranking semanal: alias válido na consulta e estados claros no cliente.
const server = read('server.mjs');
assert.doesNotMatch(server, /ROW_NUMBER\(\) OVER \(ORDER BY weekly_score DESC, p\.updated_at/);
assert.match(server, /WITH weekly AS/);
assert.match(server, /ORDER BY weekly_score DESC, updated_at ASC/);
assert.match(server, /total: rankedRes\.rows\.length/);
const modal = read('src/ui/AuthRankingModal.js');
assert.match(modal, /Ranking semanal indisponível no momento/);
assert.match(modal, /Ninguém pontuou nesta semana ainda/);
assert.match(modal, /Sua semana:/);
assert.match(read('src/main.js'), /async _openRanking\(\)[\s\S]*_syncCloudProgress/);

// HUD de valores: fundo acompanha o texto, sem corte nem quebra.
const css = read('src/ui/styles/cordel.css');
assert.match(css, /\.hud-stats > \.stat-chip,[\s\S]*min-width: max-content/);
assert.match(css, /white-space: nowrap/);
assert.match(css, /\.camp-menu\.camp-photo-mode \.camp-level/);

// Polimento puro: cordel, duração e vibração.
const text = buildVictoryShareText({
  level: 12,
  stars: 3,
  kills: 321,
  bossKills: 2,
  livesRemaining: 18,
  maxLives: 20,
  creditsEarned: 90,
  durationSec: 245,
  url: 'https://lampiaodefense.2devslab.com.br',
});
assert.match(text, /Vitória no nível 12/);
assert.match(text, /★★★/);
assert.match(text, /321 abates/);
assert.match(text, /4min 05s/);
assert.match(text, /volante aguentou o rojão/);
assert.equal(formatDuration(45), '45s');
assert.equal(formatDuration(0), '—');
let vibrated = null;
assert.equal(
  vibrate(VIBRATION_PATTERNS.lifeLost, { vibrate: (p) => ((vibrated = p), true) }),
  true
);
assert.deepEqual(vibrated, [35]);
assert.equal(vibrate(VIBRATION_PATTERNS.victory, {}), false);

// Fiação do polimento.
const hud = read('src/ui/HudController.js');
assert.match(hud, /vibrate\(VIBRATION_PATTERNS\.lifeLost\)/);
assert.match(hud, /vibrate\(VIBRATION_PATTERNS\.victory\)/);
assert.match(hud, /Compartilhar em cordel/);
assert.match(hud, /Ondas vencidas/);
assert.match(read('src/main.js'), /onShareVictory:/);
assert.match(read('src/main.js'), /onMenusHiddenChanged:/);
const camp = read('src/ui/CampMenu.js');
assert.match(camp, /data-camp-photo/);
assert.match(camp, /shareCampPhoto/);
assert.match(camp, /navigator\.canShare/);
assert.match(camp, /lampiao-defense-acampamento\.png/);

// Mapa maior no mobile com menus escondidos, sem cortar o jogável.
const portrait = computeMenusHiddenZoom(390, 844, 22);
assert.ok(portrait > 1.05 && portrait <= 1.1, `retrato amplia com segurança: ${portrait}`);
const portraitCoop = computeMenusHiddenZoom(390, 844, 34);
assert.ok(portraitCoop > 1 && portraitCoop <= 1.1, `retrato coop: ${portraitCoop}`);
// Largura visível após zoom ainda cobre spawn→vila com raio dos modelos.
for (const mapSize of [22, 26, 30, 34]) {
  const zoom = computeMenusHiddenZoom(390, 844, mapSize);
  const visibleWidth = (mapSize * 1.073) / zoom;
  assert.ok(visibleWidth >= mapSize * 0.94 + 0.6, `mapa ${mapSize} sem corte lateral`);
}
const landscape = computeMenusHiddenZoom(844, 390, 22);
assert.ok(landscape > 1.03 && landscape <= 1.07, `paisagem amplia: ${landscape}`);
const landscapeCoop = computeMenusHiddenZoom(844, 390, 34);
assert.ok(landscapeCoop > 1 && landscapeCoop <= 1.07, `paisagem coop: ${landscapeCoop}`);
assert.equal(computeMenusHiddenZoom(1440, 900, 22), 1, 'desktop não muda');
const camera = read('src/scene/IsometricCamera.js');
assert.match(camera, /setMenusHidden\(hidden\)/);
assert.match(camera, /this\.zoom \* this\.menusHiddenZoom/);

console.log('test-polimento-ranking: ok');
