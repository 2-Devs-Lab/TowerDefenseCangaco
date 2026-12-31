import * as THREE from 'three';
import { Tower, TOWER_DEFS } from '../entities/Tower.js';

/**
 * Sistema de prévia de posicionamento e seleção de torres via raycasting:
 * - Mostra anel de alcance + indicador VERDE (área livre fora da trilha e saldo suficiente)
 *   ou VERMELHO (inválida ou sem Réis)
 * - Clique esquerdo constrói torre ou seleciona uma torre já posicionada para upgrade/venda
 */
export class GridPlacementSystem {
  constructor({
    canvas,
    scene,
    camera,
    mapBuilder,
    gameState,
    eventBus,
    onPlaceTower,
    onSelectTower,
    onPlaceHero = null,
    onEnemyPick = null,
    getEnemies = null,
    getCosmetic = null,
  }) {
    this.canvas = canvas;
    this.scene = scene;
    this.camera = camera;
    this.mapBuilder = mapBuilder;
    this.gameState = gameState;
    this.eventBus = eventBus;
    this.onPlaceTower = onPlaceTower;
    this.onSelectTower = onSelectTower;
    this.onPlaceHero = onPlaceHero;
    this.onEnemyPick = onEnemyPick;
    this.getEnemies = getEnemies;
    this.getCosmetic = getCosmetic;
    this.colorblind = false;

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.activeTowerType = null;
    this.activeHeroDef = null;
    this.rangeMultiplier = 1.0;
    this.hoveredCell = null;
    this._towersRef = [];
    this._pointerDownPos = { x: 0, y: 0 };
    this._activeTouchIds = new Set();
    this._touchGesture = false;
    // Um único boneco 3D reutilizado por personagem/herói: é exatamente o
    // mesmo Tower que entra em campo, sem fantasma DOM/CSS nem silhueta
    // paralela para manter. O pool evita reconstruir o modelo a cada arraste.
    this._previewPool = new Map();
    this.previewTower = null;
    this._previewKey = null;

    this._buildPreviewMesh();
    this._bindEvents();
  }

  setTowersList(towers) {
    this._towersRef = towers;
  }

  setRangeMultiplier(mult = 1.0) {
    this.rangeMultiplier = mult;
    if (this.activeTowerType || this.activeHeroDef) this._updateRangeRingRadius();
  }

  setColorblind(on) {
    this.colorblind = Boolean(on);
  }

  _buildPreviewMesh() {
    this.previewGroup = new THREE.Group();
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);

    // Base indicadora verde/vermelha na célula
    const padGeom = new THREE.CircleGeometry(0.68, 24);
    padGeom.rotateX(-Math.PI / 2);
    this.padMat = new THREE.MeshBasicMaterial({
      color: 0x3ddc64,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.padMesh = new THREE.Mesh(padGeom, this.padMat);
    this.padMesh.position.y = 0.06;
    this.previewGroup.add(this.padMesh);

    // Anel de alcance
    const ringGeom = new THREE.RingGeometry(0.96, 1.0, 48);
    ringGeom.rotateX(-Math.PI / 2);
    this.rangeMat = new THREE.MeshBasicMaterial({
      color: 0x3ddc64,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.rangeRing = new THREE.Mesh(ringGeom, this.rangeMat);
    this.rangeRing.position.y = 0.05;
    this.previewGroup.add(this.rangeRing);

    const fillGeom = new THREE.CircleGeometry(1.0, 48);
    fillGeom.rotateX(-Math.PI / 2);
    this.rangeFillMat = new THREE.MeshBasicMaterial({
      color: 0x3ddc64,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.rangeFill = new THREE.Mesh(fillGeom, this.rangeFillMat);
    this.rangeFill.position.y = 0.045;
    this.previewGroup.add(this.rangeFill);
  }

  _syncPreviewCharacter() {
    const typeId = this.activeHeroDef?.typeId || this.activeTowerType;
    if (!typeId || !TOWER_DEFS[typeId]) {
      this._detachPreviewCharacter();
      return null;
    }
    const key = this.activeHeroDef ? `hero:${this.activeHeroDef.id}` : `tower:${typeId}`;
    const cosmetic = this.getCosmetic?.() || null;
    let preview = this._previewPool.get(key);
    if (!preview) {
      preview = new Tower({
        typeId,
        cell: { x: 0, z: 0 },
        cosmetic,
        heroDef: this.activeHeroDef || null,
      });
      preview.mesh.position.set(0, 0, 0);
      preview._popAge = 1;
      this._previewPool.set(key, preview);
    } else if (
      preview.cosmetic?.hatColor !== cosmetic?.hatColor ||
      preview.cosmetic?.skinColor !== cosmetic?.skinColor
    ) {
      preview.cosmetic = cosmetic;
      preview._rebuildVisual();
      preview._popAge = 1;
    }
    if (this.previewTower !== preview) {
      this._detachPreviewCharacter();
      this.previewTower = preview;
      this._previewKey = key;
      this.previewGroup.add(preview.mesh);
    }
    preview.mesh.visible = true;
    preview.setSelected(false);
    return preview;
  }

  _detachPreviewCharacter() {
    if (this.previewTower?.mesh.parent === this.previewGroup) {
      this.previewGroup.remove(this.previewTower.mesh);
    }
    this.previewTower = null;
    this._previewKey = null;
  }

  /** Anima só o boneco de prévia visível; nenhum custo quando não posiciona. */
  updatePreview(dt) {
    if (this.previewGroup.visible && this.previewTower) {
      this.previewTower.updateVisual(dt);
    }
  }

  _placingDef() {
    return this.activeHeroDef
      ? TOWER_DEFS[this.activeHeroDef.typeId]
      : TOWER_DEFS[this.activeTowerType];
  }

  _placingCost() {
    return this.activeHeroDef ? this.activeHeroDef.deployCost : this._placingDef()?.cost || 0;
  }

  _updateRangeRingRadius() {
    const def = this._placingDef();
    if (!def) return;
    const heroRange = this.activeHeroDef
      ? 1.16 * (this.activeHeroDef.statMultipliers?.range || 1)
      : 1;
    const r = def.baseStats.range * heroRange * this.rangeMultiplier;
    this.rangeRing.scale.set(r, 1, r);
    this.rangeFill.scale.set(r, 1, r);
  }

  startPlacing(typeId) {
    if (!TOWER_DEFS[typeId]) return;
    this.activeTowerType = typeId;
    this.activeHeroDef = null;
    this.previewGroup.visible = false;
    this.hoveredCell = null;
    this._syncPreviewCharacter();
    this._updateRangeRingRadius();
    this.onSelectTower?.(null);
    this.eventBus.emit('placement:mode', { typeId });
  }

  startPlacingHero(heroDef) {
    if (!heroDef || !TOWER_DEFS[heroDef.typeId]) return;
    this.activeTowerType = null;
    this.activeHeroDef = heroDef;
    this.previewGroup.visible = false;
    this.hoveredCell = null;
    this._syncPreviewCharacter();
    this._updateRangeRingRadius();
    this.onSelectTower?.(null);
    this.eventBus.emit('placement:mode', { typeId: heroDef.typeId, heroId: heroDef.id });
  }

  cancelPlacing() {
    if (!this.activeTowerType && !this.activeHeroDef) return;
    this.activeTowerType = null;
    this.activeHeroDef = null;
    this.previewGroup.visible = false;
    this.hoveredCell = null;
    this._detachPreviewCharacter();
    this.eventBus.emit('placement:mode', { typeId: null });
  }

  /** Prévia 3D durante arrastar/clique, só enquanto o ponteiro está no mapa. */
  previewAtClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      this.previewGroup.visible = false;
      this.hoveredCell = null;
      return false;
    }
    this._updatePointerNDC({ clientX, clientY });
    const hit = this._raycastGround();
    this._refreshPreviewAt(hit);
    return Boolean(this.hoveredCell && this._isValidPlacement(this.hoveredCell));
  }

  /** Soltar do arraste: posiciona se válido; inválido cancela sem cobrar. */
  dropAtClient(clientX, clientY) {
    const valid = this.previewAtClient(clientX, clientY);
    if (!valid) {
      this.cancelPlacing();
      return false;
    }
    const placed = this.activeHeroDef
      ? this.onPlaceHero?.(this.activeHeroDef, this.hoveredCell)
      : this.onPlaceTower?.(this.activeTowerType, this.hoveredCell);
    if (placed) this.cancelPlacing();
    return Boolean(placed);
  }

  /** Ponto do chão sob o ponteiro (mira de poderes, issue #86). */
  groundPointFromEvent(e) {
    this._updatePointerNDC(e);
    const hit = this._raycastGround();
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  _updatePointerNDC(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastGround() {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, hit) ? hit : null;
  }

  _isValidPlacement(cell) {
    if (!cell || !cell.buildable || cell.tower) return false;
    if (!this._placingDef()) return false;
    return this.gameState.reis >= this._placingCost();
  }

  _refreshPreviewAt(worldHit) {
    if ((!this.activeTowerType && !this.activeHeroDef) || !worldHit) {
      this.previewGroup.visible = false;
      this.hoveredCell = null;
      return;
    }

    const cell = this.mapBuilder.getCellAtWorld(worldHit.x, worldHit.z);
    if (!cell) {
      this.previewGroup.visible = false;
      this.hoveredCell = null;
      return;
    }

    this.hoveredCell = cell;
    this.previewGroup.visible = true;
    this.previewGroup.position.set(cell.x, 0, cell.z);

    const valid = this._isValidPlacement(cell);
    const color = this.colorblind ? (valid ? 0x1e88e5 : 0xfb8c00) : valid ? 0x3ddc64 : 0xe53935;
    this.padMat.color.setHex(color);
    this.rangeMat.color.setHex(color);
    this.rangeFillMat.color.setHex(color);
  }

  _bindEvents() {
    this._onPointerMove = (e) => {
      this._updatePointerNDC(e);
      if (this.activeTowerType || this.activeHeroDef) {
        const hit = this._raycastGround();
        this._refreshPreviewAt(hit);
      }
    };

    this._onPointerLeave = () => {
      this.previewGroup.visible = false;
      this.hoveredCell = null;
    };

    this._onPointerDown = (e) => {
      if (e.pointerType === 'touch') {
        this._activeTouchIds.add(e.pointerId);
        if (this._activeTouchIds.size > 1) this._touchGesture = true;
      }
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
      if (e.button === 2 && (this.activeTowerType || this.activeHeroDef)) {
        // Clique direito cancela modo de construção sem conflitar com arraste longo
        this._rightDownForCancel = true;
      }
    };

    this._onPointerUp = (e) => {
      if (e.pointerType === 'touch') {
        this._activeTouchIds.delete(e.pointerId);
        if (this._touchGesture) {
          // Gesto de câmera com dois dedos não constrói nem seleciona torre.
          if (this._activeTouchIds.size === 0) this._touchGesture = false;
          return;
        }
      }
      const moved = Math.hypot(
        e.clientX - this._pointerDownPos.x,
        e.clientY - this._pointerDownPos.y
      );

      if (e.button === 2 && this._rightDownForCancel) {
        this._rightDownForCancel = false;
        if (moved < 6) this.cancelPlacing();
        return;
      }

      if (e.button !== 0 || moved > 8) return;

      this._updatePointerNDC(e);

      // 1. Se estiver posicionando torre: tenta construir na célula
      if (this.activeTowerType || this.activeHeroDef) {
        const hit = this._raycastGround();
        this._refreshPreviewAt(hit);
        if (this.hoveredCell && this._isValidPlacement(this.hoveredCell)) {
          const placed = this.activeHeroDef
            ? this.onPlaceHero?.(this.activeHeroDef, this.hoveredCell)
            : this.onPlaceTower?.(this.activeTowerType, this.hoveredCell);
          if (placed && !e.shiftKey) {
            this.cancelPlacing();
          } else {
            this._refreshPreviewAt(hit);
          }
        }
        return;
      }

      // 2. Mira manual: com personagem selecionado, tocar no inimigo fixa o foco.
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const enemyMeshes = (this.getEnemies?.() || []).filter((e) => e.alive).map((e) => e.mesh);
      if (enemyMeshes.length) {
        const enemyHits = this.raycaster.intersectObjects(enemyMeshes, true);
        const enemy = enemyHits[0]?.object?.userData?.enemy || null;
        if (enemy && this.onEnemyPick?.(enemy)) return;
      }

      // 3. Caso contrário: tenta selecionar uma torre posicionada via raycast
      const towerMeshes = this._towersRef.map((t) => t.mesh);
      const hits = this.raycaster.intersectObjects(towerMeshes, true);
      if (hits.length > 0) {
        const tower = hits[0].object.userData?.tower || null;
        this.onSelectTower?.(tower);
        return;
      }

      // Clique no vazio fecha painel de torre
      this.onSelectTower?.(null);
    };

    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
  }

  dispose() {
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
    this._detachPreviewCharacter();
    this._previewPool.clear();
    this.scene.remove(this.previewGroup);
  }
}
