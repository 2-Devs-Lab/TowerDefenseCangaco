import * as THREE from 'three';
import { PRNG } from '../utils/PRNG.js';
import { buildPlacementGrid } from '../core/Coop.js';
import { createCartoonMesh } from './ToonMaterials.js';
import { prefersReducedMotion } from '../utils/Juice.js';
import {
  createMandacaru,
  createXiqueXique,
  createDryShrub,
  createRockCluster,
  createCanyonMesa,
  createPauAPiqueFence,
  createSpawnPost,
  createVillageAndWell,
} from './AssetFactory.js';

export const GRID_COLS = 15;
export const GRID_ROWS = 15;
export const CELL_SIZE = 1.36;

/**
 * Constrói o mapa 3D completo de um nível (1..100) a partir da LevelConfig:
 * - Textura procedural pintada em Canvas 2D estilo desenho: fundo liso
 *   saturado, caminho de pedra claro largo com bordas em nanquim e
 *   calçamento desenhado, decoração cartoon nas bordas
 * - Grid tático de construção (células livres vs trilha/obstáculos/vila)
 * - Cânions, vegetação da caatinga, cercas de pau-a-pique e Vila/Poço Artesiano
 * - Limpeza completa de memória WebGL ao trocar de nível (dispose)
 */
export class MapBuilder {
  constructor(sceneManager) {
    this.sceneManager = sceneManager;
    this.root = null;
    this._groundTexture = null;
    this._disposables = [];
    this.villageController = null;
    this._animatedDecor = [];
    this.curves = [];
    this.grid = [];
    this.gridCols = GRID_COLS;
    this.gridRows = GRID_ROWS;
    this.cellSize = CELL_SIZE;
    this.mapSize = 22;
    this._decorTime = 0;
  }

  build(levelConfig) {
    this.dispose();

    const { biome, routes, terrainZones, villagePos, spawnPositions, mapSize, seed, modifier } =
      levelConfig;
    // Coop (issue #90): mapa maior com grade maior; solo mantém 15×15.
    this.gridCols = levelConfig.gridCols || GRID_COLS;
    this.gridRows = levelConfig.gridRows || GRID_ROWS;
    this.cellSize = levelConfig.cellSize || CELL_SIZE;
    this.mapSize = mapSize;
    const prng = new PRNG(seed ^ 0x51a7);

    // Aplica clima/luz do bioma na cena
    this.sceneManager.applyAtmosphere(biome.atmosphere);

    this.root = new THREE.Group();
    this.root.name = `level_${levelConfig.level}_map`;
    this.sceneManager.scene.add(this.root);

    // Cria curvas 3D suaves (Catmull-Rom) para cada rota (1 ou 2 rotas bifurcadas)
    this.curves = routes.map(
      (pts) =>
        new THREE.CatmullRomCurve3(
          pts.map((p) => new THREE.Vector3(p.x, 0, p.z)),
          false,
          'catmullrom',
          0.42
        )
    );

    // 1. Terreno + trilha desenhada estilo referência
    this._buildPaintedGround(mapSize, biome, this.curves, terrainZones, prng);

    // 2. Grid lógico de construção (15 × 15 solo; maior no coop)
    this._routesForGrid = routes;
    this.grid = this._buildPlacementGrid(this.curves, villagePos, spawnPositions);

    // 3. Vila Sertaneja + Poço Artesiano no destino
    this.villageController = createVillageAndWell();
    this.villageController.group.position.set(villagePos.x, 0, villagePos.z);
    // Orienta a vila olhando para o interior do mapa
    this.villageController.group.rotation.y = Math.atan2(-villagePos.x, -villagePos.z) * 0.4;
    this.root.add(this.villageController.group);

    // 4. Placas de entrada das rotas
    const placedSpawns = new Set();
    for (const sp of spawnPositions) {
      const key = `${sp.x.toFixed(1)}_${sp.z.toFixed(1)}`;
      if (placedSpawns.has(key)) continue;
      placedSpawns.add(key);
      const post = createSpawnPost();
      post.position.set(sp.x + 0.55, 0, sp.z - 0.85);
      this.root.add(post);
    }

    // 5. Decoração do Sertão (cânions na borda, mandacarus, xique-xiques, cercas, pedras)
    this._populateDecor(biome, mapSize, prng, modifier, Boolean(levelConfig.coopCode));

    return {
      curves: this.curves,
      grid: this.grid,
      villageController: this.villageController,
      cellSize: this.cellSize,
      gridCols: this.gridCols,
      gridRows: this.gridRows,
      mapSize: this.mapSize,
    };
  }

  _buildPaintedGround(mapSize, biome, curves, terrainZones, prng) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Solo ocre / bioma com gradiente quente radial
    const bgGrad = ctx.createRadialGradient(470, 460, 70, 512, 512, 740);
    bgGrad.addColorStop(0, biome.groundCenter);
    bgGrad.addColorStop(0.58, biome.groundMid);
    bgGrad.addColorStop(1, biome.groundEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Manchas suaves e raras: fundo liso de desenho, sem ruído competindo.
    for (let i = 0; i < 16; i++) {
      const x = prng.range(0, 1024);
      const y = prng.range(0, 1024);
      const r = prng.range(60, 150);
      ctx.fillStyle = prng.chance(0.5) ? biome.patchA : biome.patchB;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rachaduras discretas do solo seco (só um tempero, não textura).
    ctx.strokeStyle = biome.crackColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      let x = prng.range(36, 988);
      let y = prng.range(36, 988);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += prng.range(-24, 24);
        y += prng.range(-24, 24);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Rio seco cortando o tabuleiro (issue #84): leito claro rachado com
    // pedras nas margens, pintado sob a trilha para dar profundidade.
    ctx.save();
    ctx.translate(512, 512);
    ctx.rotate(-0.62);
    const riverGrad = ctx.createLinearGradient(0, -95, 0, 95);
    riverGrad.addColorStop(0, 'rgba(214,190,150,0)');
    riverGrad.addColorStop(0.25, 'rgba(226,204,164,0.85)');
    riverGrad.addColorStop(0.5, 'rgba(240,222,182,0.95)');
    riverGrad.addColorStop(0.75, 'rgba(226,204,164,0.85)');
    riverGrad.addColorStop(1, 'rgba(214,190,150,0)');
    ctx.fillStyle = riverGrad;
    ctx.fillRect(-760, -95, 1520, 190);
    ctx.strokeStyle = 'rgba(140,110,74,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const rx = prng.range(-720, 720);
      const ry = prng.range(-70, 70);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + prng.range(-46, 46), ry + prng.range(-14, 14));
      ctx.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const rx = prng.range(-740, 740);
      const ry = prng.chance(0.5) ? prng.range(-108, -78) : prng.range(78, 108);
      ctx.fillStyle = prng.chance(0.5) ? 'rgba(120,104,88,0.8)' : 'rgba(168,150,128,0.8)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, prng.range(3, 8), prng.range(2, 5), prng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Flores do sertão e tufos pintados, maiores e mais raros (desenho).
    for (let i = 0; i < 42; i++) {
      const fx = prng.range(24, 1000);
      const fy = prng.range(24, 1000);
      ctx.fillStyle = prng.chance(0.72)
        ? biome.tuftColor
        : prng.chance(0.5)
          ? '#ef6fa5'
          : '#ffd23f';
      ctx.beginPath();
      ctx.arc(fx, fy, prng.range(3.6, 7), 0, Math.PI * 2);
      ctx.fill();
    }

    const toCanvas = (v) => ({
      x: ((v.x + mapSize / 2) / mapSize) * 1024,
      y: ((v.z + mapSize / 2) / mapSize) * 1024,
    });

    const sampledRoutes = curves.map((c) => c.getPoints(160).map(toCanvas));

    const strokeAllRoutes = (style, width) => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      for (const pts of sampledRoutes) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
    };

    // Caminho de pedra desenhado: borda grossa em nanquim, pedra clara
    // larga e miolo luminoso. A largura escala com o tamanho do mapa
    // para o coop maior não afinar a trilha (o canvas é sempre 1024²).
    const roadScale = 22 / mapSize; // largura da estrada constante em mundo, também no coop maior
    strokeAllRoutes('rgba(36, 17, 5, 0.25)', 126 * roadScale);
    strokeAllRoutes('#241105', 114 * roadScale);
    strokeAllRoutes(biome.roadOuter, 100 * roadScale);
    strokeAllRoutes(biome.roadInner, 82 * roadScale);
    // Brilho central sutil: guia o olho pelo trajeto da horda.
    strokeAllRoutes('rgba(255, 252, 240, 0.4)', 30 * roadScale);

    // Calçamento desenhado: lajes de pedra com contorno ao longo do
    // caminho, alternando lados — leitura de estrada de desenho.
    for (const pts of sampledRoutes) {
      for (let i = 2; i < pts.length - 2; i += 3) {
        const p = pts[i];
        const next = pts[i + 1];
        const dx = next.x - p.x;
        const dy = next.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        for (const side of [-1, 0, 1]) {
          if (side !== 0 && prng.chance(0.35)) continue;
          const bx = p.x + nx * side * 26 * roadScale + prng.range(-4, 4);
          const by = p.y + ny * side * 26 * roadScale + prng.range(-4, 4);
          ctx.fillStyle = prng.chance(0.5)
            ? 'rgba(196, 178, 140, 0.55)'
            : 'rgba(255, 248, 226, 0.6)';
          ctx.strokeStyle = 'rgba(36, 17, 5, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(
            bx,
            by,
            prng.range(11, 17) * roadScale,
            prng.range(7, 11) * roadScale,
            Math.atan2(dy, dx),
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Trechos de Lama e Cascalho sobre a trilha (modificador ou Encosta do Riacho)
    for (const zone of terrainZones || []) {
      const curve = curves[zone.routeIndex] || curves[0];
      const subPts = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = zone.tStart + (zone.tEnd - zone.tStart) * (i / steps);
        subPts.push(toCanvas(curve.getPointAt(Math.max(0, Math.min(1, t)))));
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(subPts[0].x, subPts[0].y);
      for (let i = 1; i < subPts.length; i++) ctx.lineTo(subPts[i].x, subPts[i].y);

      if (zone.type === 'mud') {
        ctx.strokeStyle = 'rgba(104, 68, 36, 0.72)';
        ctx.lineWidth = 64 * roadScale;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(78, 48, 24, 0.55)';
        ctx.lineWidth = 42 * roadScale;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(138, 134, 122, 0.65)';
        ctx.lineWidth = 60 * roadScale;
        ctx.stroke();
        for (const sp of subPts) {
          for (let k = 0; k < 3; k++) {
            ctx.fillStyle = k % 2 === 0 ? '#5c5852' : '#d6d0c4';
            ctx.beginPath();
            ctx.arc(
              sp.x + prng.range(-22, 22),
              sp.y + prng.range(-22, 22),
              prng.range(2.2, 4.5),
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }
    }

    // Pedrinhas sutis na estrada
    for (const pts of sampledRoutes) {
      for (let i = 0; i < 30; i++) {
        const p = pts[prng.int(0, pts.length - 1)];
        ctx.fillStyle = prng.chance(0.5) ? 'rgba(148, 112, 68, 0.42)' : 'rgba(255, 245, 220, 0.35)';
        ctx.beginPath();
        ctx.ellipse(
          p.x + prng.range(-24, 24),
          p.y + prng.range(-24, 24),
          prng.range(2, 4.5),
          prng.range(1.5, 3),
          prng.range(0, 3),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    // Tufos recortados desenhados nas margens da trilha (assinatura visual estilo Kingdom Rush)
    for (const pts of sampledRoutes) {
      for (let i = 3; i < pts.length - 3; i += 6) {
        const p = pts[i];
        const next = pts[i + 1];
        const dx = next.x - p.x;
        const dy = next.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        for (const side of [-1, 1]) {
          const bx = p.x + nx * side * 58 * roadScale;
          const by = p.y + ny * side * 58 * roadScale;
          ctx.fillStyle = biome.tuftColor;
          ctx.strokeStyle = '#241105';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(bx, by, prng.range(6, 11) * roadScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Vinheta quente nas bordas: tabuleiro com cara de diorama (BTD6).
    const vignette = ctx.createRadialGradient(512, 512, 430, 512, 512, 760);
    vignette.addColorStop(0, 'rgba(60,32,14,0)');
    vignette.addColorStop(1, 'rgba(60,32,14,0.13)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, 1024, 1024);

    this._groundTexture = new THREE.CanvasTexture(canvas);
    this._groundTexture.colorSpace = THREE.SRGBColorSpace;
    this._groundTexture.anisotropy = 4;

    const groundGeom = new THREE.PlaneGeometry(mapSize, mapSize);
    groundGeom.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ map: this._groundTexture });
    const ground = new THREE.Mesh(groundGeom, groundMat);
    ground.name = 'ground_plane';
    ground.receiveShadow = true;
    this.root.add(ground);
    this._disposables.push(groundGeom, groundMat);

    // Base rochosa sob o tabuleiro
    const slabGeom = new THREE.BoxGeometry(mapSize, 1.5, mapSize);
    const slab = createCartoonMesh(slabGeom, biome.slabColor, {
      thickness: 0.09,
      castShadow: false,
      receiveShadow: false,
    });
    slab.position.y = -0.76;
    this.root.add(slab);
    this._disposables.push(slabGeom);
  }

  _buildPlacementGrid(curves, villagePos, spawnPositions) {
    // Mesma regra pura do servidor coop (src/core/Coop.js): o que o
    // cliente mostra como construível é o que o servidor aceita.
    void curves;
    return buildPlacementGrid({
      routes: this._routesForGrid || [],
      villagePos,
      spawnPositions,
      gridCols: this.gridCols,
      gridRows: this.gridRows,
      cellSize: this.cellSize,
    });
  }

  _populateDecor(biome, mapSize, prng, modifier, isCoop = false) {
    const isFortress = biome.propStyle === 'fortaleza';
    const half = mapSize / 2 - 0.9;

    // Cânions / muralhas nas bordas superiores e cantos sem obstruir spawn/vila
    const borderCells = [];
    for (let r = 0; r < this.gridRows; r++) {
      for (let c = 0; c < this.gridCols; c++) {
        const cell = this.grid[r][c];
        if (cell.blockedReason === 'border') {
          borderCells.push(cell);
        }
      }
    }

    const roadSamples = [];
    for (const curve of this.curves) {
      for (const p of curve.getPoints(70)) roadSamples.push(p);
    }

    const nearRoad = (x, z, dist = 1.85) =>
      roadSamples.some((p) => Math.hypot(x - p.x, z - p.z) < dist);

    // Cercas de pau-a-pique na borda inferior (referência visual!)
    for (let fx = -(half - 2.8); fx <= half - 2.8; fx += 3.2) {
      const fz = half - 0.25;
      if (!nearRoad(fx, fz, 2.0)) {
        const fence = createPauAPiqueFence(prng);
        fence.position.set(fx, 0, fz);
        this.root.add(fence);
      }
    }

    // Cânions / pedras / vegetação nas células de borda livres
    for (const cell of borderCells) {
      if (cell.row === this.gridRows - 1) continue; // já tem cercas na borda sul
      if (nearRoad(cell.x, cell.z, 2.15)) continue;
      if (prng.chance(0.16)) continue;

      const roll = prng.next();
      let prop;
      if (roll < 0.36) {
        prop = createCanyonMesa(biome, prng, isFortress && prng.chance(0.65));
      } else if (roll < 0.62) {
        prop = createMandacaru(biome, prng);
      } else if (roll < 0.8) {
        prop = createXiqueXique(biome, prng);
      } else {
        prop = createRockCluster(biome, prng);
      }

      prop.position.set(cell.x + prng.range(-0.25, 0.25), 0, cell.z + prng.range(-0.25, 0.25));
      prop.rotation.y = prng.range(0, Math.PI * 2);
      prop.scale.setScalar(prng.range(0.95, 1.28));
      this.root.add(prop);
      this._trackAnimatedDecor(prop, prng);
    }

    // Alguns tufos/xique-xiques/pedras esparsos em cantos interiores distantes (marcados como decorados)
    const interiorCandidates = [];
    for (let r = 1; r < this.gridRows - 1; r++) {
      for (let c = 1; c < this.gridCols - 1; c++) {
        const cell = this.grid[r][c];
        if (!cell.buildable) continue;
        // Apenas células mais afastadas da estrada para não roubar bons pontos de torre
        const minRoadDist = Math.min(
          ...roadSamples.map((p) => Math.hypot(cell.x - p.x, cell.z - p.z))
        );
        if (minRoadDist > 3.1) {
          interiorCandidates.push(cell);
        }
      }
    }

    const decorCount = isCoop
      ? 0
      : Math.min(this.mapSize > 22 ? 12 : 7, Math.floor(interiorCandidates.length * 0.35));
    const chosen = prng.shuffle(interiorCandidates).slice(0, decorCount);
    for (const cell of chosen) {
      cell.buildable = false;
      cell.blockedReason = 'decor';
      const roll = prng.next();
      const prop =
        roll < 0.35
          ? createMandacaru(biome, prng)
          : roll < 0.62
            ? createXiqueXique(biome, prng)
            : roll < 0.85
              ? createDryShrub(biome)
              : createRockCluster(biome, prng);
      prop.position.set(cell.x, 0, cell.z);
      prop.rotation.y = prng.range(0, Math.PI * 2);
      prop.scale.setScalar(prng.range(0.8, 1.05));
      this.root.add(prop);
      this._trackAnimatedDecor(prop, prng);
    }
  }

  getCellAtWorld(x, z) {
    const halfW = ((this.gridCols - 1) * this.cellSize) / 2;
    const halfH = ((this.gridRows - 1) * this.cellSize) / 2;
    const col = Math.round((x + halfW) / this.cellSize);
    const row = Math.round((z + halfH) / this.cellSize);
    if (row < 0 || row >= this.gridRows || col < 0 || col >= this.gridCols) return null;
    return this.grid[row][col];
  }

  _trackAnimatedDecor(prop, prng) {
    // Teto baixo: mapa vivo sem custo relevante no celular.
    if (!prop.userData?.sway || this._animatedDecor.length >= 42) return;
    this._animatedDecor.push({
      prop,
      phase: prng.range(0, Math.PI * 2),
      amount: prop.userData.sway,
    });
  }

  update(dt) {
    this.villageController?.update(dt);
    if (prefersReducedMotion()) return;
    this._decorTime += Math.min(0.05, Math.max(0, dt || 0));
    for (const item of this._animatedDecor) {
      item.prop.rotation.z = Math.sin(this._decorTime * 1.35 + item.phase) * item.amount;
      item.prop.rotation.x = Math.cos(this._decorTime * 1.05 + item.phase) * item.amount * 0.55;
    }
  }

  dispose() {
    if (this.root) {
      this.sceneManager.scene.remove(this.root);
      this.root = null;
    }
    if (this._groundTexture) {
      this._groundTexture.dispose();
      this._groundTexture = null;
    }
    for (const item of this._disposables) {
      item.dispose?.();
    }
    this._disposables = [];
    this.villageController = null;
    this._animatedDecor = [];
    this.curves = [];
    this.grid = [];
    this.gridCols = GRID_COLS;
    this.gridRows = GRID_ROWS;
    this.cellSize = CELL_SIZE;
    this.mapSize = 22;
  }
}
