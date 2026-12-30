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
    unlockSteamAchievements(ids) {
      const clean = [
        ...new Set((ids || []).map((id) => String(id || '').slice(0, 80)).filter(Boolean)),
      ].slice(0, 100);
      if (clean.length) ipcRenderer.send('lampiao:steam-achievements', clean);
    },
    toggleFullscreen() {
      ipcRenderer.send('lampiao:toggle-fullscreen');
    },
  })
);
