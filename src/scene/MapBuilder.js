import * as THREE from 'three';
import { PRNG } from '../utils/PRNG.js';
import { buildPlacementGrid, ROAD_PLACEMENT_CLEARANCE } from '../core/Coop.js';
import { createCartoonMesh, getToonMaterial } from './ToonMaterials.js';
import { getRoadTexture } from './ProceduralTextures.js';
import { prefersReducedMotion } from '../utils/Juice.js';
import {
  createMandacaru,
  createXiqueXique,
  createDryShrub,
  createRockCluster,
  createCanyonMesa,
  createSpawnPost,
  createVillageAndWell,
} from './AssetFactory.js';

export const GRID_COLS = 15;
export const GRID_ROWS = 15;
export const CELL_SIZE = 1.36;
// Estrada visual mais estreita que a margem de colocação: centro da
// célula construível fica a >=1.92 e a base do boneco (raio ~0.87)
// termina a >=1.05 do centro; a fita termina a 0.98. Boneco fora.
export const ROAD_VISUAL_HALF_WIDTH = 0.98;
export const ROAD_INK_HALF_WIDTH = 1.08;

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

    // Grid primeiro: margens da estrada respeitam células construíveis.
    this._routesForGrid = routes;
    this.grid = this._buildPlacementGrid(this.curves, villagePos, spawnPositions);

    // 1. Terreno pintado + estrada em geometria (fita nítida do mockup)
    this._buildPaintedGround(mapSize, biome, this.curves, terrainZones, prng);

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
    // Chão pintado em camadas (qualidade desenho): base saturada,
    // manchas de pincel, tufos de grama desenhados, flores, pedrinhas
    // e moldura de diorama. 2048 para não borrar no zoom.
    const S = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');

    const bgGrad = ctx.createRadialGradient(S * 0.46, S * 0.45, S * 0.07, S / 2, S / 2, S * 0.72);
    bgGrad.addColorStop(0, biome.groundCenter);
    bgGrad.addColorStop(0.58, biome.groundMid);
    bgGrad.addColorStop(1, biome.groundEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, S, S);

    // Manchas de pincel largas e suaves: variação de tom do terreno.
    for (let i = 0; i < 90; i++) {
      const x = prng.range(0, S);
      const y = prng.range(0, S);
      const r = prng.range(90, 330);
      ctx.fillStyle = prng.chance(0.5) ? biome.patchA : biome.patchB;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * prng.range(0.45, 0.75), prng.range(0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }

    // Pinceladas curtas de textura: grama/terra desenhada, sem ruído.
    ctx.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      const x = prng.range(20, S - 20);
      const y = prng.range(20, S - 20);
      const len = prng.range(14, 34);
      const ang = prng.range(-0.5, 0.5) + (prng.chance(0.5) ? 0 : Math.PI / 2);
      ctx.strokeStyle = prng.chance(0.55) ? biome.patchB : biome.patchA;
      ctx.lineWidth = prng.range(4, 8);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }

    // Tufos de grama desenhados: 3-5 lâminas curvas por tufo.
    for (let i = 0; i < 340; i++) {
      const x = prng.range(30, S - 30);
      const y = prng.range(30, S - 30);
      const blades = 3 + Math.floor(prng.range(0, 3));
      ctx.strokeStyle = biome.tuftColor;
      ctx.globalAlpha = prng.range(0.5, 0.9);
      for (let b = 0; b < blades; b++) {
        const lean = (b - (blades - 1) / 2) * 7 + prng.range(-4, 4);
        const hgt = prng.range(20, 40);
        ctx.lineWidth = prng.range(4.5, 7);
        ctx.beginPath();
        ctx.moveTo(x + lean * 0.4, y);
        ctx.quadraticCurveTo(x + lean * 0.7, y - hgt * 0.6, x + lean, y - hgt);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Flores do sertão: 5 pétalas com miolo, como desenho animado.
    const petalColors = ['#ffffff', '#ffd23f', '#ef6fa5', '#ffb35c'];
    for (let i = 0; i < 130; i++) {
      const x = prng.range(36, S - 36);
      const y = prng.range(36, S - 36);
      const r = prng.range(7, 12);
      ctx.fillStyle = petalColors[Math.floor(prng.range(0, petalColors.length)) % petalColors.length];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f59b23';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pedrinhas com brilho no topo e sombra embaixo.
    for (let i = 0; i < 150; i++) {
      const x = prng.range(30, S - 30);
      const y = prng.range(30, S - 30);
      const r = prng.range(6, 15);
      ctx.fillStyle = 'rgba(60,38,18,0.25)';
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.45, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = prng.chance(0.5) ? '#c9b48c' : '#b39a72';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.72, prng.range(0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,232,0.6)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.45, r * 0.25, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vinheta quente + moldura escura de diorama nas bordas.
    const vignette = ctx.createRadialGradient(S / 2, S / 2, S * 0.42, S / 2, S / 2, S * 0.74);
    vignette.addColorStop(0, 'rgba(60,32,14,0)');
    vignette.addColorStop(1, 'rgba(60,32,14,0.16)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(43,24,10,0.55)';
    ctx.lineWidth = 26;
    ctx.strokeRect(13, 13, S - 26, S - 26);
    ctx.strokeStyle = 'rgba(255,240,205,0.28)';
    ctx.lineWidth = 6;
    ctx.strokeRect(34, 34, S - 68, S - 68);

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
      thickness: 0.09,
      castShadow: false,
      receiveShadow: false,
    });
    slab.position.y = -0.76;
    this.root.add(slab);
    this._disposables.push(slabGeom);

    // Saia do diorama: camada mais escura e larga sob o tabuleiro,
    // como a base pintada dos mapas de desenho.
    const skirtGeom = new THREE.BoxGeometry(mapSize + 0.7, 0.55, mapSize + 0.7);
    const skirt = createCartoonMesh(
      skirtGeom,
      new THREE.Color(biome.slabColor).offsetHSL(0, 0.02, -0.09).getHex(),
      { thickness: 0.07, castShadow: false, receiveShadow: false }
    );
    skirt.position.y = -1.62;
    this.root.add(skirt);
    this._disposables.push(skirtGeom);
    this._buildRoadRibbons(biome, curves, terrainZones, prng);
  }

  _ribbonGeometry(curve, halfWidth, y, tStart = 0, tEnd = 1, segments = 180) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const length = curve.getLength() * (tEnd - tStart);
    for (let i = 0; i <= segments; i++) {
      const t = tStart + (tEnd - tStart) * (i / segments);
      const point = curve.getPointAt(Math.max(0, Math.min(1, t)));
      const tangent = curve.getTangentAt(Math.max(0, Math.min(1, t)));
      const nx = -tangent.z;
      const nz = tangent.x;
      const nl = Math.hypot(nx, nz) || 1;
      positions.push(
        point.x + (nx / nl) * halfWidth,
        y,
        point.z + (nz / nl) * halfWidth,
        point.x - (nx / nl) * halfWidth,
        y,
        point.z - (nz / nl) * halfWidth
      );
      const v = (length * i) / segments / 3.4;
      uvs.push(0, v, 1, v);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  _buildRoadRibbons(biome, curves, terrainZones, prng) {
    const inkMat = new THREE.MeshBasicMaterial({ color: 0x241105, side: THREE.DoubleSide });
    // MeshBasic + DoubleSide: a fita é desenho plano; luz/normais e o
    // sentido do triângulo nunca podem apagar ou esfumaçar a estrada.
    const roadMat = new THREE.MeshBasicMaterial({
      map: getRoadTexture(biome.roadOuter, biome.roadInner),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this._disposables.push(inkMat, roadMat);
    const stoneMatrices = [];
    const tuftMatrices = [];
    const dummy = new THREE.Object3D();
    const buildable = (this.grid || []).flat().filter((cell) => cell.buildable);
    for (const curve of curves) {
      for (const [halfWidth, y, material, name] of [
        [ROAD_INK_HALF_WIDTH, 0.014, inkMat, 'road_ink_ribbon'],
        [ROAD_VISUAL_HALF_WIDTH, 0.028, roadMat, 'road_ribbon'],
      ]) {
        const geom = this._ribbonGeometry(curve, halfWidth, y);
        const mesh = new THREE.Mesh(geom, material);
        mesh.name = name;
        mesh.receiveShadow = true;
        mesh.renderOrder = 1;
        this.root.add(mesh);
        this._disposables.push(geom);
      }
      // Margens instanciadas: pedrinhas na borda do nanquim e tufos só
      // onde não encostam numa célula construível.
      const steps = Math.max(24, Math.floor(curve.getLength() / 0.85));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const point = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        const nx = -tangent.z;
        const nz = tangent.x;
        const nl = Math.hypot(nx, nz) || 1;
        for (const side of [-1, 1]) {
          if (prng.chance(0.3)) {
            dummy.position.set(
              point.x + (nx / nl) * side * 1.1,
              0.045,
              point.z + (nz / nl) * side * 1.1
            );
            dummy.rotation.set(0, prng.range(0, Math.PI * 2), 0);
            const sc = prng.range(0.95, 1.55);
            dummy.scale.set(sc * 1.25, sc * 0.55, sc);
            dummy.updateMatrix();
            stoneMatrices.push(dummy.matrix.clone());
          }
          const tx = point.x + (nx / nl) * side * 1.34;
          const tz = point.z + (nz / nl) * side * 1.34;
          const clearOfBuildable = buildable.every(
            (cell) => Math.hypot(cell.x - tx, cell.z - tz) > 1.18
          );
          if (clearOfBuildable && prng.chance(0.5)) {
            dummy.position.set(tx, 0.12, tz);
            dummy.rotation.set(prng.range(-0.12, 0.12), prng.range(0, Math.PI * 2), 0);
            dummy.scale.setScalar(prng.range(0.75, 1.25));
            dummy.updateMatrix();
            tuftMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }
    for (const zone of terrainZones || []) {
      const curve = curves[zone.routeIndex] || curves[0];
      if (!curve) continue;
      const geom = this._ribbonGeometry(
        curve,
        ROAD_VISUAL_HALF_WIDTH * 0.86,
        0.042,
        zone.tStart,
        zone.tEnd,
        36
      );
      const mat = new THREE.MeshBasicMaterial({
        color: zone.type === 'mud' ? 0x6b4423 : 0x8a867a,
        transparent: true,
        opacity: zone.type === 'mud' ? 0.72 : 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = `road_zone_${zone.type}`;
      mesh.renderOrder = 2;
      this.root.add(mesh);
      this._disposables.push(geom, mat);
    }
    const addInstanced = (geometry, material, matrices, name) => {
      if (!matrices.length) return;
      const instanced = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, i) => instanced.setMatrixAt(i, matrix));
      instanced.instanceMatrix.needsUpdate = true;
      instanced.name = name;
      instanced.castShadow = false;
      instanced.receiveShadow = true;
      this.root.add(instanced);
      this._disposables.push(geometry);
    };
    addInstanced(
      new THREE.DodecahedronGeometry(0.13, 0),
      getToonMaterial(0xb8a888),
      stoneMatrices,
      'road_margin_stones_instanced'
    );
    addInstanced(
      new THREE.ConeGeometry(0.17, 0.34, 7),
      getToonMaterial(biome.cactusColor ?? 0x4f9333),
      tuftMatrices,
      'road_margin_tufts_instanced'
    );
    void ROAD_PLACEMENT_CLEARANCE;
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

    // Cercas instanciadas na borda inferior: 3 draw calls no total.
    const fenceXs = [];
    for (let fx = -(half - 2.8); fx <= half - 2.8; fx += 3.2) {
      if (!nearRoad(fx, half - 0.25, 2.0)) fenceXs.push(fx);
    }
    if (fenceXs.length) {
      const dummy = new THREE.Object3D();
      const addFencePart = (geometry, color, transforms, name) => {
        const instanced = new THREE.InstancedMesh(
          geometry,
          getToonMaterial(color),
          transforms.length
        );
        transforms.forEach((transform, i) => {
          dummy.position.set(...transform.position);
          dummy.rotation.set(...(transform.rotation || [0, 0, 0]));
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
        });
        instanced.instanceMatrix.needsUpdate = true;
        instanced.name = name;
        instanced.castShadow = false;
        instanced.receiveShadow = true;
        this.root.add(instanced);
        this._disposables.push(geometry);
      };
      const posts = [];
      const ropes = [];
      const rails = [];
      for (const fx of fenceXs) {
        for (const px of [-0.95, 0, 0.95]) {
          posts.push({ position: [fx + px, 0.42, half - 0.25] });
          ropes.push({
            position: [fx + px, 0.6, half - 0.25],
            rotation: [Math.PI / 2, 0, 0],
          });
        }
        for (const ry of [0.32, 0.6]) {
          rails.push({
            position: [fx, ry, half - 0.23],
            rotation: [0, 0, Math.PI / 2],
          });
        }
      }
      addFencePart(
        new THREE.CylinderGeometry(0.1, 0.12, 0.85, 7),
        0x8a5430,
        posts,
        'fence_posts_instanced'
      );
      addFencePart(
        new THREE.TorusGeometry(0.13, 0.04, 5, 9),
        0xdcc79c,
        ropes,
        'fence_ropes_instanced'
      );
      addFencePart(
        new THREE.CylinderGeometry(0.072, 0.072, 2.15, 7),
        0x9b623b,
        rails,
        'fence_rails_instanced'
      );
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
