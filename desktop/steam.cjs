'use strict';

/**
 * Integração Steam opcional. Só liga com LAMPIAO_STEAM_ENABLED=true,
 * LAMPIAO_STEAM_APP_ID definido e o módulo opcional steamworks.js
 * instalado na build de distribuição. Sem isso, o jogo abre igual.
 */
function initSteam(env = process.env, logger = console) {
  const enabled = String(env.LAMPIAO_STEAM_ENABLED || '').toLowerCase() === 'true';
  const appId = Number(env.LAMPIAO_STEAM_APP_ID || 0);
  if (!enabled || !Number.isInteger(appId) || appId <= 0) {
    return { enabled: false, unlockAchievements: () => false };
  }
  try {
    // Dependência opcional de propósito: não entra no bundle web nem
    // quebra builds sem SDK/App ID. Instalar só no pipeline Steam.
    const steamworks = require('steamworks.js');
    const client = steamworks.init(appId);
    logger.info?.(`[Steam] conectado ao App ID ${appId}`);
    return {
      enabled: true,
      unlockAchievements(ids) {
        let changed = false;
        for (const id of ids || []) {
          const apiName = String(id || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_]/g, '_');
          if (!apiName) continue;
          try {
            if (!client.achievement.isActivated(apiName)) {
              changed = client.achievement.activate(apiName) || changed;
            }
          } catch (err) {
            logger.warn?.(`[Steam] conquista ${apiName} não sincronizou: ${err.message}`);
          }
        }
        if (changed) {
          try {
            client.stats.store();
          } catch {
            /* Steam tenta de novo depois */
          }
        }
        return changed;
      },
    };
  } catch (err) {
    logger.warn?.(`[Steam] integração desligada: ${err.message}`);
    return { enabled: false, unlockAchievements: () => false };
  }
}

module.exports = { initSteam };
