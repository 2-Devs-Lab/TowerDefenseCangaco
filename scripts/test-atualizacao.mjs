import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { formatUpdateStatus, installDesktopUpdateNotifications } from '../src/platform/Platform.js';

const require = createRequire(import.meta.url);
const { UPDATE_FEED, initAutoUpdate, updateEligibility } = require('../desktop/updater.cjs');
const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Elegibilidade: só desktop empacotado fora da Steam.
assert.equal(updateEligibility({ isPackaged: false }).reason, 'not-packaged');
assert.equal(updateEligibility({ isPackaged: true, platform: 'win32', env: {} }).enabled, true);
assert.equal(
  updateEligibility({ isPackaged: true, platform: 'darwin', env: {}, steamEnabled: true }).reason,
  'steam'
);
assert.equal(
  updateEligibility({
    isPackaged: true,
    platform: 'win32',
    env: { LAMPIAO_DISABLE_AUTO_UPDATE: 'true' },
  }).reason,
  'disabled-by-env'
);
assert.equal(
  updateEligibility({ isPackaged: true, platform: 'linux', env: {} }).reason,
  'linux-not-appimage'
);
assert.equal(
  updateEligibility({ isPackaged: true, platform: 'linux', env: { APPIMAGE: '/tmp/x' } }).enabled,
  true
);
assert.deepEqual(UPDATE_FEED, {
  provider: 'github',
  owner: '2-Devs-Lab',
  repo: 'TowerDefenseCangaco',
  releaseType: 'release',
});

// Fluxo completo com updater falso: verifica, avisa, baixa e reinicia.
class FakeUpdater extends EventEmitter {
  constructor() {
    super();
    this.checks = 0;
    this.installed = null;
    this.feed = null;
  }
  setFeedURL(feed) {
    this.feed = feed;
  }
  async checkForUpdates() {
    this.checks += 1;
    this.emit('checking-for-update');
    this.emit('update-available', { version: 'v0.4.0' });
    this.emit('download-progress', { percent: 10 });
    this.emit('download-progress', { percent: 20 });
    this.emit('download-progress', { percent: 80 });
    this.emit('update-downloaded', { version: '0.4.0' });
  }
  quitAndInstall(...args) {
    this.installed = args;
  }
}

const fake = new FakeUpdater();
const notices = [];
let dialogOptions = null;
const controller = initAutoUpdate({
  app: { isPackaged: true },
  platform: 'darwin',
  env: {},
  autoUpdaterFactory: () => fake,
  notify: (status) => notices.push(status),
  dialog: {
    showMessageBox: async (options) => {
      dialogOptions = options;
      return { response: 0 };
    },
  },
  logger: { warn() {}, info() {} },
});
assert.equal(controller.enabled, true);
assert.equal(fake.autoDownload, true);
assert.equal(fake.autoInstallOnAppQuit, true);
assert.equal(fake.allowDowngrade, false);
assert.deepEqual(fake.feed, UPDATE_FEED);
await controller.checkNow();
await new Promise((resolve) => setImmediate(resolve));
assert.equal(fake.checks, 1);
assert.deepEqual(
  notices.map((n) => n.state),
  ['checking', 'available', 'downloading', 'downloading', 'downloaded']
);
assert.equal(notices[1].version, '0.4.0');
assert.match(dialogOptions.message, /0\.4\.0/);
assert.deepEqual(dialogOptions.buttons, ['Reiniciar agora', 'Depois']);
assert.deepEqual(fake.installed, [false, true]);
controller.dispose();
assert.equal(fake.listenerCount('update-available'), 0);

// Erro na checagem não incomoda; erro baixando avisa.
const failing = new FakeUpdater();
failing.checkForUpdates = async () => {
  failing.emit('error', new Error('sem rede'));
  throw new Error('sem rede');
};
const failNotices = [];
const failController = initAutoUpdate({
  app: { isPackaged: true },
  platform: 'win32',
  env: {},
  autoUpdaterFactory: () => failing,
  notify: (status) => failNotices.push(status),
  logger: { warn() {}, info() {} },
});
assert.equal(await failController.checkNow(), false);
assert.deepEqual(failNotices, []);
failing.emit('update-available', { version: '0.4.0' });
failing.emit('error', new Error('assinatura inválida'));
assert.equal(failNotices.at(-1).state, 'error');
failController.dispose();

// Avisos dentro do jogo, sem ponte na web/PWA.
assert.match(formatUpdateStatus({ state: 'available', version: '0.4.0' }), /0\.4\.0/);
assert.match(formatUpdateStatus({ state: 'downloaded', version: '0.4.0' }), /Reinicie/);
assert.equal(formatUpdateStatus({ state: 'checking' }), '');
assert.equal(
  installDesktopUpdateNotifications(() => {}, null),
  false
);
const toasts = [];
let bridgeListener = null;
assert.equal(
  installDesktopUpdateNotifications((message) => toasts.push(message), {
    onUpdateStatus: (cb) => (bridgeListener = cb),
  }),
  true
);
bridgeListener({ state: 'downloaded', version: '0.4.0' });
assert.equal(toasts.length, 1);

// Empacotamento, workflow e integração no app.
const pkg = JSON.parse(read('package.json'));
assert.ok(pkg.dependencies['electron-updater']);
assert.deepEqual(pkg.build.publish, [UPDATE_FEED]);
assert.ok(pkg.build.files.includes('node_modules/electron-updater/**/*'));
assert.match(pkg.scripts.test, /test:atualizacao/);
// macOS só Apple Silicon (M1+): nada de build Intel/x64.
for (const script of ['desktop:mac', 'desktop:steam:mac', 'desktop:publish:mac']) {
  assert.match(pkg.scripts[script], /--mac --arm64/);
  assert.doesNotMatch(pkg.scripts[script], /--x64/);
}
// macOS sem Apple Developer: assinatura ad-hoc explícita do bundle inteiro
// ("-") + entitlements de JIT/library-validation. Sem isso o electron-builder
// pula a assinatura, o selo do bundle não bate e o app arm64 quebra ao abrir
// (EXC_BREAKPOINT no V8) mesmo depois do xattr.
assert.equal(pkg.build.mac.identity, '-');
assert.equal(pkg.build.mac.hardenedRuntime, true);
for (const key of ['entitlements', 'entitlementsInherit']) {
  const plist = read(pkg.build.mac[key]);
  assert.match(plist, /com\.apple\.security\.cs\.allow-jit/);
  assert.match(plist, /com\.apple\.security\.cs\.allow-unsigned-executable-memory/);
  assert.match(plist, /com\.apple\.security\.cs\.disable-library-validation/);
}
const desktopWorkflow = read('.github/workflows/desktop-builds.yml');
assert.match(desktopWorkflow, /codesign --verify --deep --strict/);
assert.match(desktopWorkflow, /Signature=adhoc/);
assert.match(desktopWorkflow, /contents: write/);
assert.match(desktopWorkflow, /latest-mac\.yml/);
assert.match(desktopWorkflow, /action-gh-release/);
assert.match(desktopWorkflow, /macOS arm64 \(Apple Silicon M1\+\)/);
assert.match(desktopWorkflow, /package\.json/);
assert.match(read('desktop/main.cjs'), /updater\.scheduleCheck\(\)/);
assert.match(read('desktop/preload.cjs'), /onUpdateStatus/);
assert.match(read('src/main.js'), /installDesktopUpdateNotifications/);
assert.match(read('docs/STEAM_E_PLATAFORMAS.md'), /notarização/);

console.log('✅ Atualização automática: GitHub Releases, aviso, reinício e workflow OK');

// Empacotamento manual/CI nunca publica (sem GH_TOKEN); publicação só na
// release por tag, pelo job release do workflow.
for (const [name, cmd] of Object.entries(pkg.scripts)) {
  if (name.startsWith('desktop:') && !name.startsWith('desktop:publish:') && name !== 'desktop:dev') {
    assert.match(cmd, /--publish never/, `${name} precisa de --publish never`);
  }
}
assert.match(desktopWorkflow, /release:[\s\S]*if: startsWith\(github\.ref, 'refs\/tags\/v'\)/);
assert.doesNotMatch(desktopWorkflow, /GH_TOKEN/);
