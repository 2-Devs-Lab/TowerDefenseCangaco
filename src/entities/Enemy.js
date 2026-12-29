import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
  getToonMaterial,
} from '../scene/ToonMaterials.js';

let _nextEnemyId = 1;
const _geomCache = new Map();

function cachedGeom(key, factory) {
  if (!_geomCache.has(key)) {
    _geomCache.set(key, factory());
  }
  return _geomCache.get(key);
}

/**
 * Representa um invasor do bando do cangaço no tabuleiro 3D.
 * Arquétipos:
 * - cabra: Cabra / Jagunço (chapéu meia-lua, gibão marrom)
 * - coiteiro: Coiteiro / Escoteiro (esguio, muito veloz, lenço turquesa/dourado)
 * - rifle: Cangaceiro de Rifle (bornais, cartucheira cruzada, rifle, armadura leve)
 * - chefe_bando: Chefe de Bando (Ondas 5 e 10, escala 1.45x, chapéu adornado, estandarte)
 * - chefe_regiao: Chefe de Região (Níveis 10..100, escala 1.65x, habilidades ativas: escudo/aceleração/cura)
 */
export class Enemy {
  constructor({ typeId, stats, routeIndex = 0, bossTitle = null, ability = null }) {
    this.id = _nextEnemyId++;
    this.typeId = typeId;
    this.name = bossTitle || stats.name;
    this.role = stats.role;
    this.isBoss = Boolean(stats.isBoss);
    this.isRegionalBoss = Boolean(stats.isRegionalBoss);
    this.ability = ability;

    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.baseSpeed = stats.speed;
    this.armor = stats.armor || 0;
    this.ballisticResist = stats.ballisticResist || 0;
    this.slowResistance = stats.slowResistance || 0;
    this.reward = stats.reward;
    this.villageDamage = stats.villageDamage || 1;

    this.routeIndex = routeIndex;
    this.progress = 0;
    this.alive = true;
    this.reachedVillage = false;

    // Status e habilidades
    this.slowFactor = 0; // 0..0.75
    this.slowTimer = 0;
    this.stunTimer = 0;
    this.burnDps = 0;
    this.burnTimer = 0;
    this.bleedDps = 0;
    this.bleedTimer = 0;
    this.hasteBonus = 0;
    this.hasteTimer = 0;

    // Escudo (Chefe de Região)
    this.shieldHp = 0;
    this.maxShieldHp = 0;
    this.shieldTimer = 0;
    this.abilityCooldown = ability ? Math.max(3.5, ability.cooldown * 0.45) : 0;

    this._hitFlashTimer = 0;
    this._walkPhase = Math.random() * Math.PI * 2;
    this._animTime = 0;

    this.mesh = this._buildModel();
    this._buildHealthBar();
  }

  _buildModel() {
    const root = new THREE.Group();
    const isBig = this.isRegionalBoss ? 1.62 : this.isBoss ? 1.42 : this.typeId === 'coiteiro' ? 0.88 : 1.0;

    // Sombra oval de contato no solo (referência visual!)
    root.add(createContactShadow(0.42 * isBig, 0.36 * isBig, 0.4));

    const body = new THREE.Group();
    body.name = 'body';
    root.add(body);

    const palettes = {
      cabra: { coat: 0x8e5630, scarf: 0xd93c2a, hat: 0x6b3d1e, skin: 0xe6b286 },
      coiteiro: { coat: 0x6d5837, scarf: 0x2fa8c9, hat: 0x5c381f, skin: 0xe8ba90 },
      rifle: { coat: 0x5b4636, scarf: 0xe59c24, hat: 0x4f2e19, skin: 0xdfaa7e },
      chefe_bando: { coat: 0x4f2a1d, scarf: 0xd92626, hat: 0x5d3018, skin: 0xe0a87c },
      chefe_regiao: { coat: 0x351b1a, scarf: 0xf2b729, hat: 0x452112, skin: 0xdca174 },
    };
    const pal = palettes[this.typeId] || palettes.cabra;

    // Gibão / torso
    const torsoRadiusTop = this.typeId === 'coiteiro' ? 0.2 : 0.24;
    const torso = createCartoonMesh(
      cachedGeom(`torso_${this.typeId}`, () => new THREE.CylinderGeometry(torsoRadiusTop, torsoRadiusTop + 0.06, 0.44, 8)),
      pal.coat,
      { thickness: 0.042 }
    );
    torso.scale.setScalar(isBig);
    torso.position.y = 0.34 * isBig;
    body.add(torso);

    // Cartucheira cruzada / bornal para Rifle e Chefes
    if (this.typeId === 'rifle' || this.isBoss) {
      const bandolier = createCartoonMesh(
        cachedGeom('bandolier', () => new THREE.BoxGeometry(0.46, 0.09, 0.34)),
        0xc89643,
        { thickness: 0.024 }
      );
      bandolier.scale.setScalar(isBig);
      bandolier.position.set(0, 0.37 * isBig, 0);
      bandolier.rotation.z = 0.55;
      body.add(bandolier);
    }

    // Lenço colorido no pescoço
    const scarf = createCartoonMesh(
      cachedGeom('scarf', () => new THREE.TorusGeometry(0.21, 0.072, 6, 10)),
      pal.scarf,
      { thickness: 0.028 }
    );
    scarf.scale.setScalar(isBig);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.56 * isBig;
    body.add(scarf);

    // Cabeça chibi expressiva
    const head = createCartoonMesh(
      cachedGeom('enemy_head', () => new THREE.SphereGeometry(0.24, 10, 8)),
      pal.skin,
      { thickness: 0.042 }
    );
    head.scale.setScalar(isBig);
    head.position.y = 0.74 * isBig;
    body.add(head);

    // Chapéu de couro (meia-lua estilizada)
    const brim = createCartoonMesh(
      cachedGeom('hat_brim', () => new THREE.CylinderGeometry(0.42, 0.42, 0.075, 10)),
      pal.hat,
      { thickness: 0.038 }
    );
    brim.scale.setScalar(isBig);
    brim.position.y = 0.94 * isBig;
    brim.rotation.x = -0.22;
    body.add(brim);

    const crown = createCartoonMesh(
      cachedGeom('hat_crown', () => new THREE.ConeGeometry(0.25, 0.26, 8)),
      pal.hat,
      { thickness: 0.036 }
    );
    crown.scale.setScalar(isBig);
    crown.position.y = 1.07 * isBig;
    body.add(crown);

    // Estrela dourada no chapéu dos Chefes
    if (this.isBoss) {
      const star = createCartoonMesh(
        cachedGeom('boss_star', () => new THREE.OctahedronGeometry(0.11, 0)),
        0xf7cf47,
        { thickness: 0.02, emissive: 0xd49b1a, emissiveIntensity: 0.35 }
      );
      star.scale.setScalar(isBig);
      star.position.set(0, 1.0 * isBig, 0.28 * isBig);
      body.add(star);

      // Estandarte / Bandeira do Cangaço (inspirado no chefe da referência!)
      const pole = createCartoonMesh(
        cachedGeom('boss_pole', () => new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6)),
        0x5a341b,
        { thickness: 0.018 }
      );
      pole.position.set(0.36 * isBig, 1.1 * isBig, -0.1);
      pole.rotation.z = -0.14;
      body.add(pole);

      const flagColor = this.isRegionalBoss ? 0x9e1b32 : 0xc92c28;
      const flag = createCartoonMesh(
        cachedGeom('boss_flag', () => new THREE.BoxGeometry(0.58, 0.68, 0.06)),
        flagColor,
        { thickness: 0.028 }
      );
      flag.position.set(0.66 * isBig, 1.66 * isBig, -0.1);
      flag.rotation.z = -0.14;
      body.add(flag);
    }

    // Rifle para Cangaceiro de Rifle
    if (this.typeId === 'rifle') {
      const gun = createCartoonMesh(
        cachedGeom('enemy_rifle', () => new THREE.BoxGeometry(0.09, 0.1, 0.72)),
        0x3b3533,
        { thickness: 0.022 }
      );
      gun.position.set(0.28, 0.42, 0.26);
      body.add(gun);
    }

    // Bolha de escudo temporário (invisível até Chefe de Região ativar escudo)
    if (this.isRegionalBoss) {
      const shieldMesh = new THREE.Mesh(
        cachedGeom('boss_shield_sphere', () => new THREE.SphereGeometry(1.05, 14, 12)),
        new THREE.MeshBasicMaterial({
          color: 0xf7cf47,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        })
      );
      shieldMesh.position.y = 0.88;
      shieldMesh.visible = false;
      shieldMesh.name = 'shield_bubble';
      root.add(shieldMesh);
      this._shieldBubble = shieldMesh;
    }

    // Indicador visual de lentidão (anel ciano no pé)
    const slowRing = new THREE.Mesh(
      cachedGeom('slow_ring', () => {
        const g = new THREE.RingGeometry(0.32, 0.46, 14);
        g.rotateX(-Math.PI / 2);
        return g;
      }),
      new THREE.MeshBasicMaterial({
        color: 0x45e0cf,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    slowRing.position.y = 0.05;
    slowRing.visible = false;
    root.add(slowRing);
    this._slowRing = slowRing;

    // Indicador de flash de impacto (anéis rápidos)
    this._bodyGroup = body;
    this._scaleBase = isBig;
    return root;
  }

  _buildHealthBar() {
    const width = this.isBoss ? 1.35 : 0.78;
    const height = this.isBoss ? 0.16 : 0.11;

    const group = new THREE.Group();
    group.position.y = (this.isRegionalBoss ? 2.6 : this.isBoss ? 2.25 : 1.52);

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.08, height + 0.06),
      new THREE.MeshBasicMaterial({ color: 0x241610, side: THREE.DoubleSide })
    );
    group.add(bg);

    const fillGeom = new THREE.PlaneGeometry(width, height);
    const fillMat = new THREE.MeshBasicMaterial({
      color: this.isBoss ? 0xe53935 : 0x52c445,
      side: THREE.DoubleSide,
    });
    const fill = new THREE.Mesh(fillGeom, fillMat);
    fill.position.z = 0.005;
    group.add(fill);

    this.mesh.add(group);
    this._hpBarGroup = group;
    this._hpFill = fill;
    this._hpBarWidth = width;
    this._hpBarGroup.visible = this.isBoss;
  }

  updateHealthBarVisual(camera) {
    if (!this._hpBarGroup) return;
    if (this.hp < this.maxHp || this.isBoss) {
      this._hpBarGroup.visible = true;
    }
    if (!this._hpBarGroup.visible) return;

    if (camera) {
      this._hpBarGroup.quaternion.copy(camera.quaternion);
    }
    const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));
    this._hpFill.scale.x = Math.max(0.001, ratio);
    this._hpFill.position.x = -((1 - ratio) * this._hpBarWidth) / 2;

    if (this.shieldHp > 0) {
      this._hpFill.material.color.setHex(0xf7cf47);
    } else if (this.isBoss) {
      this._hpFill.material.color.setHex(0xe53935);
    } else if (ratio > 0.5) {
      this._hpFill.material.color.setHex(0x52c445);
    } else if (ratio > 0.25) {
      this._hpFill.material.color.setHex(0xf2a922);
    } else {
      this._hpFill.material.color.setHex(0xe04030);
    }
  }

  /**
   * Aplica dano considerando tipo de dano, armadura, resistência balística e escudo de chefe.
   */
  takeDamage(rawAmount, { damageType = 'ballistic', armorPierce = 0 } = {}) {
    if (!this.alive) return 0;

    let amount = rawAmount;

    // Redução por armadura (perfuração ignora parcial ou totalmente)
    const effectiveArmor = Math.max(0, this.armor * (1 - Math.min(1, armorPierce)));
    amount *= 1 - effectiveArmor;

    // Resistência balística (modificador Couro Curtido)
    if (damageType === 'ballistic' && this.ballisticResist > 0) {
      amount *= 1 - this.ballisticResist;
    }

    amount = Math.max(1, amount);

    // Escudo temporário do Chefe de Região absorve primeiro
    if (this.shieldHp > 0) {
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
    return amount;
  }

  applySlow(factor, duration) {
    const effective = Math.min(0.75, factor * (1 - this.slowResistance));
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

  /**
   * Atualiza movimentação, debuffs, animação e habilidade ativa de Chefe de Região.
   */
  update(dt, pathSystem, allEnemies, vfxSystem, eventBus) {
    if (!this.alive) return;
    this._animTime += dt;

    // 1. Dano contínuo (queimadura / sangramento)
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

    // 2. Expiração de buffs/debuffs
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

    // 3. Habilidade ativa de Chefe de Região
    if (this.isRegionalBoss && this.ability && this.progress > 0.08 && this.progress < 0.92) {
      this.abilityCooldown -= dt;
      if (this.abilityCooldown <= 0) {
        this._triggerRegionalAbility(allEnemies, vfxSystem, eventBus);
        this.abilityCooldown = this.ability.cooldown;
      }
    }

    // 4. Movimento ao longo da rota (respeitando zonas de lama/cascalho)
    const zone = pathSystem.getTerrainZone(this.routeIndex, this.progress);
    let effectiveSlow = this.slowFactor;
    let terrainSpeedMult = 1.0;

    if (zone === 'gravel') {
      terrainSpeedMult = 1.18;
    } else if (zone === 'mud') {
      effectiveSlow *= 0.75; // lama seca reduz eficácia de slow externo em 25%
    }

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

    // 5. Animação saltitante estilo cartoon + indicadores visuais
    const speedRatio = currentSpeed / Math.max(0.5, this.baseSpeed);
    if (this._bodyGroup) {
      const bounce = this.stunTimer > 0 ? 0 : Math.abs(Math.sin(this._animTime * (8.5 + speedRatio * 2.5) + this._walkPhase));
      this._bodyGroup.position.y = bounce * 0.13;
      this._bodyGroup.rotation.z = Math.sin(this._animTime * 9 + this._walkPhase) * 0.09 * (this.stunTimer > 0 ? 0 : 1);

      // Efeito elástico rápido de impacto
      if (this._hitFlashTimer > 0) {
        this._hitFlashTimer = Math.max(0, this._hitFlashTimer - dt);
        const squash = 1 + (this._hitFlashTimer / 0.11) * 0.16;
        this._bodyGroup.scale.set(squash, 1 / squash, squash);
      } else {
        this._bodyGroup.scale.set(1, 1, 1);
      }
    }

    if (this._slowRing) {
      this._slowRing.visible = this.slowTimer > 0 || this.stunTimer > 0;
    }
    if (this._shieldBubble && this._shieldBubble.visible) {
      const p = 1 + Math.sin(this._animTime * 8) * 0.05;
      this._shieldBubble.scale.setScalar(p);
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
      vfxSystem?.spawnRing(pos.x, pos.z, 1.8, ab.color, 0.5);
    } else if (ab.id === 'haste') {
      this.applyHaste(ab.speedBonus * 0.6, ab.duration);
      for (const ally of allEnemies) {
        if (!ally.alive) continue;
        const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
        if (d <= ab.radius) {
          ally.applyHaste(ab.speedBonus, ab.duration);
        }
      }
      vfxSystem?.spawnRing(pos.x, pos.z, ab.radius, ab.color, 0.6);
    } else if (ab.id === 'heal') {
      for (const ally of allEnemies) {
        if (!ally.alive) continue;
        const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
        if (d <= ab.radius) {
          ally.heal(ally.maxHp * ab.healFraction);
        }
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
    if (this.mesh && scene) {
      scene.remove(this.mesh);
    }
    if (this._hpFill) {
      this._hpFill.geometry.dispose();
      this._hpFill.material.dispose();
    }
  }
}
