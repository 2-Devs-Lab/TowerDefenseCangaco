import * as THREE from 'three';

/**
 * Partículas atmosféricas leves de poeira do sertão.
 * Intensifica densidade e velocidade automaticamente em níveis com Tempestade de Poeira.
 */
export class DustParticles {
  constructor(scene, count = 140) {
    this.scene = scene;
    this.count = count;
    this.intensity = 1.0;

    this._positions = new Float32Array(count * 3);
    this._speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this._positions[i * 3] = (Math.random() - 0.5) * 24;
      this._positions[i * 3 + 1] = 0.3 + Math.random() * 5.2;
      this._positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
      this._speeds[i] = 0.6 + Math.random() * 1.1;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this._positions, 3));

    this.material = new THREE.PointsMaterial({
      color: 0xf4deb0,
      size: 0.14,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });

    this.points = new THREE.Points(geom, this.material);
    this.points.name = 'sertao_dust';
    this.scene.add(this.points);

    // 3 carcarás / aves estilizadas planando alto no céu do sertão (TASK-12.4)
    this._birdsGroup = new THREE.Group();
    this._birds = [];
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2b1a12, side: THREE.DoubleSide });
    const wingGeom = new THREE.PlaneGeometry(0.42, 0.16);
    for (let i = 0; i < 3; i++) {
      const bird = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeom, birdMat);
      wingL.position.x = -0.2;
      wingL.rotation.x = -Math.PI / 2;
      const wingR = new THREE.Mesh(wingGeom, birdMat);
      wingR.position.x = 0.2;
      wingR.rotation.x = -Math.PI / 2;
      bird.add(wingL, wingR);
      this._birdsGroup.add(bird);
      this._birds.push({
        group: bird,
        wingL,
        wingR,
        angle: (i / 3) * Math.PI * 2,
        radius: 6.5 + i * 2.2,
        height: 5.8 + i * 0.7,
        speed: 0.24 + i * 0.05,
        phase: i * 1.9,
      });
    }
    this.scene.add(this._birdsGroup);
    this._birdMat = birdMat;
    this._wingGeom = wingGeom;
    this._time = 0;
  }

  /** Qualidade adaptativa: menos poeira (draw range) e sem aves no baixo. */
  setQuality(dustScale = 1) {
    const visible = Math.max(0, Math.round(this.count * dustScale));
    this.points.geometry.setDrawRange(0, visible);
    this.points.visible = visible > 0;
    this._birdsGroup.visible = dustScale > 0.3;
  }

  setIntensity(intensity = 1.0, colorHex = 0xf4deb0) {
    this.intensity = intensity;
    this.material.color.setHex(colorHex);
    this.material.opacity = Math.min(0.75, 0.3 * intensity);
    this.material.size = Math.min(0.24, 0.13 + (intensity - 1) * 0.04);
  }

  update(dt) {
    this._time += dt;
    const pos = this.points.geometry.attributes.position;
    const windX = 1.35 * this.intensity;
    const windZ = 0.45 * this.intensity;

    for (let i = 0; i < this.count; i++) {
      let x = pos.getX(i) + windX * this._speeds[i] * dt;
      let y = pos.getY(i) + Math.sin(x * 0.7 + i) * 0.25 * dt;
      let z = pos.getZ(i) + windZ * this._speeds[i] * dt;

      if (x > 12.5) x = -12.5;
      if (z > 12.5) z = -12.5;
      if (y < 0.25) y = 4.8;
      if (y > 5.8) y = 0.4;

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;

    for (const b of this._birds) {
      b.angle += b.speed * dt;
      b.group.position.set(
        Math.cos(b.angle) * b.radius,
        b.height + Math.sin(this._time * 1.4 + b.phase) * 0.2,
        Math.sin(b.angle) * b.radius
      );
      b.group.rotation.y = -b.angle;
      const flap = Math.sin(this._time * 4.5 + b.phase) * 0.35;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
  }

  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    this.material.dispose();
    this.scene.remove(this._birdsGroup);
    this._wingGeom.dispose();
    this._birdMat.dispose();
  }
}
