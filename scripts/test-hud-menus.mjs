import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeSettings } from '../server/security.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('src/ui/styles/cordel.css');
const hud = read('src/ui/HudController.js');
const daily = read('src/ui/DailyChallengeCard.js');
const save = read('src/storage/SaveManager.js');
const gameplay = read('src/core/Gameplay.js');
const main = read('src/main.js');

// Botão permanente mora no painel da onda, fora dos menus escondíveis,
// com estado acessível e alvo de toque de 44px.
const wavePanel = html.slice(html.indexOf('wave-cta-panel'), html.indexOf('</footer>'));
assert.match(wavePanel, /id="btn-toggle-menus"/, 'botão de menus fica junto à onda');
assert.match(wavePanel, /id="btn-next-wave"/, 'botão de onda continua no painel essencial');
assert.match(html, /id="tower-dock"/, 'dock de torres existe');
assert.match(html, /aria-pressed="false"/, 'botão anuncia estado inicial');
assert.match(css, /#btn-toggle-menus\s*\{[^}]*min-height: 44px/s, 'alvo de 44px');

// Modo limpo esconde topo/desafio/dica/tutorial/Auto-Call, nunca torres/onda.
for (const hidden of [
  '.hud-top',
  '.daily-card',
  '.camera-hint',
  '.tutorial-card',
  '.autocall-row',
]) {
  assert.ok(css.includes(`#game-root.menus-hidden ${hidden}`), `${hidden} some no modo limpo`);
}
assert.ok(!css.includes('menus-hidden .tower-dock'), 'torres nunca são escondidas');
assert.ok(!css.includes('menus-hidden .hud-bottom'), 'barra inferior nunca é escondida');
assert.ok(!css.includes('menus-hidden #btn-next-wave'), 'onda nunca é escondida');
assert.ok(!css.includes('menus-hidden .tower-inspector'), 'painel da torre clicada continua');

// Alternância persiste, atualiza aria e tem atalho H.
assert.match(hud, /updateSettings\(\{ menusHidden: hidden \}\)/);
assert.match(hud, /setAttribute\('aria-pressed'/);
assert.match(hud, /settings\.menusHidden/, 'preferência é aplicada ao abrir');
assert.match(main, /e\.key === 'h'.*toggleMenus/s, 'atalho H alterna os menus');

// Desafio minimiza para botãozinho que reabre, com foco e persistência.
assert.match(daily, /data-daily-minimize|dailyMinimize/, 'botão de minimizar existe');
assert.match(daily, /data-daily-expand|dailyExpand/, 'botão de reabrir existe');
assert.match(daily, /aria-expanded/, 'estado expandido é anunciado');
assert.match(daily, /updateSettings\(\{ dailyCardMinimized: minimized \}\)/);
assert.match(css, /\.daily-card\.minimized/, 'cartão minimizado tem estilo próprio');
assert.match(css, /\.daily-expand-btn\s*\{[^}]*min-height: 44px/s, 'reabrir tem alvo de 44px');

// Preferências têm padrão desligado, normalização estrita e whitelist.
assert.match(gameplay, /menusHidden: false/);
assert.match(gameplay, /dailyCardMinimized: false/);
assert.match(save, /settings: normalizeSettings\(parsed\?\.settings\)/);
const sanitized = sanitizeSettings({ menusHidden: true, dailyCardMinimized: true });
assert.equal(sanitized.menusHidden, true);
assert.equal(sanitized.dailyCardMinimized, true);
assert.equal(sanitized.freePlayUnlocked, false);
assert.equal(sanitized.musicVolume, 0.8);
assert.equal(sanitized.sfxVolume, 0.9);
assert.equal(sanitizeSettings({ menusHidden: 'sim' }).menusHidden, false, 'lixo não vira true');
assert.equal(
  sanitizeSettings({ dailyCardMinimized: 1 }).dailyCardMinimized,
  false,
  'lixo não vira true'
);

console.log('✓ Testes de menus minimizáveis (torres permanentes, desafio, settings) passaram!');
