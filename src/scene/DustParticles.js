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
  }

  setIntensity(intensity = 1.0, colorHex = 0xf4deb0) {
    this.intensity = intensity;
    this.material.color.setHex(colorHex);
    this.material.opacity = Math.min(0.75, 0.3 * intensity);
    this.material.size = Math.min(0.24, 0.13 + (intensity - 1) * 0.04);
  }

  update(dt) {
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
  }

  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
