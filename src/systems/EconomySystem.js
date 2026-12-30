import { getLevelCompletionBonus, getRewardMultiplier } from '../campaign/BalanceCurves.js';

/**
 * Sistema de Economia em Réis com ajuste anti-inflação:
 * - Ganhos por abate, conclusão de onda, chamada antecipada e vitória de nível
 * - Compras de construção, upgrade, especialização, sobrecarga e venda (70% de reembolso)
 */
export class EconomySystem {
  constructor({ gameState, eventBus, soundManager }) {
    this.gameState = gameState;
    this.eventBus = eventBus;
    this.soundManager = soundManager;
    // Coop: Réis são autoritativos no servidor (individuais por jogador);
    // localmente só exibimos o saldo sincronizado.
    this.externalEconomy = false;
  }

  canAfford(cost) {
    return this.gameState.reis >= Math.round(cost);
  }

  purchase(cost, reason = 'purchase') {
    if (this.externalEconomy) return true;
    const ok = this.gameState.spendReis(cost);
    if (ok) {
      this.eventBus.emit('economy:spent', {
        amount: Math.round(cost),
        reason,
        reis: this.gameState.reis,
      });
    }
    return ok;
  }

  rewardKill(enemy) {
    const amount = enemy.reward || 8;
    if (!this.externalEconomy) this.gameState.addReis(amount);
    this.eventBus.emit('economy:earned', { amount, source: 'kill', reis: this.gameState.reis });
    return amount;
  }

  rewardWaveCompletion(bonus) {
    if (bonus <= 0) return 0;
    if (!this.externalEconomy) this.gameState.addReis(bonus);
    this.soundManager?.playCoin();
    this.eventBus.emit('economy:earned', {
      amount: bonus,
      source: 'wave_bonus',
      reis: this.gameState.reis,
    });
    return bonus;
  }

  rewardEarlyCall(level, secondsRemaining, bonusOverride = null) {
    const bonus =
      bonusOverride !== null && Number.isFinite(Number(bonusOverride))
        ? Math.max(0, Math.round(Number(bonusOverride)))
        : Math.max(5, Math.round((8 + secondsRemaining * 3) * getRewardMultiplier(level)));
    if (bonus <= 0) return 0;
    if (!this.externalEconomy) this.gameState.addReis(bonus);
    this.soundManager?.playCoin();
    this.eventBus.emit('economy:earned', {
      amount: bonus,
      source: 'early_call',
      reis: this.gameState.reis,
    });
    return bonus;
  }

  rewardLevelCompletion(level) {
    const bonus = getLevelCompletionBonus(level);
    if (!this.externalEconomy) this.gameState.addReis(bonus);
    this.eventBus.emit('economy:earned', {
      amount: bonus,
      source: 'level_bonus',
      reis: this.gameState.reis,
    });
    return bonus;
  }

  refundTowerSale(tower, refundRate = 0.7) {
    const refund = Math.round(tower.totalInvested * refundRate);
    if (!this.externalEconomy) this.gameState.addReis(refund);
    this.soundManager?.playCoin();
    this.eventBus.emit('economy:earned', {
      amount: refund,
      source: 'sell',
      reis: this.gameState.reis,
    });
    return refund;
  }
}
