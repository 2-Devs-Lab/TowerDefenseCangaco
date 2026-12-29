import * as THREE from 'three';
import { projectWorldToScreen } from '../utils/MathUtils.js';
import { popScale } from '../utils/Juice.js';

/**
 * Números flutuantes estilizados estilo cordel (-42, CRIT!, +12 Réis, ESCUDO) — TASK-12.4.
 * Usa pool enxuto de elementos DOM para manter nitidez tipográfica e 60 FPS em 4x.
 */
export class FloatingTextSystem {
  constructor({ container, camera, canvas, eventBus, maxItems = 26 }) {
    this.container = container;
    this.camera = camera;
    this.canvas = canvas;
    this.maxItems = maxItems;
    this.items = [];
    this._pool = [];
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    eventBus.on('vfx:floatText', (payload) => this.spawn(payload));
  }

  /** Qualidade adaptativa: teto de números simultâneos. */
  setQuality(maxItems) {
    if (Number.isFinite(maxItems) && maxItems > 0) this.maxItems = Math.round(maxItems);
  }

  spawn({ x, y = 1.5, z, text, kind = 'dmg' }) {
    if (!this.container) return;
    while (this.items.length >= this.maxItems) {
      const oldest = this.items.shift();
      oldest.el.remove();
      this._pool.push(oldest.el);
    }

    const el = this._pool.pop() || document.createElement('div');
    el.className = `float-text ${kind}`;
    el.textContent = text;
    this.container.appendChild(el);

    this.items.push({
      el,
      pos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.35, y, z + (Math.random() - 0.5) * 0.35),
      age: 0,
      duration: (kind === 'coin' || kind === 'crit' ? 0.95 : 0.68) * (this.reducedMotion ? 0.7 : 1),
    });
  }

  update(dt) {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dt;
      item.pos.y += dt * (this.reducedMotion ? 0.35 : 1.45);
      const t = item.age / item.duration;

      if (t >= 1) {
        item.el.remove();
        this._pool.push(item.el);
        this.items.splice(i, 1);
        continue;
      }

      const scr = projectWorldToScreen(item.pos, this.camera, w, h);
      item.el.style.left = `${scr.x}px`;
      item.el.style.top = `${scr.y}px`;
      item.el.style.opacity = `${Math.max(0, 1 - t * t)}`;
      // Pop elástico na entrada, assentando suave (issue #95).
      const pop = this.reducedMotion ? 1 : popScale(item.age, 0.28, 0.35);
      item.el.style.transform = `translate(-50%, -100%) scale(${pop.toFixed(3)})`;
    }
  }

  clear() {
    for (const item of this.items) item.el.remove();
    this.items = [];
    this._pool = [];
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }
}
