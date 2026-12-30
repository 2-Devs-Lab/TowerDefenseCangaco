'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const config = ipcRenderer.sendSync('lampiao:platform-config') || {};

contextBridge.exposeInMainWorld(
  'lampiaoDesktop',
  Object.freeze({
    isDesktop: true,
    platform: config.platform || process.platform,
    apiBase: config.apiBase || '',
    canonicalOrigin: config.canonicalOrigin || '',
    steamEnabled: Boolean(config.steamEnabled),
    autoUpdateEnabled: Boolean(config.autoUpdateEnabled),
    unlockSteamAchievements(ids) {
      const clean = [
        ...new Set((ids || []).map((id) => String(id || '').slice(0, 80)).filter(Boolean)),
      ].slice(0, 100);
      if (clean.length) ipcRenderer.send('lampiao:steam-achievements', clean);
    },
    toggleFullscreen() {
      ipcRenderer.send('lampiao:toggle-fullscreen');
    },
    onUpdateStatus(callback) {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, status) => callback(status);
      ipcRenderer.on('lampiao:update-status', listener);
      return () => ipcRenderer.removeListener('lampiao:update-status', listener);
    },
  })
);
