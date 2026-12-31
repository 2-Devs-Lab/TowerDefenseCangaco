import * as THREE from 'three';

/**
 * Sistema leve de efeitos visuais de combate estilo cartoon (explosões, fumaça de bacamarte,
 * anéis de impacto/lentidão/habilidade de chefe e puff de morte) com limite de contagem em 4x.
 */
export class VfxSystem {
  constructor(scene, maxEffects = 90) {
    this.scene = scene;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this._baseMaxEffects = maxEffects;
    this.maxEffects = this.reducedMotion ? Math.min(maxEffects, 36) : maxEffects;
    this._effects = [];
    this._pool = [];

    this._ringGeom = new THREE.RingGeometry(0.65, 1.0, 20);
    this._ringGeom.rotateX(-Math.PI / 2);
    this._spriteAtlas = this._buildSpriteAtlas();
  }

  /** Qualidade adaptativa: escala o teto de efeitos simultâneos. */
  setQuality(effectScale = 1) {
    const cap = Math.max(12, Math.round(this._baseMaxEffects * effectScale));
    this.maxEffects = this.reducedMotion ? Math.min(cap, 36) : cap;
    this._trimOverflow();
  }

  _buildSpriteAtlas() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    // Estrela (0,0)
    ctx.save();
    ctx.translate(64, 64);
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 22 : 56;
      const a = (i / 16) * Math.PI * 2;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Nuvem (1,0)
    for (const [x, y, r] of [
      [168, 78, 34],
      [198, 62, 42],
      [228, 80, 30],
      [198, 88, 38],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Faísca (0,1)
    ctx.save();
    ctx.translate(64, 192);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(58, 0);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Anel/poeira (1,1)
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(192, 192, 44, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _acquireSprite(kind) {
    let sprite = this._pool.find((item) => item.isSprite);
    if (sprite) this._pool.splice(this._pool.indexOf(sprite), 1);
    if (!sprite) {
      const map = this._spriteAtlas.clone();
      map.needsUpdate = true;
      sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })
      );
    }
    const cells = { star: [0, 0.5], cloud: [0.5, 0.5], spark: [0, 0], ringSprite: [0.5, 0] };
    const [ox, oy] = cells[kind] || cells.cloud;
    sprite.material.map.repeat.set(0.5, 0.5);
    sprite.material.map.offset.set(ox, oy);
    sprite.material.rotation = Math.random() * Math.PI * 2;
    sprite.visible = true;
    return sprite;
  }

  _acquire(geom) {
    let mesh = this._pool.find((item) => item.isMesh);
    if (mesh) this._pool.splice(this._pool.indexOf(mesh), 1);
    if (!mesh) {
      mesh = new THREE.Mesh(
        geom,
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
      );
    }
    mesh.geometry = geom;
    mesh.visible = true;
    mesh.scale.set(1, 1, 1);
    mesh.material.side = geom === this._ringGeom ? THREE.DoubleSide : THREE.FrontSide;
    return mesh;
  }

  _release(fx) {
    this.scene.remove(fx.mesh);
    fx.mesh.visible = false;
    if (this._pool.length < this.maxEffects) this._pool.push(fx.mesh);
    else fx.mesh.material.dispose();
  }

  _spawn(geom, { x, y, z, color, opacity, duration, startScale, endScale, rise, isRing, kind }) {
    this._trimOverflow();
    const mesh = kind ? this._acquireSprite(kind) : this._acquire(geom);
    mesh.material.color.set(color);
    mesh.material.opacity = opacity;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this._effects.push({
      mesh,
      age: 0,
      duration: this.reducedMotion ? duration * 0.6 : duration,
      startScale,
      endScale,
      rise: this.reducedMotion ? rise * 0.3 : rise,
      baseOpacity: opacity,
      isRing: Boolean(isRing),
    });
  }

  _trimOverflow() {
    while (this._effects.length >= this.maxEffects) {
      this._release(this._effects.shift());
    }
  }

  spawnExplosion(x, z, radius = 1.6, color = 0xff6229) {
    this._spawn(null, {
      x,
      y: 0.55,
      z,
      color,
      opacity: 0.92,
      duration: 0.34,
      startScale: 0.5,
      endScale: radius * 1.4,
      rise: 0.5,
      kind: 'star',
    });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + Math.random();
      this._spawn(null, {
        x: x + Math.cos(ang) * 0.45,
        y: 0.55 + i * 0.1,
        z: z + Math.sin(ang) * 0.45,
        color: i === 0 ? 0xf2e4c8 : 0x8f8276,
        opacity: 0.72,
        duration: 0.5,
        startScale: 0.45,
        endScale: radius * 1.05,
        rise: 1.4,
        kind: 'cloud',
      });
    }
    this.spawnRing(x, z, radius, color, 0.36);
  }

  spawnRing(x, z, radius = 1.5, color = 0x5be3d4, duration = 0.4) {
    this._spawn(this._ringGeom, {
      x,
      y: 0.08,
      z,
      color,
      opacity: 0.85,
      duration,
      startScale: 0.2,
      endScale: radius,
      rise: 0,
      isRing: true,
    });
  }

  spawnMuzzleFlash(x, y, z, color = 0xffe066, heavy = false) {
    this._spawn(null, {
      x,
      y,
      z,
      color: 0xfff3b0,
      opacity: 0.98,
      duration: heavy ? 0.14 : 0.09,
      startScale: heavy ? 0.85 : 0.48,
      endScale: heavy ? 1.75 : 1.05,
      rise: 0.25,
      kind: 'star',
    });
    this._spawn(null, {
      x,
      y: y + 0.05,
      z,
      color: color === 0x36c2b4 ? 0xb5fff4 : 0xe9dec8,
      opacity: 0.55,
      duration: heavy ? 0.42 : 0.24,
      startScale: heavy ? 0.45 : 0.26,
      endScale: heavy ? 1.55 : 0.85,
      rise: 1.15,
      kind: 'cloud',
    });
  }

  spawnSmokeTrail(x, y, z, color = 0xd9cbb5) {
    this._spawn(null, {
      x,
      y,
      z,
      color,
      opacity: 0.52,
      duration: 0.3,
      startScale: 0.22,
      endScale: 0.72,
      rise: 0.55,
      kind: 'cloud',
    });
  }

  spawnHitSpark(x, y, z, color = 0xffe066, isCrit = false) {
    this._spawn(null, {
      x,
      y,
      z,
      color: isCrit ? 0xff3b30 : color,
      opacity: 0.95,
      duration: isCrit ? 0.28 : 0.18,
      startScale: isCrit ? 0.65 : 0.35,
      endScale: isCrit ? 1.65 : 0.9,
      rise: 0.6,
      kind: 'spark',
    });
  }

  spawnDeathPuff(x, z, isBoss = false) {
    const count = isBoss ? 5 : 2;
    for (let i = 0; i < count; i++) {
      this._spawn(null, {
        x: x + (Math.random() - 0.5) * 0.5,
        y: 0.4,
        z: z + (Math.random() - 0.5) * 0.5,
        color: isBoss ? 0xf5c04a : 0xdfd0b2,
        opacity: 0.82,
        duration: isBoss ? 0.55 : 0.35,
        startScale: isBoss ? 0.7 : 0.4,
        endScale: isBoss ? 2.1 : 1.15,
        rise: isBoss ? 1.8 : 1.1,
        kind: 'cloud',
      });
    }
    if (isBoss) this.spawnRing(x, z, 2.5, 0xffc107, 0.55);
  }

  spawnFootDust(x, z, isBoss = false) {
    if (this.reducedMotion) return;
    this._spawn(null, {
      x: x + (Math.random() - 0.5) * 0.35,
      y: 0.22,
      z: z + (Math.random() - 0.5) * 0.35,
      color: 0xe8d3a8,
      opacity: isBoss ? 0.62 : 0.45,
      duration: 0.42,
      startScale: isBoss ? 0.55 : 0.38,
      endScale: isBoss ? 1.25 : 0.85,
      rise: 0.35,
      kind: 'cloud',
    });
  }

  update(dt) {
    for (let i = this._effects.length - 1; i >= 0; i--) {
      const fx = this._effects[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.duration);
      const easeOut = 1 - (1 - t) * (1 - t);
      const scale = fx.startScale + (fx.endScale - fx.startScale) * easeOut;

      if (fx.isRing) {
        fx.mesh.scale.set(scale, 1, scale);
      } else {
        fx.mesh.scale.set(scale, scale, 1);
        fx.mesh.position.y += fx.rise * dt;
      }

      fx.mesh.material.opacity = Math.max(0, (fx.baseOpacity ?? 1) * (1 - t));

      if (fx.age >= fx.duration) {
        this._release(fx);
        this._effects.splice(i, 1);
      }
    }
  }

  clear() {
    for (const fx of this._effects) this._release(fx);
    this._effects = [];
  }
}
