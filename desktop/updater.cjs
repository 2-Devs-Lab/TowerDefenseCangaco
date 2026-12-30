'use strict';

/**
 * Atualização automática do desktop fora da Steam.
 *
 * A fonte é o GitHub Releases do repositório oficial. A Steam continua
 * atualizando pela própria plataforma: quando a integração Steam está
 * ligada, este módulo fica desligado para não disputar a instalação.
 * Web/PWA nem carregam este arquivo.
 */

const UPDATE_FEED = Object.freeze({
  provider: 'github',
  owner: '2-Devs-Lab',
  repo: 'TowerDefenseCangaco',
  releaseType: 'release',
});

function envFlag(env, name) {
  return String(env?.[name] || '').toLowerCase() === 'true';
}

function updateEligibility({
  isPackaged = false,
  env = process.env,
  platform = process.platform,
  steamEnabled = false,
} = {}) {
  if (!isPackaged) return { enabled: false, reason: 'not-packaged' };
  if (envFlag(env, 'LAMPIAO_DISABLE_AUTO_UPDATE')) {
    return { enabled: false, reason: 'disabled-by-env' };
  }
  if (steamEnabled || envFlag(env, 'LAMPIAO_STEAM_ENABLED')) {
    return { enabled: false, reason: 'steam' };
  }
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    return { enabled: false, reason: 'unsupported-platform' };
  }
  // No Linux o electron-updater só instala sozinho a partir do AppImage.
  // O tar.gz continua manual, sem erro a cada abertura.
  if (platform === 'linux' && !env?.APPIMAGE) {
    return { enabled: false, reason: 'linux-not-appimage' };
  }
  return { enabled: true, reason: 'github-releases' };
}

function cleanVersion(value) {
  return String(value || '')
    .trim()
    .replace(/^v/i, '')
    .slice(0, 40);
}

function initAutoUpdate({
  app,
  dialog,
  getWindow = () => null,
  notify = () => {},
  env = process.env,
  platform = process.platform,
  steamEnabled = false,
  autoUpdaterFactory,
  logger = console,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  checkDelayMs = 5000,
} = {}) {
  const eligibility = updateEligibility({
    isPackaged: Boolean(app?.isPackaged),
    env,
    platform,
    steamEnabled,
  });
  if (!eligibility.enabled) {
    return {
      ...eligibility,
      checkNow: async () => false,
      scheduleCheck: () => false,
      dispose: () => {},
    };
  }

  let autoUpdater;
  try {
    autoUpdater = autoUpdaterFactory
      ? autoUpdaterFactory()
      : require('electron-updater').autoUpdater;
  } catch (err) {
    logger.warn?.(`[Atualização] electron-updater indisponível: ${err.message}`);
    return {
      enabled: false,
      reason: 'updater-unavailable',
      checkNow: async () => false,
      scheduleCheck: () => false,
      dispose: () => {},
    };
  }

  let phase = 'idle';
  let lastProgressBucket = -1;
  let checkTimer = null;
  let disposed = false;

  const send = (status) => {
    if (disposed) return;
    try {
      notify(Object.freeze({ ...status }));
    } catch {
      /* aviso é opcional; atualizar não pode quebrar o jogo */
    }
  };

  autoUpdater.logger = logger;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = envFlag(env, 'LAMPIAO_UPDATE_PRERELEASE');
  autoUpdater.allowDowngrade = false;
  if (typeof autoUpdater.setFeedURL === 'function') autoUpdater.setFeedURL(UPDATE_FEED);

  const onChecking = () => {
    phase = 'checking';
    send({ state: 'checking' });
  };
  const onAvailable = (info = {}) => {
    phase = 'downloading';
    lastProgressBucket = -1;
    send({ state: 'available', version: cleanVersion(info.version) });
  };
  const onNotAvailable = (info = {}) => {
    phase = 'idle';
    send({ state: 'not-available', version: cleanVersion(info.version) });
  };
  const onProgress = (progress = {}) => {
    const percent = Math.max(0, Math.min(100, Number(progress.percent) || 0));
    const bucket = Math.floor(percent / 25);
    if (bucket === lastProgressBucket && percent < 100) return;
    lastProgressBucket = bucket;
    send({ state: 'downloading', percent: Math.round(percent) });
  };
  const onDownloaded = async (info = {}) => {
    phase = 'downloaded';
    const version = cleanVersion(info.version);
    send({ state: 'downloaded', version });
    if (!dialog?.showMessageBox) return;
    try {
      const options = {
        type: 'info',
        title: 'Lampião Defense atualizado',
        message: version ? `A versão ${version} foi baixada.` : 'Uma nova versão foi baixada.',
        detail:
          'Reinicie agora para instalar ou continue jogando: a atualização ' +
          'será instalada ao fechar o jogo.',
        buttons: ['Reiniciar agora', 'Depois'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      };
      const win = getWindow();
      const result = win
        ? await dialog.showMessageBox(win, options)
        : await dialog.showMessageBox(options);
      if (!disposed && result?.response === 0) {
        autoUpdater.quitAndInstall(false, true);
      }
    } catch (err) {
      // Se o diálogo falhar, autoInstallOnAppQuit continua valendo.
      logger.warn?.(`[Atualização] diálogo de reinício falhou: ${err.message}`);
    }
  };
  const onError = (err) => {
    const wasDownloading = phase === 'downloading' || phase === 'downloaded';
    phase = 'idle';
    logger.warn?.(`[Atualização] ${err?.message || err || 'erro desconhecido'}`);
    // Sem release nova/rede, não incomoda a cada abertura. Se já estava
    // baixando (ex.: macOS sem assinatura), avisa para baixar manualmente.
    if (wasDownloading) send({ state: 'error' });
  };

  const listeners = [
    ['checking-for-update', onChecking],
    ['update-available', onAvailable],
    ['update-not-available', onNotAvailable],
    ['download-progress', onProgress],
    ['update-downloaded', onDownloaded],
    ['error', onError],
  ];
  for (const [event, listener] of listeners) autoUpdater.on(event, listener);

  async function checkNow() {
    if (disposed || phase === 'checking' || phase === 'downloading') return false;
    try {
      await autoUpdater.checkForUpdates();
      return true;
    } catch (err) {
      onError(err);
      return false;
    }
  }

  function scheduleCheck(delayMs = checkDelayMs) {
    if (disposed || checkTimer) return false;
    checkTimer = setTimeoutFn(
      () => {
        checkTimer = null;
        void checkNow();
      },
      Math.max(0, Number(delayMs) || 0)
    );
    checkTimer?.unref?.();
    return true;
  }

  function dispose() {
    disposed = true;
    if (checkTimer) clearTimeoutFn(checkTimer);
    checkTimer = null;
    for (const [event, listener] of listeners) {
      autoUpdater.removeListener?.(event, listener);
    }
  }

  return { enabled: true, reason: eligibility.reason, checkNow, scheduleCheck, dispose };
}

module.exports = { UPDATE_FEED, cleanVersion, initAutoUpdate, updateEligibility };
