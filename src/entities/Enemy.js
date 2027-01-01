import * as THREE from 'three';
import {
  createContactShadow,
  trimSmallMeshShadows,
} from '../scene/ToonMaterials.js';
import { createDrawnCharacter } from '../scene/DrawnSprites.js';
import { PALETTE, STATE_COLORS } from '../scene/Palette.js';
import { bossPhaseForHp, bossProfile } from '../core/Expansion.js';
import { popScale, prefersReducedMotion } from '../utils/Juice.js';

let _nextEnemyId = 1;
const _geomCache = new Map();

function cachedGeom(key, factory) {
  if (!_geomCache.has(key)) {
    _geomCache.set(key, factory());
  }
  return _geomCache.get(key);
}

/**
 * Invasor do bando do cangaço remodelado (EPIC-12):
 * - Rosto chibi expressivo pintado em textura
 * - Pernas e braços articulados balançando na marcha
 * - Chapéu de cangaceiro meia-lua com aba frontal dobrada e estrelas metálicas
 * - Bornais de couro, cartucheira, peixeira/rifle e estandarte + ombreiras nos Chefes
 */
export class Enemy {
  constructor({
    typeId,
    stats,
    routeIndex = 0,
    bossTitle = null,
    ability = null,
    riderStats = null,
    coopUid = null,
  }) {
    this.id = _nextEnemyId++;
    // Id determinístico no coop (onda+ordem de spawn) p/ deduplicar no servidor.
    this.coopUid = coopUid;
    this.typeId = typeId;
    this.name = bossTitle || stats.name;
    this.role = stats.role;
    this.isBoss = Boolean(stats.isBoss);
    this.isRegionalBoss = Boolean(stats.isRegionalBoss);
    this.ability = ability;
    this.stats = stats;
    this.riderStats = riderStats;

    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.baseSpeed = stats.speed;
    this.armor = stats.armor || 0;
    this.ballisticResist = stats.ballisticResist || 0;
    this.slowResistance = stats.slowResistance || 0;
    this.damageResist = stats.damageResist || {};
    this.damageVuln = stats.damageVuln || {};
    this.slowVulnerability = stats.slowVulnerability || 1;
    this.healAura = stats.healAura || null;
    this._healAuraTimer = 1.2;
    this.reward = stats.reward;
    this.villageDamage = stats.villageDamage || 1;

    this.routeIndex = routeIndex;
    this.waveNumber = 0;
    this.progress = 0;
    this.alive = true;
    this.reachedVillage = false;

    this.slowFactor = 0;
    this.slowTimer = 0;
    this.stunTimer = 0;
    this.burnDps = 0;
    this.burnTimer = 0;
    this.bleedDps = 0;
    this.bleedTimer = 0;
    this.hasteBonus = 0;
    this.hasteTimer = 0;

    this.shieldHp = 0;
    this.maxShieldHp = 0;
    this.shieldTimer = 0;
    this.abilityCooldown = ability ? Math.max(3.5, ability.cooldown * 0.45) : 0;
    this.bossProfile = this.isBoss ? bossProfile({ typeId }) : null;
    this.bossPhase = null;
    this._baseArmor = this.armor;

    this._hitFlashTimer = 0;
    this._walkPhase = Math.random() * Math.PI * 2;
    this._animTime = 0;

    this.mesh = this._buildModel();
    trimSmallMeshShadows(this.mesh);
    this._buildHealthBar();
    this._buildManualTargetMarker();
    // Mira manual: qualquer parte do boneco resolve para este inimigo.
    this.mesh.traverse((node) => {
      node.userData.enemy = this;
    });
  }

  _buildModel() {
    const root = new THREE.Group();
    const cart = this.typeId === 'carro_boi';
    const s = this.isRegionalBoss
      ? 1.45
      : this.isBoss
        ? 1.3
        : this.typeId === 'coiteiro' || this.typeId === 'corredor_polvora'
          ? 0.9
          : this.typeId === 'couraceiro'
            ? 1.12
            : 1.0;
    root.add(createContactShadow(cart ? 1.05 : 0.52 * s, cart ? 0.72 : 0.42 * s, 0.42));
    // Mob desenhado 2D do visual aprovado: 1 plano, atlas compartilhado.
    this._drawnSprite = createDrawnCharacter({
      kind: 'enemy',
      typeId: this.typeId,
      scale: cart ? 1 : s,
    });
    root.add(this._drawnSprite.group);
    this._bodyGroup = this._drawnSprite.group;
    this._scaleBase = s;
    this._bodyBaseScale = { x: 1, y: 1, z: 1 };
    this._legL = this._legR = this._armL = this._armR = null;
    this._hatGroup = this._drawnSprite.group;
    this._headGroup = this._drawnSprite.group;
    this._scarfTail = this._capeMesh = this._flagMesh = this._oxTail = null;
    this._cartWheels = [];
    this._cartRiders = [];
    if (this.isRegionalBoss) {
      const shieldMesh = new THREE.Mesh(
        cachedGeom('boss_shield_sphere', () => new THREE.SphereGeometry(1.25, 14, 12)),
        new THREE.MeshBasicMaterial({
          color: 0xf7cf47,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        })
      );
      shieldMesh.position.y = 1.05;
      shieldMesh.visible = false;
      root.add(shieldMesh);
      this._shieldBubble = shieldMesh;
    }
    const slowRing = new THREE.Mesh(
      cachedGeom('slow_ring', () => {
        const g = new THREE.RingGeometry(0.4, 0.56, 14);
        g.rotateX(-Math.PI / 2);
        return g;
      }),
      new THREE.MeshBasicMaterial({
        color: 0x45e0cf,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    slowRing.position.y = 0.05;
    slowRing.visible = false;
    root.add(slowRing);
    this._slowRing = slowRing;
    return root;
  }

  /** Morte desenhada: frame de queda por instantes, sem travar a onda. */
  beginDeathVisual() {
    this._deathTimer = 0.5;
    this._drawnSprite?.setFrame('death');
    if (this._hpBarGroup) this._hpBarGroup.visible = false;
    if (this._slowRing) this._slowRing.visible = false;
    if (this._shieldBubble) this._shieldBubble.visible = false;
  }

  updateDeathVisual(dt) {
    this._deathTimer = Math.max(0, (this._deathTimer || 0) - dt);
    if (this._drawnSprite) {
      const t = 1 - this._deathTimer / 0.5;
      this._drawnSprite.material.opacity = Math.max(0, 1 - t * t);
      this._drawnSprite.group.position.y = -t * 0.12;
    }
    return this._deathTimer > 0;
  }

  _buildHealthBar() {
    const width = this.isBoss || this.typeId === 'carro_boi' ? 1.42 : 0.82;
    const height = this.isBoss ? 0.16 : 0.11;

    const group = new THREE.Group();
    group.position.y = this.isRegionalBoss
      ? 2.75
      : this.isBoss
        ? 2.38
        : this.typeId === 'carro_boi'
          ? 2.15
          : 1.66;

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.08, height + 0.06),
      new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.DoubleSide })
    );
    group.add(bg);

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: this.isBoss ? STATE_COLORS.hpLow : STATE_COLORS.hpGood,
        side: THREE.DoubleSide,
      })
    );
    fill.position.z = 0.005;
    group.add(fill);

    this.mesh.add(group);
    this._hpBarGroup = group;
    this._hpFill = fill;
    this._hpBarWidth = width;
    this._hpBarGroup.visible = this.isBoss || this.typeId === 'carro_boi';
  }

  _buildManualTargetMarker() {
    const radius = this.isBoss || this.typeId === 'carro_boi' ? 0.95 : 0.62;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.09, 40),
      new THREE.MeshBasicMaterial({
        color: 0xff2e63,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.045;
    ring.visible = false;
    ring.renderOrder = 20;
    this.mesh.add(ring);
    this._manualTargetMarker = ring;
  }

  setManualTargetVisual(on) {
    if (this._manualTargetMarker) this._manualTargetMarker.visible = Boolean(on);
  }

  updateHealthBarVisual(camera) {
    if (!this._hpBarGroup) return;
    if (this.hp < this.maxHp || this.isBoss) {
      this._hpBarGroup.visible = true;
    }
    if (!this._hpBarGroup.visible) return;
    if (camera) this._hpBarGroup.quaternion.copy(camera.quaternion);

    const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));
    this._hpFill.scale.x = Math.max(0.001, ratio);
    this._hpFill.position.x = -((1 - ratio) * this._hpBarWidth) / 2;

    if (this.shieldHp > 0) {
      this._hpFill.material.color.setHex(STATE_COLORS.shield);
    } else if (this.isBoss) {
      this._hpFill.material.color.setHex(STATE_COLORS.hpLow);
    } else if (ratio > 0.5) {
      this._hpFill.material.color.setHex(STATE_COLORS.hpGood);
    } else if (ratio > 0.25) {
      this._hpFill.material.color.setHex(STATE_COLORS.hpMid);
    } else {
      this._hpFill.material.color.setHex(STATE_COLORS.hpLow);
    }
  }

  takeDamage(rawAmount, { damageType = 'ballistic', armorPierce = 0 } = {}) {
    if (!this.alive) return { dealt: 0, absorbedByShield: false };

    let amount = rawAmount;
    const effectiveArmor = Math.max(0, this.armor * (1 - Math.min(1, armorPierce)));
    amount *= 1 - effectiveArmor;

    if (damageType === 'ballistic' && this.ballisticResist > 0) {
      amount *= 1 - this.ballisticResist;
    }
    if (this.damageResist[damageType]) amount *= 1 - this.damageResist[damageType];
    if (this.damageVuln[damageType]) amount *= this.damageVuln[damageType];
    amount = Math.max(1, amount);

    let absorbedByShield = false;
    if (this.shieldHp > 0) {
      absorbedByShield = true;
      const absorbed = Math.min(this.shieldHp, amount);
      this.shieldHp -= absorbed;
      amount -= absorbed;
      if (this.shieldHp <= 0) {
        this.shieldHp = 0;
        this.shieldTimer = 0;
        if (this._shieldBubble) this._shieldBubble.visible = false;
      }
    }

    if (amount > 0) {
      this.hp -= amount;
    }
    this._hitFlashTimer = 0.11;

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
    return { dealt: amount, absorbedByShield };
  }

  applySlow(factor, duration) {
    const effective = Math.min(0.8, factor * (1 - this.slowResistance) * this.slowVulnerability);
    if (effective >= this.slowFactor) {
      this.slowFactor = effective;
      this.slowTimer = Math.max(this.slowTimer, duration);
    } else {
      this.slowTimer = Math.max(this.slowTimer, duration * 0.6);
    }
  }

  applyStun(duration) {
    const effective = duration * (1 - this.slowResistance * 0.7);
    this.stunTimer = Math.max(this.stunTimer, effective);
  }

  applyBurn(dps, duration) {
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTimer = Math.max(this.burnTimer, duration);
  }

  applyBleed(dps, duration) {
    this.bleedDps = Math.max(this.bleedDps, dps);
    this.bleedTimer = Math.max(this.bleedTimer, duration);
  }

  applyHaste(bonus, duration) {
    this.hasteBonus = Math.max(this.hasteBonus, bonus);
    this.hasteTimer = Math.max(this.hasteTimer, duration);
  }

  heal(amount) {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  update(dt, pathSystem, allEnemies, vfxSystem, eventBus) {
    if (!this.alive) return;
    if (this.isBoss && this.bossProfile) {
      const phase = bossPhaseForHp(this.bossProfile, this.hp, this.maxHp);
      if (phase && phase.id !== this.bossPhase?.id) {
        this.bossPhase = phase;
        this.armor = Math.min(0.68, this._baseArmor + phase.armorBonus);
        this.applyHaste(phase.speedBonus, 9999);
        if (phase.shieldFraction) {
          this.shieldHp = Math.max(this.shieldHp, Math.round(this.maxHp * phase.shieldFraction));
          this.maxShieldHp = Math.max(this.maxShieldHp, this.shieldHp);
          this.shieldTimer = 9999;
          if (this._shieldBubble) this._shieldBubble.visible = true;
        }
        eventBus?.emit('boss:phase', { enemy: this, phase, bossName: this.name });
        eventBus?.emit('ui:toast', {
          message: `💀 ${this.name} entrou em ${phase.name}!`,
          type: 'boss',
        });
      }
    }
    this._animTime += dt;

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.takeDamage(this.burnDps * dt, { damageType: 'explosive', armorPierce: 0.5 });
      if (!this.alive) return;
    }
    if (this.bleedTimer > 0) {
      this.bleedTimer = Math.max(0, this.bleedTimer - dt);
      this.takeDamage(this.bleedDps * dt, { damageType: 'pierce', armorPierce: 0.8 });
      if (!this.alive) return;
    }

    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer === 0) this.slowFactor = 0;
    }
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
    }
    if (this.hasteTimer > 0) {
      this.hasteTimer = Math.max(0, this.hasteTimer - dt);
      if (this.hasteTimer === 0) this.hasteBonus = 0;
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer === 0) {
        this.shieldHp = 0;
        if (this._shieldBubble) this._shieldBubble.visible = false;
      }
    }

    if (this.healAura && allEnemies) {
      this._healAuraTimer -= dt;
      if (this._healAuraTimer <= 0) {
        this._healAuraTimer = this.healAura.cooldown;
        for (const ally of allEnemies) {
          if (!ally.alive || ally === this || ally.hp >= ally.maxHp) continue;
          const d = Math.hypot(
            ally.mesh.position.x - this.mesh.position.x,
            ally.mesh.position.z - this.mesh.position.z
          );
          if (d <= this.healAura.radius) {
            ally.heal(ally.maxHp * this.healAura.fractionPerSec * this.healAura.cooldown);
          }
        }
        vfxSystem?.spawnRing?.(this.mesh.position.x, this.mesh.position.z, 1.2, 0x4cd964, 0.4);
      }
    }

    if (this.isRegionalBoss && this.ability && this.progress > 0.08 && this.progress < 0.92) {
      this.abilityCooldown -= dt;
      if (this.abilityCooldown <= 0) {
        this._triggerRegionalAbility(allEnemies, vfxSystem, eventBus);
        this.abilityCooldown = this.ability.cooldown;
      }
    }

    const zone = pathSystem.getTerrainZone(this.routeIndex, this.progress);
    let effectiveSlow = this.slowFactor;
    let terrainSpeedMult = 1.0;
    if (zone === 'gravel') terrainSpeedMult = 1.18;
    else if (zone === 'mud') effectiveSlow *= 0.75;

    const currentSpeed =
      this.stunTimer > 0
        ? 0
        : this.baseSpeed * (1 - effectiveSlow) * (1 + this.hasteBonus) * terrainSpeedMult;

    const routeLen = pathSystem.getLength(this.routeIndex);
    this.progress += (currentSpeed * dt) / routeLen;

    if (this.progress >= 1) {
      this.progress = 1;
      this.reachedVillage = true;
      this.alive = false;
      return;
    }

    const sample = pathSystem.sample(this.routeIndex, this.progress);
    this.mesh.position.set(sample.x, 0, sample.z);
    this.mesh.rotation.y = sample.yaw;

    const speedRatio = currentSpeed / Math.max(0.5, this.baseSpeed);
    const stride =
      this.stunTimer > 0
        ? 0
        : Math.sin(this._animTime * (8.5 + speedRatio * 3.0) + this._walkPhase);
    // Marcha desenhada: frames walk0/walk1, flip pela direção da rota.
    if (this._drawnSprite) {
      this._drawnSprite.setFacingYaw(sample.yaw);
      if (this._hitFlashTimer > 0) this._drawnSprite.setFrame('hit');
      else if (this.stunTimer > 0 || prefersReducedMotion()) this._drawnSprite.setFrame('idle0');
      else this._drawnSprite.setFrame(stride >= 0 ? 'walk0' : 'walk1');
      this._drawnSprite.setHitFlash(this._hitFlashTimer > 0);
    }
    this._footDustTimer = (this._footDustTimer || 0) - dt;
    if (currentSpeed > 0.2 && this._footDustTimer <= 0 && vfxSystem?.spawnFootDust) {
      this._footDustTimer = this.isBoss ? 0.16 : 0.24;
      vfxSystem.spawnFootDust(this.mesh.position.x, this.mesh.position.z, this.isBoss);
    }

    if (this._bodyGroup) {
      const reduced = prefersReducedMotion();
      const pop = reduced ? 1 : popScale(this._animTime, 0.28, 0.13);
      this._bodyGroup.position.y = reduced ? 0 : Math.abs(stride) * 0.05;
      if (this._hitFlashTimer > 0) {
        this._hitFlashTimer = Math.max(0, this._hitFlashTimer - dt);
      }
      this._bodyGroup.scale.set(pop, pop, pop);
    }

    if (this._slowRing) {
      this._slowRing.visible = this.slowTimer > 0 || this.stunTimer > 0;
    }
    if (this._shieldBubble && this._shieldBubble.visible) {
      this._shieldBubble.scale.setScalar(1 + Math.sin(this._animTime * 8) * 0.05);
    }
  }

  _triggerRegionalAbility(allEnemies, vfxSystem, eventBus) {
    const ab = this.ability;
    const pos = this.mesh.position;

    if (ab.id === 'shield') {
      this.maxShieldHp = Math.round(this.maxHp * ab.shieldFraction);
      this.shieldHp = this.maxShieldHp;
      this.shieldTimer = ab.duration;
      if (this._shieldBubble) this._shieldBubble.visible = true;
      vfxSystem?.spawnRing(pos.x, pos.z, 1.9, ab.color, 0.5);
    } else if (ab.id === 'haste') {
      this.applyHaste(ab.speedBonus * 0.6, ab.duration);
      for (const ally of allEnemies) {
        if (!ally.alive) continue;
        const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
        if (d <= ab.radius) ally.applyHaste(ab.speedBonus, ab.duration);
      }
      vfxSystem?.spawnRing(pos.x, pos.z, ab.radius, ab.color, 0.6);
    } else if (ab.id === 'heal') {
      for (const ally of allEnemies) {
        if (!ally.alive) continue;
        const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
        if (d <= ab.radius) ally.heal(ally.maxHp * ab.healFraction);
      }
      vfxSystem?.spawnRing(pos.x, pos.z, ab.radius, ab.color, 0.65);
    }

    eventBus?.emit('boss:ability', {
      bossName: this.name,
      abilityName: ab.name,
      abilityId: ab.id,
    });
  }

  dispose(scene) {
    if (this.mesh && scene) scene.remove(this.mesh);
    if (this._hpFill) {
      this._hpFill.geometry.dispose();
      this._hpFill.material.dispose();
    }
  }
}
