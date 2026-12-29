import * as THREE from 'three';
import { Projectile } from '../entities/Projectile.js';
import { lerpAngle } from '../utils/MathUtils.js';

/**
 * Motor de combate das torres e projéteis:
 * - Aquisição de alvo por prioridade (Mais Próximo da Vila / Mais Forte / Mais Próximo)
 * - Disparo de projéteis diretos, arco AoE (Bacamarte), controle/slow (Laçador) e perfuração em linha (Foguetão)
 * - Integração com VFX, Áudio e Economia em Réis
 */
export class CombatSystem {
  constructor({ scene, vfxSystem, soundManager, economySystem, eventBus }) {
    this.scene = scene;
    this.vfxSystem = vfxSystem;
    this.soundManager = soundManager;
    this.economySystem = economySystem;
    this.eventBus = eventBus;

    this.projectiles = [];
    this.rangeMultiplier = 1.0;
  }

  setRangeMultiplier(mult = 1.0) {
    this.rangeMultiplier = mult;
  }

  update(dt, towers, enemies) {
    // 1. Atualiza torres (rotação + recarga + disparo)
    for (const tower of towers) {
      tower.updateVisual(dt);
      if (tower.cooldown > 0) {
        tower.cooldown = Math.max(0, tower.cooldown - dt);
      }

      const effectiveRange = tower.stats.range * this.rangeMultiplier;
      const target = this._acquireTarget(tower, enemies, effectiveRange);

      if (target && tower._turret) {
        const desiredYaw = Math.atan2(target.mesh.position.x - tower.x, target.mesh.position.z - tower.z);
        tower._turret.rotation.y = lerpAngle(tower._turret.rotation.y, desiredYaw, Math.min(1, dt * 14));
      }

      if (target && tower.cooldown <= 0) {
        this._fireTower(tower, target);
        tower.cooldown = 1 / Math.max(0.1, tower.stats.fireRate);
      }
    }

    // 2. Atualiza projéteis em voo
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if ((proj.mode === 'arc' || proj.mode === 'pierceLine') && Math.random() < dt * 22) {
        this.vfxSystem.spawnSmokeTrail(
          proj.pos.x,
          proj.pos.y,
          proj.pos.z,
          proj.mode === 'pierceLine' ? 0xd9a8ff : 0xdccbb0
        );
      }
      proj.update(dt, enemies, (p, impactPos, directTarget, isFinal = true) => {
        this._resolveImpact(p, impactPos, directTarget, enemies, isFinal);
      });

      if (!proj.alive) {
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _acquireTarget(tower, enemies, range) {
    let best = null;
    let bestScore = -Infinity;

    for (const e of enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.mesh.position.x - tower.x, e.mesh.position.z - tower.z);
      if (dist > range) continue;

      let score;
      if (tower.targetMode === 'strong') {
        score = e.hp + (e.isBoss ? 100000 : 0);
      } else if (tower.targetMode === 'close') {
        score = -dist;
      } else {
        // 'first': prioriza o inimigo mais próximo da vila (maior progresso na trilha)
        score = e.progress;
      }

      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  _fireTower(tower, target) {
    const st = tower.stats;
    const isCrit = st.critChance > 0 && Math.random() < st.critChance;
    const dmg = Math.round(st.damage * (isCrit ? st.critMult : 1));

    const startPos = new THREE.Vector3(tower.x, 1.45, tower.z);
    let mode = 'direct';
    let speed = 17;

    if (tower.typeId === 'bacamarte') {
      mode = 'arc';
      speed = 9.2;
    } else if (tower.typeId === 'lacador') {
      mode = 'control';
      speed = 14;
    } else if (tower.typeId === 'canhao' && st.pierceCount > 1) {
      mode = 'pierceLine';
      speed = 16;
    } else if (tower.typeId === 'canhao') {
      speed = 19;
    }

    const proj = new Projectile({
      tower,
      startPos,
      target,
      mode,
      damage: dmg,
      damageType: tower.def.damageType,
      armorPierce: st.armorPierce,
      isCrit,
      aoeRadius: st.aoeRadius,
      slowFactor: st.slowFactor,
      slowDuration: st.slowDuration,
      stunDuration: st.stunDuration,
      burnDps: st.burnDps,
      burnDuration: st.burnDuration,
      bleedDps: st.bleedDps,
      bossBonus: st.bossBonus,
      pierceCount: st.pierceCount,
      color: tower.def.auraColor,
      speed,
    });

    this.scene.add(proj.mesh);
    this.projectiles.push(proj);
    tower.triggerRecoil();
    const muzzleDir = new THREE.Vector3(target.mesh.position.x - tower.x, 0, target.mesh.position.z - tower.z).normalize();
    this.vfxSystem.spawnMuzzleFlash(
      tower.x + muzzleDir.x * 0.7,
      1.55,
      tower.z + muzzleDir.z * 0.7,
      tower.def.auraColor,
      tower.typeId === 'bacamarte' || tower.typeId === 'canhao'
    );
    this.soundManager?.playShoot(tower.typeId);
  }

  _resolveImpact(proj, impactPos, directTarget, enemies, isFinal) {
    const applyHitToEnemy = (enemy, dmgMult = 1.0) => {
      if (!enemy || !enemy.alive) return;
      const bossMult = enemy.isBoss ? proj.bossBonus : 1.0;
      const res = enemy.takeDamage(proj.damage * dmgMult * bossMult, {
        damageType: proj.damageType,
        armorPierce: proj.armorPierce,
      });
      const dealt = typeof res === 'object' ? res.dealt : res;
      const absorbedByShield = typeof res === 'object' && res.absorbedByShield;

      proj.tower.totalDamageDealt += Math.round(dealt);

      if (absorbedByShield) {
        this.soundManager?.playHit('shield');
        this.eventBus.emit('vfx:floatText', {
          x: enemy.mesh.position.x,
          y: 1.7,
          z: enemy.mesh.position.z,
          text: 'ESCUDO',
          kind: 'shield',
        });
      } else if (proj.isCrit) {
        this.soundManager?.playHit('crit');
        this.eventBus.emit('vfx:floatText', {
          x: enemy.mesh.position.x,
          y: 1.55,
          z: enemy.mesh.position.z,
          text: `CRIT! -${Math.round(dealt)}`,
          kind: 'crit',
        });
      } else if (Math.round(dealt) >= 18) {
        this.eventBus.emit('vfx:floatText', {
          x: enemy.mesh.position.x,
          y: 1.4,
          z: enemy.mesh.position.z,
          text: `-${Math.round(dealt)}`,
          kind: 'dmg',
        });
      }

      if (proj.slowFactor > 0) {
        enemy.applySlow(proj.slowFactor, proj.slowDuration);
      }
      if (proj.stunDuration > 0) {
        enemy.applyStun(proj.stunDuration);
      }
      if (proj.burnDps > 0) {
        enemy.applyBurn(proj.burnDps, proj.burnDuration);
      }
      if (proj.bleedDps > 0) {
        enemy.applyBleed(proj.bleedDps, 3.0);
      }

      if (!enemy.alive && !enemy.reachedVillage) {
        proj.tower.kills += 1;
        this.vfxSystem.spawnDeathPuff(enemy.mesh.position.x, enemy.mesh.position.z, enemy.isBoss);
        const earned = this.economySystem.rewardKill(enemy);
        this.eventBus.emit('vfx:floatText', {
          x: enemy.mesh.position.x,
          y: 1.8,
          z: enemy.mesh.position.z,
          text: `+${earned} Réis`,
          kind: 'coin',
        });
        this.eventBus.emit('enemy:killed', { enemy, tower: proj.tower });
      }
    };

    if (proj.mode === 'arc' || (proj.aoeRadius > 0 && (proj.mode === 'control' || isFinal))) {
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.mesh.position.x - impactPos.x, e.mesh.position.z - impactPos.z);
        if (d <= proj.aoeRadius) {
          const falloff = proj.mode === 'arc' ? 1 - (d / proj.aoeRadius) * 0.25 : 1.0;
          applyHitToEnemy(e, falloff);
        }
      }
      if (proj.mode === 'control') {
        this.vfxSystem.spawnRing(impactPos.x, impactPos.z, proj.aoeRadius, 0x45e0cf, 0.35);
      } else {
        this.vfxSystem.spawnExplosion(impactPos.x, impactPos.z, proj.aoeRadius, proj.color);
        this.soundManager?.playExplosion();
      }
    } else if (directTarget) {
      applyHitToEnemy(directTarget, 1.0);
      this.vfxSystem.spawnHitSpark(impactPos.x, 0.72, impactPos.z, proj.color, proj.isCrit);
    }
  }

  clear() {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
  }
}
