/**
 * Camada de plataforma: o mesmo jogo roda na web/PWA, no Electron
 * (Windows/macOS/Linux/Steam) e, no futuro, em wrappers móveis.
 * Sem ponte desktop, tudo degrada para o comportamento web atual.
 */
export const CANONICAL_ORIGIN = 'https://lampiaodefense.2devslab.com.br';
export const DEFAULT_API_BASE = CANONICAL_ORIGIN;

export function normalizeApiBase(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return '';
  }
}

export function resolvePlatformConfig({ bridge, locationLike } = {}) {
  const protocol = locationLike?.protocol || '';
  const origin = locationLike?.origin || '';
  const isDesktop = Boolean(bridge?.isDesktop);
  const configuredApiBase = normalizeApiBase(bridge?.apiBase);
  const apiBase = configuredApiBase || (isDesktop || protocol === 'file:' ? DEFAULT_API_BASE : '');
  return {
    isDesktop,
    platform: bridge?.platform || (protocol === 'file:' ? 'desktop' : 'web'),
    apiBase,
    steamEnabled: Boolean(bridge?.steamEnabled),
    autoUpdateEnabled: Boolean(bridge?.autoUpdateEnabled),
    canonicalOrigin: normalizeApiBase(bridge?.canonicalOrigin) || CANONICAL_ORIGIN,
    origin,
    protocol,
  };
}

const browserWindow = typeof window !== 'undefined' ? window : undefined;
export const platformConfig = resolvePlatformConfig({
  bridge: browserWindow?.lampiaoDesktop,
  locationLike: browserWindow?.location,
});

export function apiUrl(path, config = platformConfig) {
  const cleanPath = String(path || '').startsWith('/') ? String(path) : `/${path}`;
  return config.apiBase ? `${config.apiBase}${cleanPath}` : cleanPath;
}

export function publicAssetUrl(path, config = platformConfig) {
  const cleanPath = String(path || '').startsWith('/') ? String(path) : `/${path}`;
  // No Electron o protocolo app:// serve dist/; no file:// de desenvolvimento
  // o caminho relativo evita apontar para a raiz do sistema de arquivos.
  return config.protocol === 'file:' ? `.${cleanPath}` : cleanPath;
}

export function shareBaseUrl(config = platformConfig) {
  if (config.isDesktop || config.protocol === 'file:' || !config.origin.startsWith('http')) {
    return config.canonicalOrigin;
  }
  return config.origin;
}

export function syncSteamAchievements(achievementIds = [], bridge = browserWindow?.lampiaoDesktop) {
  const ids = [
    ...new Set((achievementIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
  ];
  if (!ids.length || typeof bridge?.unlockSteamAchievements !== 'function') return false;
  try {
    bridge.unlockSteamAchievements(ids);
    return true;
  } catch {
    return false;
  }
}

let deferredInstallPrompt = null;
export function registerPwa({ navigatorLike, locationLike, windowLike } = {}) {
  const nav = navigatorLike || (typeof navigator !== 'undefined' ? navigator : undefined);
  const loc = locationLike || browserWindow?.location;
  const win = windowLike || browserWindow;
  if (!nav?.serviceWorker || !loc || !['http:', 'https:'].includes(loc.protocol)) return false;
  win?.addEventListener?.('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    win.dispatchEvent?.(new CustomEvent('lampiao:pwa-installable'));
  });
  win?.addEventListener?.('appinstalled', () => {
    deferredInstallPrompt = null;
  });
  nav.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  return true;
}

export function canInstallPwa() {
  return Boolean(deferredInstallPrompt);
}

export async function promptPwaInstall() {
  if (!deferredInstallPrompt) return false;
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  await prompt.prompt();
  const choice = await prompt.userChoice.catch(() => null);
  return choice?.outcome === 'accepted';
}

export function formatUpdateStatus(status = {}) {
  const version = String(status.version || '').trim();
  if (status.state === 'available') {
    return version
      ? `⬇️ Nova versão ${version} encontrada. Baixando atualização…`
      : '⬇️ Nova versão encontrada. Baixando atualização…';
  }
  if (status.state === 'downloading') {
    const percent = Math.max(0, Math.min(100, Math.round(Number(status.percent) || 0)));
    return percent > 0 ? `⬇️ Baixando atualização: ${percent}%` : '';
  }
  if (status.state === 'downloaded') {
    return version
      ? `✅ Versão ${version} baixada. Reinicie o jogo para instalar.`
      : '✅ Atualização baixada. Reinicie o jogo para instalar.';
  }
  if (status.state === 'error') {
    return '⚠️ Não consegui atualizar sozinho. Baixe a versão nova no GitHub Releases.';
  }
  return '';
}

export function installDesktopUpdateNotifications(
  showToast,
  bridge = browserWindow?.lampiaoDesktop
) {
  if (typeof showToast !== 'function' || typeof bridge?.onUpdateStatus !== 'function') {
    return false;
  }
  try {
    bridge.onUpdateStatus((status) => {
      const message = formatUpdateStatus(status);
      if (message) showToast(message);
    });
    return true;
  } catch {
    return false;
  }
}
