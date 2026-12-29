import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
} from '../scene/ToonMaterials.js';
import {
  getFaceTexture,
  getLeatherTexture,
} from '../scene/ProceduralTextures.js';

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

    this._hitFlashTimer = 0;
    this._walkPhase = Math.random() * Math.PI * 2;
    this._animTime = 0;

    this.mesh = this._buildModel();
    this._buildHealthBar();
  }

  _buildModel() {
    const root = new THREE.Group();
    const s = this.isRegionalBoss ? 1.62 : this.isBoss ? 1.42 : this.typeId === 'coiteiro' ? 0.88 : 1.0;

    // Sombra oval de contato no chão
    root.add(createContactShadow(0.46 * s, 0.38 * s, 0.42));

    const body = new THREE.Group();
    body.name = 'body';
    body.scale.setScalar(s);
    root.add(body);

    const palettes = {
      cabra: { coat: '#8e5630', pants: 0x5c3c24, scarf: 0xd93c2a, hat: 0x6b3d1e },
      coiteiro: { coat: '#6b5634', pants: 0x453a28, scarf: 0x2fa8c9, hat: 0x59361d },
      rifle: { coat: '#594435', pants: 0x3b312a, scarf: 0xe59c24, hat: 0x4a2a16 },
      chefe_bando: { coat: '#4f291c', pants: 0x2e1a14, scarf: 0xd92626, hat: 0x592c14 },
      chefe_regiao: { coat: '#361a1a', pants: 0x201010, scarf: 0xf2b729, hat: 0x3d1a0d },
    };
    const pal = palettes[this.typeId] || palettes.cabra;
    const leatherTex = getLeatherTexture(pal.coat);

    // Pernas articuladas + alpercatas de couro
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.12, 0.24, 0);
      const leg = createCartoonMesh(
        cachedGeom('enemy_leg', () => new THREE.CapsuleGeometry(0.075, 0.14, 4, 6)),
        pal.pants,
        { thickness: 0.025 }
      );
      leg.position.y = -0.11;
      pivot.add(leg);

      const boot = createCartoonMesh(
        cachedGeom('enemy_boot', () => new THREE.BoxGeometry(0.14, 0.09, 0.2)),
        0x3b2314,
        { thickness: 0.02 }
      );
      boot.position.set(0, -0.2, 0.04);
      pivot.add(boot);
      return pivot;
    };

    this._legL = makeLeg(-1);
    this._legR = makeLeg(1);
    body.add(this._legL, this._legR);

    // Gibão de couro texturizado
    const torso = createCartoonMesh(
      cachedGeom('enemy_torso_v2', () => new THREE.CylinderGeometry(0.24, 0.28, 0.42, 9)),
      0xffffff,
      { thickness: 0.04, map: leatherTex }
    );
    torso.position.y = 0.44;
    body.add(torso);

    // Bornal de couro na cintura
    const satchel = createCartoonMesh(
      cachedGeom('enemy_satchel', () => new THREE.BoxGeometry(0.16, 0.2, 0.22)),
      0x9b6633,
      { thickness: 0.024 }
    );
    satchel.position.set(-0.27, 0.38, -0.02);
    satchel.rotation.z = 0.15;
    body.add(satchel);

    // Cartucheira cruzada com balas douradas (Rifle e Chefes)
    if (this.typeId === 'rifle' || this.isBoss) {
      const bandolier = createCartoonMesh(
        cachedGeom('bandolier_v2', () => new THREE.BoxGeometry(0.48, 0.095, 0.34)),
        0xcf9b3e,
        { thickness: 0.024 }
      );
      bandolier.position.set(0, 0.47, 0);
      bandolier.rotation.z = 0.52;
      body.add(bandolier);
    }

    // Braços articulados + armas temáticas
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.28, 0.56, 0);
      const sleeve = createCartoonMesh(
        cachedGeom('enemy_arm', () => new THREE.CapsuleGeometry(0.068, 0.18, 4, 6)),
        0xffffff,
        { thickness: 0.024, map: leatherTex }
      );
      sleeve.position.y = -0.11;
      pivot.add(sleeve);

      const hand = createCartoonMesh(
        cachedGeom('enemy_hand', () => new THREE.SphereGeometry(0.072, 6, 5)),
        0xe5b085,
        { thickness: 0.02 }
      );
      hand.position.y = -0.22;
      pivot.add(hand);
      return pivot;
    };

    this._armL = makeArm(-1);
    this._armR = makeArm(1);
    body.add(this._armL, this._armR);

    // Arma na mão direita conforme arquétipo
    if (this.typeId === 'rifle') {
      const stock = createCartoonMesh(
        cachedGeom('rifle_stock', () => new THREE.BoxGeometry(0.08, 0.11, 0.42)),
        0x784624,
        { thickness: 0.02 }
      );
      stock.position.set(0, -0.2, 0.18);
      this._armR.add(stock);

      const barrel = createCartoonMesh(
        cachedGeom('rifle_barrel', () => new THREE.CylinderGeometry(0.032, 0.036, 0.56, 6)),
        0x343130,
        { thickness: 0.018 }
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, -0.18, 0.48);
      this._armR.add(barrel);
      this._armR.rotation.x = -0.5;
    } else if (this.typeId === 'cabra' || this.typeId === 'coiteiro') {
      // Peixeira sertaneja brilhante
      const blade = createCartoonMesh(
        cachedGeom('peixeira', () => new THREE.BoxGeometry(0.04, 0.09, 0.36)),
        0xd9dfe3,
        { thickness: 0.018 }
      );
      blade.position.set(0, -0.2, 0.2);
      this._armR.add(blade);
    }

    // Ombreiras blindadas e Estandarte rasgado nos Chefes
    if (this.isBoss) {
      for (const side of [-1, 1]) {
        const pauldron = createCartoonMesh(
          cachedGeom('boss_pauldron', () => new THREE.SphereGeometry(0.15, 8, 6)),
          this.isRegionalBoss ? 0xd9a12b : 0x6b3a20,
          { thickness: 0.028 }
        );
        pauldron.position.set(side * 0.31, 0.62, 0);
        pauldron.scale.set(1.1, 0.75, 1.0);
        body.add(pauldron);
      }

      const pole = createCartoonMesh(
        cachedGeom('boss_pole', () => new THREE.CylinderGeometry(0.034, 0.034, 1.85, 6)),
        0x5a341b,
        { thickness: 0.018 }
      );
      pole.position.set(0.32, 1.08, -0.16);
      pole.rotation.z = -0.12;
      body.add(pole);

      const flag = createCartoonMesh(
        cachedGeom('boss_flag_v2', () => new THREE.BoxGeometry(0.58, 0.66, 0.055)),
        this.isRegionalBoss ? 0x9e1b32 : 0xc92c28,
        { thickness: 0.028 }
      );
      flag.position.set(0.62, 1.62, -0.16);
      flag.rotation.z = -0.12;
      body.add(flag);

      // Emblema estrela no estandarte
      const emblem = createCartoonMesh(
        cachedGeom('boss_emblem', () => new THREE.OctahedronGeometry(0.12, 0)),
        0xf7cf47,
        { thickness: 0.018, emissive: 0xd49b1a, emissiveIntensity: 0.3 }
      );
      emblem.position.set(0.62, 1.62, -0.11);
      body.add(emblem);
      this._flagMesh = flag;
    }

    // Lenço colorido no pescoço
    const scarf = createCartoonMesh(
      cachedGeom('scarf_v2', () => new THREE.TorusGeometry(0.22, 0.072, 6, 10)),
      pal.scarf,
      { thickness: 0.026 }
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.66;
    body.add(scarf);

    // Cabeça chibi com rosto expressivo pintado!
    const head = createCartoonMesh(
      cachedGeom('enemy_head_v2', () => new THREE.SphereGeometry(0.255, 12, 10)),
      0xffffff,
      { thickness: 0.042, map: getFaceTexture(this.typeId) }
    );
    head.position.y = 0.86;
    body.add(head);

    // Chapéu de Cangaceiro Meia-Lua autêntico (copa + aba traseira + aba frontal dobrada para cima!)
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 1.04, 0);
    body.add(hatGroup);

    const hatBrim = createCartoonMesh(
      cachedGeom('cangaco_brim', () => new THREE.CylinderGeometry(0.42, 0.44, 0.065, 12)),
      pal.hat,
      { thickness: 0.036 }
    );
    hatBrim.rotation.x = -0.14;
    hatGroup.add(hatBrim);

    const hatCrown = createCartoonMesh(
      cachedGeom('cangaco_crown', () => new THREE.CylinderGeometry(0.2, 0.28, 0.22, 10)),
      pal.hat,
      { thickness: 0.034 }
    );
    hatCrown.position.y = 0.12;
    hatGroup.add(hatCrown);

    // Aba frontal meia-lua virada para cima (marca registrada do cangaço!)
    const frontCrest = createCartoonMesh(
      cachedGeom('cangaco_crest', () => new THREE.CylinderGeometry(0.32, 0.34, 0.07, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9)),
      pal.hat,
      { thickness: 0.03 }
    );
    frontCrest.rotation.x = Math.PI / 2 - 0.25;
    frontCrest.position.set(0, 0.17, 0.27);
    hatGroup.add(frontCrest);

    // Estrelas/tachinhas douradas na aba do chapéu
    const starPositions = this.isBoss ? [-0.14, 0, 0.14] : [0];
    for (const sx of starPositions) {
      const star = createCartoonMesh(
        cachedGeom('hat_star_v2', () => new THREE.OctahedronGeometry(this.isBoss ? 0.075 : 0.055, 0)),
        0xf7cf47,
        { thickness: 0.015, emissive: 0xd49b1a, emissiveIntensity: 0.35 }
      );
      star.position.set(sx, 0.17, 0.33);
      hatGroup.add(star);
    }

    // Bolha de escudo para Chefe de Região
    if (this.isRegionalBoss) {
      const shieldMesh = new THREE.Mesh(
        cachedGeom('boss_shield_sphere', () => new THREE.SphereGeometry(1.12, 14, 12)),
        new THREE.MeshBasicMaterial({
          color: 0xf7cf47,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      shieldMesh.position.y = 0.95;
      shieldMesh.visible = false;
      root.add(shieldMesh);
      this._shieldBubble = shieldMesh;
    }

    // Anel de lentidão
    const slowRing = new THREE.Mesh(
      cachedGeom('slow_ring', () => {
        const g = new THREE.RingGeometry(0.34, 0.48, 14);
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

    this._bodyGroup = body;
    this._scaleBase = s;
    return root;
  }

  _buildHealthBar() {
    const width = this.isBoss ? 1.42 : 0.82;
    const height = this.isBoss ? 0.16 : 0.11;

    const group = new THREE.Group();
    group.position.y = this.isRegionalBoss ? 2.75 : this.isBoss ? 2.38 : 1.66;

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.08, height + 0.06),
      new THREE.MeshBasicMaterial({ color: 0x241610, side: THREE.DoubleSide })
    );
    group.add(bg);

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: this.isBoss ? 0xe53935 : 0x52c445,
        side: THREE.DoubleSide,
      })
    );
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
    if (camera) this._hpBarGroup.quaternion.copy(camera.quaternion);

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

  takeDamage(rawAmount, { damageType = 'ballistic', armorPierce = 0 } = {}) {
    if (!this.alive) return { dealt: 0, absorbedByShield: false };

    let amount = rawAmount;
    const effectiveArmor = Math.max(0, this.armor * (1 - Math.min(1, armorPierce)));
    amount *= 1 - effectiveArmor;

    if (damageType === 'ballistic' && this.ballisticResist > 0) {
      amount *= 1 - this.ballisticResist;
    }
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

  update(dt, pathSystem, allEnemies, vfxSystem, eventBus) {
    if (!this.alive) return;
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

    // Animação articulada de pernas, braços, marcha e estandarte!
    const speedRatio = currentSpeed / Math.max(0.5, this.baseSpeed);
    const stride = this.stunTimer > 0 ? 0 : Math.sin(this._animTime * (8.5 + speedRatio * 3.0) + this._walkPhase);
    if (this._legL && this._legR) {
      this._legL.rotation.x = stride * 0.62;
      this._legR.rotation.x = -stride * 0.62;
    }
    if (this._armL && this._armR) {
      this._armL.rotation.x = -stride * 0.45;
      if (this.typeId !== 'rifle') {
        this._armR.rotation.x = stride * 0.45 - 0.15;
      }
    }
    if (this._flagMesh) {
      this._flagMesh.rotation.y = Math.sin(this._animTime * 6 + this._walkPhase) * 0.22;
    }

    if (this._bodyGroup) {
      this._bodyGroup.position.y = Math.abs(stride) * 0.09 * this._scaleBase;
      this._bodyGroup.rotation.z = stride * 0.065;

      if (this._hitFlashTimer > 0) {
        this._hitFlashTimer = Math.max(0, this._hitFlashTimer - dt);
        const squash = 1 + (this._hitFlashTimer / 0.11) * 0.15;
        this._bodyGroup.scale.set(
          this._scaleBase * squash,
          this._scaleBase / squash,
          this._scaleBase * squash
        );
      } else {
        this._bodyGroup.scale.setScalar(this._scaleBase);
      }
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
