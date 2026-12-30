import * as THREE from 'three';
import { Projectile } from '../entities/Projectile.js';
import { lerpAngle } from '../utils/MathUtils.js';
import { powerBurnDps, powerDamage } from '../core/Powers.js';
import { biomeDamageMultiplier, getBiomeGameplay, synergyBonusFor } from '../core/Depth.js';

/**
 * Motor de combate das torres e projéteis:
 * - Aquisição de alvo por prioridade (Mais Próximo da Vila / Mais Forte / Mais Próximo)
 * - Disparo de projéteis diretos, arco AoE (Bacamarte), controle/slow (Laçador) e perfuração em linha (Foguetão)
 * - Integração com VFX, Áudio e Economia em Réis
 */
export class CombatSystem {
  constructor({ scene, vfxSystem, soundManager, economySystem, eventBus, gameState = null }) {
    this.scene = scene;
    this.vfxSystem = vfxSystem;
    this.soundManager = soundManager;
    this.economySystem = economySystem;
    this.eventBus = eventBus;

    this.projectiles = [];
    this.rangeMultiplier = 1.0;
    this.biomeId = 'caatinga_seca';
    this.gameState = gameState;
    this._reinforcement = null;
    this.talentBonuses = {
      damageMultiplier: 1,
      fireRateMultiplier: 1,
      rangeMultiplier: 1,
      abilityDamageMultiplier: 1,
    };
    this._abilityBuffs = [];
    this._bonfires = [];
  }

  setRangeMultiplier(mult = 1.0) {
    this.rangeMultiplier = mult;
  }

  setTalentBonuses(bonuses) {
    this.talentBonuses = { ...this.talentBonuses, ...(bonuses || {}) };
  }
  setBiome(biomeId) {
    this.biomeId = biomeId || 'caatinga_seca';
  }

  update(dt, towers, enemies) {
    // Buff do Sanfoneiro: maior bônus de cadência entre os aliados no alcance
    // (não acumula vários sanfoneiros, para não quebrar o balanceamento).
    const buffSources = towers.filter((t) => (t.stats.buffFireRate || 0) > 0);
    const buffFor = (tower) => {
      let best = 0;
      for (const src of buffSources) {
        if (src === tower) continue;
        const dist = Math.hypot(src.x - tower.x, src.z - tower.z);
        if (dist <= src.stats.range * this.rangeMultiplier) {
          best = Math.max(best, src.stats.buffFireRate);
        }
      }
      return best;
    };

    // 1. Atualiza torres (rotação + recarga + disparo)
    for (const tower of towers) {
      // Curandeira: cura fracionária contínua da vila enquanto em campo.
      if ((tower.stats.healPerSec || 0) > 0 && this.gameState) {
        const healed = this.gameState.healVillage(
          tower.stats.healPerSec * synergyBonusFor(tower, towers).healMultiplier * dt
        );
        if (healed > 0) {
          this.eventBus.emit('coop:heal', { ownerId: tower.ownerId || null, amount: healed });
          this.eventBus.emit('vfx:floatText', {
            x: tower.x,
            y: 1.9,
            z: tower.z,
            text: `+${healed} ❤️`,
            kind: 'coin',
          });
        }
      }
      tower.updateVisual(dt);
      if (tower.cooldown > 0) {
        tower.cooldown = Math.max(0, tower.cooldown - dt);
      }

      const effectiveRange =
        tower.stats.range * this.rangeMultiplier * (this.talentBonuses.rangeMultiplier || 1);
      const target = this._acquireTarget(tower, enemies, effectiveRange);

      if (target && tower._turret) {
        const desiredYaw = Math.atan2(
          target.mesh.position.x - tower.x,
          target.mesh.position.z - tower.z
        );
        // Suavização exponencial independente de FPS: mira fluida sem tranco.
        tower._turret.rotation.y = lerpAngle(
          tower._turret.rotation.y,
          desiredYaw,
          1 - Math.exp(-dt * 11)
        );
      }

      if (target && tower.cooldown <= 0) {
        this._fireTower(tower, target, towers);
        tower.cooldown =
          1 /
          Math.max(
            0.1,
            tower.stats.fireRate *
              (this.talentBonuses.fireRateMultiplier || 1) *
              this._abilityFireRateMultiplier(tower) *
              (1 + buffFor(tower)) *
              synergyBonusFor(tower, towers).fireRateMultiplier
          );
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

    for (const buff of this._abilityBuffs) buff.timer -= dt;
    this._abilityBuffs = this._abilityBuffs.filter((b) => b.timer > 0);
    this._updatePowers(dt, enemies);
  }

  /** Efeitos contínuos de poderes: reforço atirando e fogueira queimando. */
  _updatePowers(dt, enemies) {
    if (this._reinforcement) {
      const r = this._reinforcement;
      r.timer -= dt;
      r.shotTimer -= dt;
      if (r.shotTimer <= 0) {
        r.shotTimer = 1 / r.shotsPerSec;
        const target = enemies.filter((e) => e.alive).sort((a, b) => b.progress - a.progress)[0];
        if (target) {
          this.vfxSystem.spawnHitSpark(
            target.mesh.position.x,
            0.9,
            target.mesh.position.z,
            0xf5b942,
            false
          );
          this.soundManager?.playShoot('volante');
          this._powerDamage(target, r.damage, { armorPierce: 0.2, ownerId: r.ownerId });
        }
      }
      if (r.timer <= 0) this._reinforcement = null;
    }
    for (let i = this._bonfires.length - 1; i >= 0; i--) {
      const fire = this._bonfires[i];
      fire.timer -= dt;
      fire.tick -= dt;
      if (fire.tick <= 0) {
        fire.tick = 0.5;
        this.vfxSystem.spawnExplosion(fire.x, fire.z, fire.radius * 0.7, 0xff7b2e);
        for (const e of enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.mesh.position.x - fire.x, e.mesh.position.z - fire.z);
          if (d <= fire.radius) {
            e.applyBurn(fire.dps, 1.2);
            this._powerDamage(e, fire.dps * 0.5, { armorPierce: 0.4, ownerId: fire.ownerId });
          }
        }
      }
      if (fire.timer <= 0) this._bonfires.splice(i, 1);
    }
  }

  _powerDamage(enemy, rawDamage, { armorPierce = 0, ownerId = null } = {}) {
    if (!enemy?.alive) return 0;
    const res = enemy.takeDamage(rawDamage, { damageType: 'explosive', armorPierce });
    const dealt = typeof res === 'object' ? res.dealt : res;
    if (!enemy.alive && !enemy.reachedVillage) {
      this.vfxSystem.spawnDeathPuff(enemy.mesh.position.x, enemy.mesh.position.z, enemy.isBoss);
      const earned = this.economySystem.rewardKill(enemy);
      this.eventBus.emit('vfx:floatText', {
        x: enemy.mesh.position.x,
        y: 1.8,
        z: enemy.mesh.position.z,
        text: `+${earned} Réis`,
        kind: 'coin',
      });
      this.eventBus.emit('enemy:killed', { enemy, tower: null, ownerId });
    }
    return dealt;
  }

  /**
   * Aplica um poder comprado (issue #86). `point` é {x,z} para poderes
   * mirados (Dinamite/Fogueira). Retorna quantos inimigos foram atingidos.
   */
  applyPower(def, enemies, level = 1, point = null, ownerId = null) {
    const alive = enemies.filter((e) => e.alive);
    this.soundManager?.playPower?.(def.id);
    if (def.id === 'chuva_de_balas') {
      const dmg = powerDamage(def, level);
      for (const e of alive) {
        this.vfxSystem.spawnHitSpark(e.mesh.position.x, 1.1, e.mesh.position.z, 0xffe066, true);
        this._powerDamage(e, e.isBoss ? dmg * 0.55 : dmg, { armorPierce: 0.35, ownerId });
      }
      return alive.length;
    }
    if (def.id === 'poeira_do_sertao') {
      for (const e of alive) {
        e.applyStun(def.stunDuration * (e.isBoss ? 0.45 : 1));
        e.applySlow(def.slowFactor, def.slowDuration);
        this.vfxSystem.spawnRing(e.mesh.position.x, e.mesh.position.z, 1.1, 0xdccbb0, 0.5);
      }
      return alive.length;
    }
    if (def.id === 'reforco_volante') {
      this._reinforcement = {
        ownerId,
        timer: def.durationSec,
        shotTimer: 0,
        shotsPerSec: def.shotsPerSec,
        damage: powerDamage(def, level),
      };
      return alive.length;
    }
    if (def.id === 'dinamite' && point) {
      const dmg = powerDamage(def, level);
      this.vfxSystem.spawnExplosion(point.x, point.z, def.aoeRadius, 0xff6229);
      let hit = 0;
      for (const e of alive) {
        const d = Math.hypot(e.mesh.position.x - point.x, e.mesh.position.z - point.z);
        if (d <= def.aoeRadius) {
          hit += 1;
          const falloff = 1 - (d / def.aoeRadius) * 0.35;
          this._powerDamage(e, dmg * falloff * (e.isBoss ? 0.7 : 1), { armorPierce: 0.5, ownerId });
        }
      }
      return hit;
    }
    if (def.id === 'fogueira_sao_joao' && point) {
      this._bonfires.push({
        ownerId,
        x: point.x,
        z: point.z,
        radius: def.aoeRadius,
        dps: powerBurnDps(def, level),
        timer: def.durationSec,
        tick: 0,
      });
      this.vfxSystem.spawnRing(point.x, point.z, def.aoeRadius, 0xff7b2e, 0.8);
      return alive.filter(
        (e) => Math.hypot(e.mesh.position.x - point.x, e.mesh.position.z - point.z) <= def.aoeRadius
      ).length;
    }
    return 0;
  }

  _abilityFireRateMultiplier(tower) {
    let mult = 1;
    for (const buff of this._abilityBuffs) {
      if (buff.timer <= 0) continue;
      if (buff.tower === tower || buff.all) mult *= buff.fireRateMultiplier;
    }
    return mult;
  }
  applyAbility(tower, enemies, level = 1, ownerId = null) {
    if (!tower) return 0;
    const alive = enemies.filter((e) => e.alive);
    const inRange = alive.filter(
      (e) =>
        Math.hypot(e.mesh.position.x - tower.x, e.mesh.position.z - tower.z) <=
        tower.stats.range * this.rangeMultiplier * 1.15
    );
    const scale =
      (1 + Math.max(0, level - 1) * 0.055) * (this.talentBonuses.abilityDamageMultiplier || 1);
    const heroMult = tower.heroDef?.ability?.multiplier || 1;
    const dmg = (base) =>
      base * scale * heroMult * (1 + (tower.level - 1) * 0.35 + tower.overchargeRank * 0.12);
    const hit = (list, base, pierce = 0.35, bossMult = 0.6) => {
      let n = 0;
      for (const e of list) {
        if (!e.alive) continue;
        n++;
        this.vfxSystem.spawnHitSpark(
          e.mesh.position.x,
          1.1,
          e.mesh.position.z,
          tower.def.auraColor,
          true
        );
        this._powerDamage(e, dmg(base) * (e.isBoss ? bossMult : 1), {
          armorPierce: pierce,
          ownerId: ownerId || tower.ownerId,
        });
      }
      return n;
    };
    this.vfxSystem.spawnRing(tower.x, tower.z, 2.2, tower.def.auraColor, 0.7);
    this.soundManager?.playPower?.('chuva_de_balas');
    switch (tower.typeId) {
      case 'volante':
        return hit(inRange, 55);
      case 'bacamarte': {
        const t = [...alive].sort((a, b) => b.progress - a.progress)[0];
        if (!t) return 0;
        const list = alive.filter(
          (e) =>
            Math.hypot(
              e.mesh.position.x - t.mesh.position.x,
              e.mesh.position.z - t.mesh.position.z
            ) <= 3
        );
        this.vfxSystem.spawnExplosion(t.mesh.position.x, t.mesh.position.z, 3, 0xff6229);
        return hit(list, 130, 0.5, 0.7);
      }
      case 'lacador':
        for (const e of inRange) {
          e.applyStun(e.isBoss ? 0.7 : 2.2);
          e.applySlow(0.55, 4);
        }
        return hit(inRange, 25, 0.3, 0.5);
      case 'canhao':
        return hit([...alive].sort((a, b) => b.progress - a.progress).slice(0, 6), 150, 0.85, 0.85);
      case 'luneta': {
        const t = [...alive].sort(
          (a, b) => b.hp + (b.isBoss ? 1e9 : 0) - (a.hp + (a.isBoss ? 1e9 : 0))
        )[0];
        return t ? hit([t], Math.min(900, 220 + t.maxHp * 0.12), 0.95, 0.75) : 0;
      }
      case 'cisterna':
        for (const e of inRange) e.applySlow(0.5, 5);
        return hit(inRange, 70, 0.45, 0.6);
      case 'arrependido':
        this._abilityBuffs.push({ tower, timer: 8, fireRateMultiplier: 2 });
        return 1;
      case 'sanfoneiro':
        this._abilityBuffs.push({ all: true, timer: 8, fireRateMultiplier: 1.45 });
        return 1;
      case 'curandeira': {
        const healed = this.gameState?.healVillage(2) || 0;
        for (const e of alive) e.applySlow(0.35, 4);
        this.eventBus.emit('coop:heal', { ownerId: ownerId || tower.ownerId, amount: healed });
        return Math.max(1, alive.length);
      }
      case 'lampiao':
        return hit(alive, 95, 0.55, 0.65);
      default:
        return 0;
    }
  }

  _acquireTarget(tower, enemies, range) {
    // Mira manual é foco estrito: só atira no inimigo marcado enquanto
    // ele viver; fora de alcance, segura o tiro em vez de trocar de alvo.
    if (tower.manualTarget || tower.manualTargetUid) {
      const manual = tower.manualTarget?.alive
        ? tower.manualTarget
        : enemies.find((e) => e.alive && e.coopUid && e.coopUid === tower.manualTargetUid);
      if (!manual) {
        tower.manualTarget = null;
        tower.manualTargetUid = null;
      } else {
        tower.manualTarget = manual;
        const dist = Math.hypot(manual.mesh.position.x - tower.x, manual.mesh.position.z - tower.z);
        return dist <= range ? manual : null;
      }
    }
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

  _fireTower(tower, target, towers = []) {
    const st = tower.stats;
    const isCrit = st.critChance > 0 && Math.random() < st.critChance;
    const synergy = synergyBonusFor(tower, towers);
    const dmg = Math.round(
      st.damage *
        (this.talentBonuses.damageMultiplier || 1) *
        (isCrit ? st.critMult : 1) *
        synergy.damageMultiplier *
        biomeDamageMultiplier(this.biomeId, tower.def.damageType)
    );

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
    } else if (tower.typeId === 'arrependido' || tower.typeId === 'lampiao') {
      speed = 21;
    } else if (tower.typeId === 'sanfoneiro' || tower.typeId === 'curandeira') {
      mode = 'control';
      speed = 13;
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
      slowFactor: Math.min(0.85, st.slowFactor * synergy.slowMultiplier),
      slowDuration: st.slowDuration,
      stunDuration: st.stunDuration,
      burnDps: st.burnDps * (getBiomeGameplay(this.biomeId).burnMultiplier || 1),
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
    const muzzleDir = new THREE.Vector3(
      target.mesh.position.x - tower.x,
      0,
      target.mesh.position.z - tower.z
    ).normalize();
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
        this.eventBus.emit('enemy:killed', {
          enemy,
          tower: proj.tower,
          ownerId: proj.tower.ownerId || null,
        });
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
    this._reinforcement = null;
    this.talentBonuses = {
      damageMultiplier: 1,
      fireRateMultiplier: 1,
      rangeMultiplier: 1,
      abilityDamageMultiplier: 1,
    };
    this._abilityBuffs = [];
    this._bonfires = [];
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
  }
}
