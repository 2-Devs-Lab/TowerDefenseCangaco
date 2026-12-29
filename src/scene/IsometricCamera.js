import * as THREE from 'three';
import { clamp, damp } from '../utils/MathUtils.js';

/**
 * Câmera ortográfica com ÂNGULO TRAVADO estilo Bloons TD 6 (issue #84):
 * enquadramento fixo do mapa inteiro, sem girar nem inclinar — só zoom
 * (scroll do mouse ou pinça de dois dedos) para inspecionar de perto.
 * O azimute 0 olha o mapa de frente (sul), com elevação fixa de 54°,
 * o que deixa personagens, trilha e vila legíveis em qualquer tela.
 */
export const LOCKED_AZIMUTH = 0;
export const LOCKED_ELEVATION = THREE.MathUtils.degToRad(54);

export class IsometricCamera {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.frustumSize = options.frustumSize ?? 19.5;
    this.mapSize = options.mapSize ?? 22;
    this.distance = options.distance ?? 34;
    this.target = new THREE.Vector3(0, 0, 0);

    // Ângulo travado: constantes, nunca mudam por gesto do jogador.
    this.defaultAzimuth = LOCKED_AZIMUTH;
    this.defaultElevation = LOCKED_ELEVATION;
    this.azimuth = LOCKED_AZIMUTH;
    this.elevation = LOCKED_ELEVATION;
    this.defaultZoom = options.defaultZoom ?? 1.0;
    this.minZoom = options.minZoom ?? 0.85;
    this.maxZoom = options.maxZoom ?? 2.6;
    this.zoom = this.defaultZoom;
    this.targetZoom = this.defaultZoom;

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 140);
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);

    this._touchPointers = new Map();
    this._pinchDistance = 0;
    this._bindEvents();
    this._applyTransform();
  }

  _bindEvents() {
    this._onContextMenu = (e) => e.preventDefault();

    // Toque: só pinça de dois dedos para zoom. Arrastar não gira nada.
    this._onPointerDown = (e) => {
      if (e.pointerType !== 'touch') return;
      this._touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._touchPointers.size === 2) {
        const [a, b] = [...this._touchPointers.values()];
        this._pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    this._onPointerMove = (e) => {
      if (e.pointerType !== 'touch' || !this._touchPointers.has(e.pointerId)) return;
      this._touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._touchPointers.size !== 2 || this._pinchDistance <= 0) return;
      const [a, b] = [...this._touchPointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 0) {
        this.targetZoom = clamp(
          this.targetZoom * (distance / this._pinchDistance),
          this.minZoom,
          this.maxZoom
        );
      }
      this._pinchDistance = distance;
    };
    this._onPointerUp = (e) => {
      if (e.pointerType !== 'touch') return;
      this._touchPointers.delete(e.pointerId);
      if (this._touchPointers.size < 2) this._pinchDistance = 0;
    };
    this._onWheel = (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 0.9 : 1.11;
      this.targetZoom = clamp(this.targetZoom * zoomFactor, this.minZoom, this.maxZoom);
    };

    this.canvas.addEventListener('contextmenu', this._onContextMenu);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  /** Coop: mapa maior continua inteiro na tela (frustum acompanha). */
  setMapSize(mapSize) {
    this.mapSize = Math.max(22, Math.min(40, Number(mapSize) || 22));
    this.frustumSize = 19.5 * (this.mapSize / 22);
    this.resize(this.canvas.clientWidth || window.innerWidth, this.canvas.clientHeight || window.innerHeight);
  }

  resize(width, height) {
    const aspect = width / Math.max(1, height);
    // Mapa inteiro sempre enquadrado: em retrato estreito o frustum cresce
    // para caber a largura do tabuleiro sem cortar as bordas.
    const boardWidth = this.mapSize * 1.073;
    const effectiveFrustum = Math.min(72, Math.max(this.frustumSize, boardWidth / Math.max(aspect, 0.4)));
    this.camera.left = (-effectiveFrustum * aspect) / 2;
    this.camera.right = (effectiveFrustum * aspect) / 2;
    this.camera.top = effectiveFrustum / 2;
    this.camera.bottom = -effectiveFrustum / 2;
    this.camera.updateProjectionMatrix();
    // No desktop o painel lateral de personagens ocupa a direita:
    // desloca o mapa um pouco para a esquerda para não ficar atrás dele.
    this.target.x = width > 900 ? 1.7 * (this.mapSize / 22) : 0;
    this.target.z = width > 900 ? 0 : 0.6;
  }

  resetView() {
    // Ângulo já é travado; resetar só volta o zoom ao enquadramento cheio.
    this.targetZoom = this.defaultZoom;
  }

  update(rawDt) {
    this.zoom = damp(this.zoom, this.targetZoom, 12, rawDt);
    this._applyTransform();
  }

  _applyTransform() {
    const cosEl = Math.cos(this.elevation);
    const sinEl = Math.sin(this.elevation);
    const x = this.target.x + this.distance * cosEl * Math.sin(this.azimuth);
    const y = this.target.y + this.distance * sinEl;
    const z = this.target.z + this.distance * cosEl * Math.cos(this.azimuth);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
    if (Math.abs(this.camera.zoom - this.zoom) > 0.0001) {
      this.camera.zoom = this.zoom;
      this.camera.updateProjectionMatrix();
    }
  }

  dispose() {
    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
  }
}
