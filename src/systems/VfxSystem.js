import * as THREE from 'three';

/**
 * Sistema leve de efeitos visuais de combate estilo cartoon (explosões, fumaça de bacamarte,
 * anéis de impacto/lentidão/habilidade de chefe e puff de morte) com limite de contagem em 4x.
 */
export class VfxSystem {
  constructor(scene, maxEffects = 90) {
    this.scene = scene;
    this.maxEffects = maxEffects;
    this._effects = [];

    this._sphereGeom = new THREE.SphereGeometry(0.32, 8, 6);
    this._ringGeom = new THREE.RingGeometry(0.65, 1.0, 20);
    this._ringGeom.rotateX(-Math.PI / 2);
  }

  _trimOverflow() {
    while (this._effects.length >= this.maxEffects) {
      const oldest = this._effects.shift();
      this.scene.remove(oldest.mesh);
      oldest.mesh.material.dispose();
    }
  }

  spawnExplosion(x, z, radius = 1.6, color = 0xff6229) {
    this._trimOverflow();
    // Bola de fogo vibrante
    const fireMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const fire = new THREE.Mesh(this._sphereGeom, fireMat);
    fire.position.set(x, 0.55, z);
    this.scene.add(fire);
    this._effects.push({
      mesh: fire,
      age: 0,
      duration: 0.34,
      startScale: 0.5,
      endScale: radius * 1.4,
      rise: 0.5,
    });

    // Nuvem de fumaça de bacamarte
    for (let i = 0; i < 3; i++) {
      this._trimOverflow();
      const smokeMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xf2e4c8 : 0x8f8276,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(this._sphereGeom, smokeMat);
      const ang = (i / 3) * Math.PI * 2 + Math.random();
      puff.position.set(x + Math.cos(ang) * 0.45, 0.55 + i * 0.1, z + Math.sin(ang) * 0.45);
      this.scene.add(puff);
      this._effects.push({
        mesh: puff,
        age: 0,
        duration: 0.5,
        startScale: 0.45,
        endScale: radius * 1.05,
        rise: 1.4,
      });
    }

    this.spawnRing(x, z, radius, color, 0.36);
  }

  spawnRing(x, z, radius = 1.5, color = 0x5be3d4, duration = 0.4) {
    this._trimOverflow();
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeom, mat);
    ring.position.set(x, 0.08, z);
    ring.scale.setScalar(0.2);
    this.scene.add(ring);
    this._effects.push({
      mesh: ring,
      age: 0,
      duration,
      startScale: 0.2,
      endScale: radius,
      rise: 0,
      isRing: true,
    });
  }

  spawnMuzzleFlash(x, y, z, color = 0xffe066, heavy = false) {
    this._trimOverflow();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(this._sphereGeom, mat);
    flash.position.set(x, y, z);
    this.scene.add(flash);
    this._effects.push({
      mesh: flash,
      age: 0,
      duration: heavy ? 0.14 : 0.09,
      startScale: heavy ? 0.85 : 0.48,
      endScale: heavy ? 1.75 : 1.05,
      rise: 0.25,
    });

    // Fumaça leve da pólvora na boca do cano
    this._trimOverflow();
    const smokeMat = new THREE.MeshBasicMaterial({
      color: color === 0x36c2b4 ? 0xb5fff4 : 0xe9dec8,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const smoke = new THREE.Mesh(this._sphereGeom, smokeMat);
    smoke.position.set(x, y + 0.05, z);
    this.scene.add(smoke);
    this._effects.push({
      mesh: smoke,
      age: 0,
      duration: heavy ? 0.42 : 0.24,
      startScale: heavy ? 0.45 : 0.26,
      endScale: heavy ? 1.55 : 0.85,
      rise: 1.15,
    });
  }

  spawnSmokeTrail(x, y, z, color = 0xd9cbb5) {
    this._trimOverflow();
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(this._sphereGeom, mat);
    puff.position.set(x, y, z);
    this.scene.add(puff);
    this._effects.push({
      mesh: puff,
      age: 0,
      duration: 0.3,
      startScale: 0.22,
      endScale: 0.72,
      rise: 0.55,
    });
  }

  spawnHitSpark(x, y, z, color = 0xffe066, isCrit = false) {
    this._trimOverflow();
    const mat = new THREE.MeshBasicMaterial({
      color: isCrit ? 0xff3b30 : color,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const spark = new THREE.Mesh(this._sphereGeom, mat);
    spark.position.set(x, y, z);
    this.scene.add(spark);
    this._effects.push({
      mesh: spark,
      age: 0,
      duration: isCrit ? 0.28 : 0.18,
      startScale: isCrit ? 0.65 : 0.35,
      endScale: isCrit ? 1.65 : 0.9,
      rise: 0.6,
    });
  }

  spawnDeathPuff(x, z, isBoss = false) {
    const count = isBoss ? 5 : 2;
    for (let i = 0; i < count; i++) {
      this._trimOverflow();
      const mat = new THREE.MeshBasicMaterial({
        color: isBoss ? 0xf5c04a : 0xdfd0b2,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(this._sphereGeom, mat);
      puff.position.set(x + (Math.random() - 0.5) * 0.5, 0.4, z + (Math.random() - 0.5) * 0.5);
      this.scene.add(puff);
      this._effects.push({
        mesh: puff,
        age: 0,
        duration: isBoss ? 0.55 : 0.35,
        startScale: isBoss ? 0.7 : 0.4,
        endScale: isBoss ? 2.1 : 1.15,
        rise: isBoss ? 1.8 : 1.1,
      });
    }
    if (isBoss) {
      this.spawnRing(x, z, 2.5, 0xffc107, 0.55);
    }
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
        fx.mesh.scale.setScalar(scale);
        fx.mesh.position.y += fx.rise * dt;
      }

      fx.mesh.material.opacity = Math.max(0, 1 - t);

      if (fx.age >= fx.duration) {
        this.scene.remove(fx.mesh);
        fx.mesh.material.dispose();
        this._effects.splice(i, 1);
      }
    }
  }

  clear() {
    for (const fx of this._effects) {
      this.scene.remove(fx.mesh);
      fx.mesh.material.dispose();
    }
    this._effects = [];
  }
}
