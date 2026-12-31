import * as THREE from 'three';
import { createCartoonMesh } from '../scene/ToonMaterials.js';

const _projGeomCache = new Map();
function cachedGeom(key, fn) {
  if (!_projGeomCache.has(key)) _projGeomCache.set(key, fn());
  return _projGeomCache.get(key);
}

/**
 * Projéteis de combate:
 * - direct (Volante / Canhão Quebra-Couro)
 * - arc (Bacamarteiro / Morteiro com arco parabólico + explosão AoE)
 * - control (Laçador / Espinhos com anel de lentidão)
 * - pierceLine (Foguetão de Cordel perfurando múltiplos alvos em linha)
 */
export class Projectile {
  constructor({
    tower,
    startPos,
    target,
    mode = 'direct',
    damage,
    damageType,
    armorPierce = 0,
    isCrit = false,
    aoeRadius = 0,
    slowFactor = 0,
    slowDuration = 0,
    stunDuration = 0,
    burnDps = 0,
    burnDuration = 0,
    bleedDps = 0,
    bossBonus = 1.0,
    pierceCount = 1,
    color = 0xffe066,
    speed = 15,
  }) {
    this.tower = tower;
    this.mode = mode;
    this.target = target;
    this.damage = damage;
    this.damageType = damageType;
    this.armorPierce = armorPierce;
    this.isCrit = isCrit;
    this.aoeRadius = aoeRadius;
    this.slowFactor = slowFactor;
    this.slowDuration = slowDuration;
    this.stunDuration = stunDuration;
    this.burnDps = burnDps;
    this.burnDuration = burnDuration;
    this.bleedDps = bleedDps;
    this.bossBonus = bossBonus;
    this.pierceCount = pierceCount;
    this.color = color;
    this.speed = speed;

    this.alive = true;
    this.startPos = startPos.clone();
    this.pos = startPos.clone();
    this.targetPos = target ? target.mesh.position.clone().setY(0.6) : startPos.clone();

    // Para arco parabólico (Bacamarteiro)
    this.flightProgress = 0;
    const dist = Math.max(0.5, this.startPos.distanceTo(this.targetPos));
    this.flightDuration = Math.max(0.22, dist / this.speed);
    this.arcHeight = mode === 'arc' ? Math.min(3.4, 1.25 + dist * 0.28) : 0;

    // Para foguetão perfurante em linha
    this.hitIds = new Set();
    const dir = new THREE.Vector3().subVectors(this.targetPos, this.startPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(1, 0, 0);
    dir.normalize();
    this.direction = dir;
    this.traveled = 0;
    this.maxDistance = tower.stats.range * 1.25;

    this.mesh = this._buildMesh();
    this.mesh.position.copy(this.pos);
  }

  _buildMesh() {
    if (this.mode === 'arc') {
      return createCartoonMesh(
        cachedGeom('proj_mortar', () => new THREE.SphereGeometry(0.22, 8, 6)),
        0x363030,
        { thickness: 0, emissive: 0xff5a22, emissiveIntensity: 0.45, castShadow: false }
      );
    }
    if (this.mode === 'pierceLine') {
      const m = createCartoonMesh(
        cachedGeom('proj_rocket', () => new THREE.ConeGeometry(0.16, 0.56, 7)),
        0xd966ff,
        { thickness: 0, emissive: 0xb44cff, emissiveIntensity: 0.6, castShadow: false }
      );
      m.rotation.x = Math.PI / 2;
      return m;
    }
    if (this.mode === 'control') {
      return createCartoonMesh(
        cachedGeom('proj_thorn', () => new THREE.OctahedronGeometry(0.17, 0)),
        0x5be3d4,
        { thickness: 0, emissive: 0x26b5a5, emissiveIntensity: 0.5, castShadow: false }
      );
    }
    // Bala rápida de Volante / Canhão Quebra-Couro
    const r = this.tower.typeId === 'canhao' ? 0.2 : 0.13;
    return createCartoonMesh(
      cachedGeom(`proj_ball_${r}`, () => new THREE.SphereGeometry(r, 7, 6)),
      this.isCrit ? 0xff4040 : this.color,
      { thickness: 0, emissive: this.color, emissiveIntensity: 0.65, castShadow: false }
    );
  }

  update(dt, enemies, onImpact) {
    if (!this.alive) return;

    if (this.mode === 'arc') {
      this.flightProgress += dt / this.flightDuration;
      const t = Math.min(1, this.flightProgress);
      this.pos.lerpVectors(this.startPos, this.targetPos, t);
      this.pos.y += Math.sin(t * Math.PI) * this.arcHeight;
      this.mesh.position.copy(this.pos);
      if (t >= 1) {
        this.alive = false;
        onImpact(this, this.targetPos, null);
      }
      return;
    }

    if (this.mode === 'pierceLine') {
      const step = this.speed * dt;
      this.pos.addScaledVector(this.direction, step);
      this.pos.y = 0.72;
      this.traveled += step;
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.y = Math.atan2(this.direction.x, this.direction.z);

      for (const enemy of enemies) {
        if (!enemy.alive || this.hitIds.has(enemy.id)) continue;
        const d = Math.hypot(
          enemy.mesh.position.x - this.pos.x,
          enemy.mesh.position.z - this.pos.z
        );
        if (d <= 0.75) {
          this.hitIds.add(enemy.id);
          onImpact(this, enemy.mesh.position, enemy, this.hitIds.size >= this.pierceCount);
          if (this.hitIds.size >= this.pierceCount) {
            this.alive = false;
            return;
          }
        }
      }

      if (this.traveled >= this.maxDistance) {
        this.alive = false;
        if (this.aoeRadius > 0) {
          onImpact(this, this.pos, null, true);
        }
      }
      return;
    }

    // Modo 'direct' ou 'control' (teleguiado leve até o alvo)
    if (this.target && this.target.alive) {
      this.targetPos.set(this.target.mesh.position.x, 0.68, this.target.mesh.position.z);
    }

    const toTarget = new THREE.Vector3().subVectors(this.targetPos, this.pos);
    const dist = toTarget.length();
    const step = this.speed * dt;

    if (dist <= step + 0.25) {
      this.pos.copy(this.targetPos);
      this.mesh.position.copy(this.pos);
      this.alive = false;
      onImpact(this, this.targetPos, this.target && this.target.alive ? this.target : null);
      return;
    }

    toTarget.normalize();
    this.pos.addScaledVector(toTarget, step);
    this.mesh.position.copy(this.pos);
  }
}
