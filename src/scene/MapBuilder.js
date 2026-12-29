import * as THREE from 'three';
import { PRNG } from '../utils/PRNG.js';
import { createCartoonMesh } from './ToonMaterials.js';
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
 * - Textura procedural pintada em Canvas 2D (solo ocre rachado, trilha contornada em nanquim, lama/cascalho)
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
    this.curves = [];
    this.grid = [];
  }

  build(levelConfig) {
    this.dispose();

    const { biome, routes, terrainZones, villagePos, spawnPositions, mapSize, seed, modifier } =
      levelConfig;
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

    // 2. Grid lógico de construção (15 × 15)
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
    this._populateDecor(biome, mapSize, prng, modifier);

    return {
      curves: this.curves,
      grid: this.grid,
      villageController: this.villageController,
      cellSize: CELL_SIZE,
      gridCols: GRID_COLS,
      gridRows: GRID_ROWS,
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

    // Manchas orgânicas de vegetação / solo
    for (let i = 0; i < 72; i++) {
      const x = prng.range(0, 1024);
      const y = prng.range(0, 1024);
      const r = prng.range(24, 96);
      ctx.fillStyle = prng.chance(0.5) ? biome.patchA : biome.patchB;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rachaduras do solo seco
    ctx.strokeStyle = biome.crackColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 55; i++) {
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
    for (let i = 0; i < 42; i++) {
      const rx = prng.range(-720, 720);
      const ry = prng.range(-70, 70);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + prng.range(-46, 46), ry + prng.range(-14, 14));
      ctx.stroke();
    }
    for (let i = 0; i < 90; i++) {
      const rx = prng.range(-740, 740);
      const ry = prng.chance(0.5) ? prng.range(-108, -78) : prng.range(78, 108);
      ctx.fillStyle = prng.chance(0.5) ? 'rgba(120,104,88,0.8)' : 'rgba(168,150,128,0.8)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, prng.range(3, 8), prng.range(2, 5), prng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Flores do sertão e tufos pintados espalhados (sem bloquear células).
    for (let i = 0; i < 130; i++) {
      const fx = prng.range(24, 1000);
      const fy = prng.range(24, 1000);
      ctx.fillStyle = prng.chance(0.72)
        ? biome.tuftColor
        : prng.chance(0.5)
          ? '#ff7fa5'
          : '#ffd54f';
      ctx.beginPath();
      ctx.arc(fx, fy, prng.range(2.4, 5.2), 0, Math.PI * 2);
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

    // Camadas da trilha estilo referência (sombra -> contorno nanquim -> borda -> miolo claro)
    strokeAllRoutes('rgba(36, 22, 16, 0.28)', 110);
    strokeAllRoutes('#2c1b12', 98);
    strokeAllRoutes(biome.roadOuter, 86);
    strokeAllRoutes(biome.roadInner, 68);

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
        ctx.lineWidth = 64;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(78, 48, 24, 0.55)';
        ctx.lineWidth = 42;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(138, 134, 122, 0.65)';
        ctx.lineWidth = 60;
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
      for (let i = 0; i < 85; i++) {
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
      for (let i = 3; i < pts.length - 3; i += 4) {
        const p = pts[i];
        const next = pts[i + 1];
        const dx = next.x - p.x;
        const dy = next.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        for (const side of [-1, 1]) {
          const bx = p.x + nx * side * 50;
          const by = p.y + ny * side * 50;
          ctx.fillStyle = biome.tuftColor;
          ctx.strokeStyle = '#291810';
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.arc(bx, by, prng.range(4.5, 8.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Vinheta quente nas bordas: tabuleiro com cara de diorama (BTD6).
    const vignette = ctx.createRadialGradient(512, 512, 430, 512, 512, 760);
    vignette.addColorStop(0, 'rgba(60,32,14,0)');
    vignette.addColorStop(1, 'rgba(60,32,14,0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, 1024, 1024);

    this._groundTexture = new THREE.CanvasTexture(canvas);
    this._groundTexture.colorSpace = THREE.SRGBColorSpace;
    this._groundTexture.anisotropy = 8;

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
      thickness: 0.08,
      castShadow: false,
      receiveShadow: false,
    });
    slab.position.y = -0.76;
    this.root.add(slab);
    this._disposables.push(slabGeom);
  }

  _buildPlacementGrid(curves, villagePos, spawnPositions) {
    const roadSamples = [];
    for (const curve of curves) {
      for (const p of curve.getPoints(130)) {
        roadSamples.push(p);
      }
    }

    const halfW = ((GRID_COLS - 1) * CELL_SIZE) / 2;
    const halfH = ((GRID_ROWS - 1) * CELL_SIZE) / 2;
    const grid = [];

    for (let r = 0; r < GRID_ROWS; r++) {
      const row = [];
      for (let c = 0; c < GRID_COLS; c++) {
        const x = c * CELL_SIZE - halfW;
        const z = r * CELL_SIZE - halfH;

        let blockedReason = null;

        // Borda externa reservada para cânions e cercas
        if (r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1) {
          blockedReason = 'border';
        }

        // Proximidade com a vila/poço
        if (!blockedReason && Math.hypot(x - villagePos.x, z - villagePos.z) < 2.35) {
          blockedReason = 'village';
        }

        // Proximidade com entradas
        if (!blockedReason) {
          for (const sp of spawnPositions) {
            if (Math.hypot(x - sp.x, z - sp.z) < 1.85) {
              blockedReason = 'spawn';
              break;
            }
          }
        }

        // Distância mínima até a trilha
        if (!blockedReason) {
          for (const rp of roadSamples) {
            if (Math.hypot(x - rp.x, z - rp.z) < 1.48) {
              blockedReason = 'road';
              break;
            }
          }
        }

        row.push({
          row: r,
          col: c,
          x,
          z,
          buildable: blockedReason === null,
          blockedReason,
          tower: null,
        });
      }
      grid.push(row);
    }

    return grid;
  }

  _populateDecor(biome, mapSize, prng) {
    const isFortress = biome.propStyle === 'fortaleza';
    const half = mapSize / 2 - 0.9;

    // Cânions / muralhas nas bordas superiores e cantos sem obstruir spawn/vila
    const borderCells = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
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
    for (let fx = -7.2; fx <= 7.2; fx += 3.2) {
      const fz = half - 0.25;
      if (!nearRoad(fx, fz, 2.0)) {
        const fence = createPauAPiqueFence(prng);
        fence.position.set(fx, 0, fz);
        this.root.add(fence);
      }
    }

    // Cânions / pedras / vegetação nas células de borda livres
    for (const cell of borderCells) {
      if (cell.row === GRID_ROWS - 1) continue; // já tem cercas na borda sul
      if (nearRoad(cell.x, cell.z, 2.15)) continue;
      if (prng.chance(0.28)) continue;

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
      prop.scale.setScalar(prng.range(0.82, 1.12));
      this.root.add(prop);
    }

    // Alguns tufos/xique-xiques/pedras esparsos em cantos interiores distantes (marcados como decorados)
    const interiorCandidates = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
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

    const decorCount = Math.min(10, Math.floor(interiorCandidates.length * 0.35));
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
    }
  }

  getCellAtWorld(x, z) {
    const halfW = ((GRID_COLS - 1) * CELL_SIZE) / 2;
    const halfH = ((GRID_ROWS - 1) * CELL_SIZE) / 2;
    const col = Math.round((x + halfW) / CELL_SIZE);
    const row = Math.round((z + halfH) / CELL_SIZE);
    if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return null;
    return this.grid[row][col];
  }

  update(dt) {
    this.villageController?.update(dt);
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
    this.curves = [];
    this.grid = [];
  }
}
