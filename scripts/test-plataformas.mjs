import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  apiUrl,
  normalizeApiBase,
  publicAssetUrl,
  resolvePlatformConfig,
  shareBaseUrl,
  syncSteamAchievements,
} from '../src/platform/Platform.js';
import { gamepadActions } from '../src/platform/Gamepad.js';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path) => fs.existsSync(new URL(`../${path}`, import.meta.url));

// Configuração por plataforma sem quebrar a web same-origin.
assert.equal(normalizeApiBase('https://api.exemplo.com/base/'), 'https://api.exemplo.com/base');
assert.equal(normalizeApiBase('javascript:alert(1)'), '');
const web = resolvePlatformConfig({
  locationLike: { protocol: 'https:', origin: 'https://jogo.exemplo' },
});
assert.equal(web.apiBase, '');
assert.equal(apiUrl('/api/ranking', web), '/api/ranking');
assert.equal(shareBaseUrl(web), 'https://jogo.exemplo');
const desktop = resolvePlatformConfig({
  bridge: { isDesktop: true, platform: 'win32', apiBase: 'https://api.exemplo.com' },
  locationLike: { protocol: 'app:', origin: 'app://lampiao' },
});
assert.equal(apiUrl('/api/coop/rooms', desktop), 'https://api.exemplo.com/api/coop/rooms');
assert.equal(shareBaseUrl(desktop), 'https://lampiaodefense.2devslab.com.br');
assert.equal(publicAssetUrl('/banner.jpg', { protocol: 'file:' }), './banner.jpg');

// Steam é opcional e deduplica conquistas.
let sent = null;
assert.equal(
  syncSteamAchievements(['a', 'a', 'b'], {
    unlockSteamAchievements: (ids) => {
      sent = ids;
    },
  }),
  true
);
assert.deepEqual(sent, ['a', 'b']);
assert.equal(syncSteamAchievements(['a'], null), false);

// Controle: só dispara na borda do botão/analógico.
const pad = {
  buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: [0, 3, 9].includes(i) })),
  axes: [0.9, 0],
};
assert.deepEqual(gamepadActions([], pad), ['confirm', 'wave', 'pause', 'right']);
const previous = pad.buttons.map((b) => b.pressed);
previous.axes = [0.9, 0];
assert.deepEqual(gamepadActions(previous, pad), []);

// PWA, ícones e manifest.
const manifest = JSON.parse(read('public/manifest.webmanifest'));
assert.equal(manifest.display, 'standalone');
assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'));
for (const path of [
  'public/sw.js',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/icon-maskable-512.png',
  'public/icons/apple-touch-icon.png',
  'assets/icon.png',
  'desktop/main.cjs',
  'desktop/preload.cjs',
  'desktop/steam.cjs',
  'docs/STEAM_E_PLATAFORMAS.md',
  '.github/workflows/desktop-builds.yml',
])
  assert.ok(exists(path), `faltando ${path}`);
const sw = read('public/sw.js');
assert.match(sw, /startsWith\('\/api\/'\)/);
assert.match(read('index.html'), /rel="manifest"/);

// Electron seguro, tela cheia e Steam atrás de configuração.
const main = read('desktop/main.cjs');
assert.match(main, /contextIsolation: true/);
assert.match(main, /nodeIntegration: false/);
assert.match(main, /sandbox: true/);
assert.match(main, /setFullScreen/);
assert.match(main, /registerSchemesAsPrivileged/);
assert.match(read('desktop/steam.cjs'), /LAMPIAO_STEAM_ENABLED/);
assert.match(read('desktop/steam.cjs'), /LAMPIAO_STEAM_APP_ID/);

// Builds por plataforma e API cross-origin restrita.
const pkg = JSON.parse(read('package.json'));
for (const script of ['desktop:win', 'desktop:mac', 'desktop:linux', 'desktop:steam:win']) {
  assert.ok(pkg.scripts[script], `script ${script}`);
}
assert.equal(pkg.build.appId, 'br.com.2devslab.lampiaodefense');
assert.match(read('server.mjs'), /app:\/\/lampiao/);
assert.match(read('server.mjs'), /Access-Control-Allow-Credentials/);
assert.match(read('server/auth.mjs'), /SameSite=\$\{sameSite\}/);
assert.match(read('src/network/ApiClient.js'), /apiUrl\(path\)/);
assert.match(read('src/network/CoopClient.js'), /apiUrl\(`\/api\/coop/);
assert.match(read('src/main.js'), /installGamepadSupport\(\)/);
assert.match(read('src/main.js'), /registerPwa\(\)/);

console.log('✅ Plataformas: Electron/Steam opcional, PWA, controle, CORS e builds OK');
