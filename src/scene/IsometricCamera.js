import * as THREE from 'three';
import { clamp, damp } from '../utils/MathUtils.js';

/**
 * Câmera ortográfica isométrica / top-down 3/4 (estilo Kingdom Rush).
 * - Scroll do mouse: zoom suave com limites seguros
 * - Botão direito + arrastar: rotação orbital suave ao redor do mapa
 * - Toque com dois dedos: pinça para zoom e arrastar para girar/inclinar
 */
export class IsometricCamera {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} [options]
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.frustumSize = options.frustumSize ?? 17;
    this.distance = options.distance ?? 30;
    this.target = new THREE.Vector3(0, 0, 0);

    // Ângulo elevado (~58° do horizonte) para leitura clara estilo referência
    this.defaultAzimuth = options.defaultAzimuth ?? THREE.MathUtils.degToRad(14);
    this.defaultElevation = options.defaultElevation ?? THREE.MathUtils.degToRad(58);
    this.defaultZoom = options.defaultZoom ?? 1.0;

    this.minZoom = options.minZoom ?? 0.65;
    this.maxZoom = options.maxZoom ?? 2.3;
    this.minElevation = THREE.MathUtils.degToRad(34);
    this.maxElevation = THREE.MathUtils.degToRad(74);

    this.azimuth = this.defaultAzimuth;
    this.targetAzimuth = this.defaultAzimuth;

    this.elevation = this.defaultElevation;
    this.targetElevation = this.defaultElevation;

    this.zoom = this.defaultZoom;
    this.targetZoom = this.defaultZoom;

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);

    this._isRotating = false;
    this._lastPointerX = 0;
    this._lastPointerY = 0;
    this._touchPointers = new Map();
    this._pinchDistance = 0;
    this._pinchMidpoint = null;

    this._bindEvents();
    this._applyTransform();
  }

  _bindEvents() {
    this._onContextMenu = (e) => e.preventDefault();

    this._onPointerDown = (e) => {
      if (e.pointerType === 'touch') {
        this._touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._touchPointers.size === 2) {
          const [a, b] = [...this._touchPointers.values()];
          this._pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
          this._pinchMidpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          this.canvas.classList.add('dragging');
        }
        return;
      }
      if (e.button === 2) {
        this._isRotating = true;
        this._lastPointerX = e.clientX;
        this._lastPointerY = e.clientY;
        this.canvas.classList.add('dragging');
      }
    };

    this._onPointerMove = (e) => {
      if (e.pointerType === 'touch') {
        if (!this._touchPointers.has(e.pointerId)) return;
        this._touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._touchPointers.size !== 2 || !this._pinchMidpoint) return;
        const [a, b] = [...this._touchPointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (this._pinchDistance > 0 && distance > 0) {
          this.targetZoom = clamp(
            this.targetZoom * (distance / this._pinchDistance),
            this.minZoom,
            this.maxZoom
          );
        }
        this.targetAzimuth -= (midpoint.x - this._pinchMidpoint.x) * 0.0075;
        this.targetElevation = clamp(
          this.targetElevation + (midpoint.y - this._pinchMidpoint.y) * 0.0045,
          this.minElevation,
          this.maxElevation
        );
        this._pinchDistance = distance;
        this._pinchMidpoint = midpoint;
        return;
      }
      if (!this._isRotating) return;
      const dx = e.clientX - this._lastPointerX;
      const dy = e.clientY - this._lastPointerY;
      this._lastPointerX = e.clientX;
      this._lastPointerY = e.clientY;

      this.targetAzimuth -= dx * 0.0075;
      this.targetElevation = clamp(
        this.targetElevation + dy * 0.0045,
        this.minElevation,
        this.maxElevation
      );
    };

    this._onPointerUp = (e) => {
      if (e.pointerType === 'touch') {
        this._touchPointers.delete(e.pointerId);
        if (this._touchPointers.size < 2) {
          this._pinchDistance = 0;
          this._pinchMidpoint = null;
          this.canvas.classList.remove('dragging');
        }
        return;
      }
      if (e.button === 2 || this._isRotating) {
        this._isRotating = false;
        this.canvas.classList.remove('dragging');
      }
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

  resize(width, height) {
    const aspect = width / Math.max(1, height);
    // Em retrato estreito, amplia o frustum para a largura útil do mapa
    // não ficar cortada (o jogador ainda pode dar zoom com pinça/scroll).
    const effectiveFrustum =
      aspect < 1
        ? Math.min(30, Math.max(this.frustumSize, 13 / Math.max(aspect, 0.4)))
        : this.frustumSize;
    this.camera.left = (-effectiveFrustum * aspect) / 2;
    this.camera.right = (effectiveFrustum * aspect) / 2;
    this.camera.top = effectiveFrustum / 2;
    this.camera.bottom = -effectiveFrustum / 2;
    this.camera.updateProjectionMatrix();
  }

  resetView() {
    this.targetAzimuth = this.defaultAzimuth;
    this.targetElevation = this.defaultElevation;
    this.targetZoom = this.defaultZoom;
  }

  /**
   * Atualiza interpolação suave (em tempo real, mesmo pausado).
   */
  update(rawDt) {
    const lambda = 12;
    this.azimuth = damp(this.azimuth, this.targetAzimuth, lambda, rawDt);
    this.elevation = damp(this.elevation, this.targetElevation, lambda, rawDt);
    this.zoom = damp(this.zoom, this.targetZoom, lambda, rawDt);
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
