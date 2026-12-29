import * as THREE from 'three';
import { PRNG } from '../utils/PRNG.js';
import {
  INK_COLOR,
  createCartoonMesh,
  createContactShadow,
  createTowerAura,
} from './ToonMaterials.js';

/**
 * Diorama de demonstração da EPIC-01:
 * Valida o estilo visual cartoon cel-shaded + contorno em nanquim inspirado na referência,
 * já traduzido para o sertão nordestino (solo ocre, trilha sinuosa com borda desenhada,
 * torres com aura colorida, mandacarus, cercas de pau-a-pique e cangaceiros marchando).
 * Será substituído pelo MapBuilder + Entities completos nas EPIC-02 a EPIC-05.
 */
export class DemoDiorama {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'epic01_demo_diorama';
    this.scene.add(this.root);

    this.prng = new PRNG(2026);
    this.pathPoints = [
      new THREE.Vector3(-9.5, 0, -4.6),
      new THREE.Vector3(-5.8, 0, -4.4),
      new THREE.Vector3(-5.0, 0, 1.5),
      new THREE.Vector3(-4.2, 0, 5.6),
      new THREE.Vector3(-0.6, 0, 5.4),
      new THREE.Vector3(-0.2, 0, 0.0),
      new THREE.Vector3(0.4, 0, -5.6),
      new THREE.Vector3(4.5, 0, -5.4),
      new THREE.Vector3(5.2, 0, 0.2),
      new THREE.Vector3(6.2, 0, 4.4),
      new THREE.Vector3(9.5, 0, 4.4),
    ];
    this.curve = new THREE.CatmullRomCurve3(this.pathPoints, false, 'catmullrom', 0.45);

    this._walkers = [];
    this._auras = [];
    this._animTime = 0;

    this._buildTerrainAndRoad();
    this._buildPrototypeTowers();
    this._buildProps();
    this._buildWalkers();
  }

  _buildTerrainAndRoad() {
    const size = 22;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Fundo ocre quente com variação suave (estilo ilustrado da referência)
    const bgGrad = ctx.createRadialGradient(460, 460, 80, 512, 512, 720);
    bgGrad.addColorStop(0, '#c89b49');
    bgGrad.addColorStop(0.6, '#b5843c');
    bgGrad.addColorStop(1, '#986a2f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Manchas orgânicas sutis de vegetação seca / terra ocre
    for (let i = 0; i < 65; i++) {
      const x = this.prng.range(0, 1024);
      const y = this.prng.range(0, 1024);
      const r = this.prng.range(24, 95);
      ctx.fillStyle = this.prng.chance(0.5) ? 'rgba(138, 126, 48, 0.16)' : 'rgba(128, 76, 36, 0.12)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rachaduras sutis de solo seco do sertão
    ctx.strokeStyle = 'rgba(72, 42, 20, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 45; i++) {
      let x = this.prng.range(40, 984);
      let y = this.prng.range(40, 984);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += this.prng.range(-22, 22);
        y += this.prng.range(-22, 22);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Conversor mundo -> canvas
    const toCanvas = (v) => ({
      x: ((v.x + size / 2) / size) * 1024,
      y: ((v.z + size / 2) / size) * 1024,
    });

    const sampled = this.curve.getPoints(160).map(toCanvas);
    const traceRoad = () => {
      ctx.beginPath();
      ctx.moveTo(sampled[0].x, sampled[0].y);
      for (let i = 1; i < sampled.length; i++) {
        ctx.lineTo(sampled[i].x, sampled[i].y);
      }
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Sombra suave sob a borda do caminho
    traceRoad();
    ctx.strokeStyle = 'rgba(42, 24, 14, 0.28)';
    ctx.lineWidth = 114;
    ctx.stroke();

    // Contorno nanquim recortado da trilha (assinatura visual da referência!)
    traceRoad();
    ctx.strokeStyle = '#332016';
    ctx.lineWidth = 100;
    ctx.stroke();

    // Margem interna mais escura (terra batida lateral)
    traceRoad();
    ctx.strokeStyle = '#d3ba88';
    ctx.lineWidth = 90;
    ctx.stroke();

    // Miolo luminoso de areia/terra batida
    traceRoad();
    ctx.strokeStyle = '#e5cfa0';
    ctx.lineWidth = 72;
    ctx.stroke();

    // Pedrinhas e marcas sutis ao longo da estrada
    for (let i = 0; i < 120; i++) {
      const p = sampled[this.prng.int(0, sampled.length - 1)];
      const ox = this.prng.range(-26, 26);
      const oy = this.prng.range(-26, 26);
      ctx.fillStyle = this.prng.chance(0.5) ? 'rgba(155, 118, 72, 0.45)' : 'rgba(255, 245, 220, 0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, this.prng.range(2, 5), this.prng.range(1.5, 3.5), this.prng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }

    // Tufinhos estilizados desenhados ao longo da margem da trilha
    for (let i = 2; i < sampled.length - 2; i += 4) {
      const p = sampled[i];
      const next = sampled[i + 1];
      const dx = next.x - p.x;
      const dy = next.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (const side of [-1, 1]) {
        const bx = p.x + nx * side * 52;
        const by = p.y + ny * side * 52;
        ctx.fillStyle = '#738e34';
        ctx.strokeStyle = '#2d1c12';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(bx, by, this.prng.range(5, 9), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    const groundTex = new THREE.CanvasTexture(canvas);
    groundTex.colorSpace = THREE.SRGBColorSpace;
    groundTex.anisotropy = 8;

    const groundGeom = new THREE.PlaneGeometry(size, size);
    groundGeom.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ map: groundTex });
    const ground = new THREE.Mesh(groundGeom, groundMat);
    ground.receiveShadow = true;
    this.root.add(ground);

    // Base de rocha estilizada sob a ilha do tabuleiro
    const slab = createCartoonMesh(new THREE.BoxGeometry(size, 1.4, size), 0x7c4e2d, {
      thickness: 0.08,
      castShadow: false,
      receiveShadow: false,
    });
    slab.position.y = -0.71;
    this.root.add(slab);
  }

  _buildPrototypeTowers() {
    // 1. Atirador (Volante) — Aura Dourada
    this._createTowerPrototype({
      x: -2.6,
      z: -2.2,
      auraColor: 0xf5b942,
      baseColor: 0xb6a488,
      topColor: 0x8f6b47,
      accentColor: 0xd94b2b,
      type: 'volante',
    });

    // 2. Laçador / Espinhos — Aura Ciano-Cacto
    this._createTowerPrototype({
      x: -2.4,
      z: 2.3,
      auraColor: 0x36c2b4,
      baseColor: 0x9aa3a0,
      topColor: 0x5c7f43,
      accentColor: 0x5be3d4,
      type: 'lacador',
    });

    // 3. Canhão do Sertão — Aura Roxa/Pólvora
    this._createTowerPrototype({
      x: 2.6,
      z: -2.2,
      auraColor: 0xb44cff,
      baseColor: 0x6f6873,
      topColor: 0x4b4450,
      accentColor: 0xe26eff,
      type: 'canhao',
    });

    // 4. Bacamarteiro / Morteiro — Aura Vermelho-Fogo
    this._createTowerPrototype({
      x: 3.1,
      z: 3.2,
      auraColor: 0xe84a27,
      baseColor: 0x918274,
      topColor: 0x3d3838,
      accentColor: 0xff6233,
      type: 'bacamarte',
    });
  }

  _createTowerPrototype({ x, z, auraColor, baseColor, topColor, accentColor, type }) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const aura = createTowerAura(auraColor, 1.45);
    group.add(aura);
    this._auras.push(aura);

    // Base octogonal robusta estilo Kingdom Rush
    const base = createCartoonMesh(new THREE.CylinderGeometry(0.88, 1.05, 0.95, 8), baseColor, {
      thickness: 0.06,
    });
    base.position.y = 0.48;
    group.add(base);

    // Ameias / coroa superior
    const crown = createCartoonMesh(new THREE.CylinderGeometry(0.95, 0.85, 0.35, 8), topColor, {
      thickness: 0.05,
    });
    crown.position.y = 1.08;
    group.add(crown);

    if (type === 'bacamarte') {
      const barrel = createCartoonMesh(new THREE.CylinderGeometry(0.42, 0.52, 0.85, 10), 0x3b3536, {
        thickness: 0.055,
      });
      barrel.position.y = 1.55;
      group.add(barrel);

      const core = createCartoonMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 10), accentColor, {
        thickness: 0,
        emissive: accentColor,
        emissiveIntensity: 0.6,
      });
      core.position.y = 1.96;
      group.add(core);
    } else if (type === 'lacador' || type === 'canhao') {
      const crystal = createCartoonMesh(new THREE.OctahedronGeometry(0.48, 0), accentColor, {
        thickness: 0.05,
        emissive: accentColor,
        emissiveIntensity: 0.35,
      });
      crystal.position.y = 1.72;
      crystal.scale.set(0.85, 1.25, 0.85);
      group.add(crystal);
      group.userData.floatingTop = crystal;
    } else {
      // Defensor Volante com chapéu de couro no topo
      const head = createCartoonMesh(new THREE.SphereGeometry(0.28, 10, 8), 0xf0c296, {
        thickness: 0.045,
      });
      head.position.y = 1.48;
      group.add(head);

      const hat = createCartoonMesh(new THREE.ConeGeometry(0.46, 0.32, 8), accentColor, {
        thickness: 0.045,
      });
      hat.position.y = 1.78;
      group.add(hat);
    }

    this.root.add(group);
  }

  _buildProps() {
    // Mandacarus estilizados (chunky + contorno nanquim)
    const cactusSpots = [
      [-8.4, -7.8, 1.05],
      [-7.4, 7.6, 0.95],
      [8.3, -7.6, 1.15],
      [7.8, 7.8, 0.9],
      [-8.6, 0.6, 0.85],
      [8.7, -1.2, 1.0],
    ];
    for (const [cx, cz, scale] of cactusSpots) {
      const cactus = this._createMandacaru();
      cactus.position.set(cx, 0, cz);
      cactus.scale.setScalar(scale);
      cactus.rotation.y = this.prng.range(0, Math.PI * 2);
      this.root.add(cactus);
    }

    // Cercas de pau-a-pique na borda inferior (como na referência!)
    for (const fx of [-6.8, -3.4, 0.2, 3.6]) {
      const fence = this._createPauAPiqueFence();
      fence.position.set(fx, 0, 8.6);
      this.root.add(fence);
    }

    // Pedrinhas agrupadas estilizadas
    const rockClusters = [
      [-3.5, -8.1],
      [4.2, -8.4],
      [6.5, 7.2],
      [-6.5, 7.5],
    ];
    for (const [rx, rz] of rockClusters) {
      for (let i = 0; i < 3; i++) {
        const rock = createCartoonMesh(
          new THREE.DodecahedronGeometry(this.prng.range(0.28, 0.5), 0),
          this.prng.chance(0.5) ? 0x9c8c78 : 0x857563,
          { thickness: 0.045 }
        );
        rock.position.set(rx + this.prng.range(-0.7, 0.7), 0.18, rz + this.prng.range(-0.4, 0.4));
        rock.scale.set(1.2, 0.65, 1.0);
        rock.rotation.set(this.prng.range(0, 1), this.prng.range(0, 3), 0);
        this.root.add(rock);
      }
    }
  }

  _createMandacaru() {
    const g = new THREE.Group();
    g.add(createContactShadow(0.65, 0.55, 0.3));

    const trunk = createCartoonMesh(new THREE.CapsuleGeometry(0.28, 1.25, 6, 8), 0x4f9333, {
      thickness: 0.055,
    });
    trunk.position.y = 0.82;
    g.add(trunk);

    const armL = createCartoonMesh(new THREE.CapsuleGeometry(0.18, 0.55, 5, 8), 0x5ca63c, {
      thickness: 0.045,
    });
    armL.position.set(-0.42, 0.95, 0);
    armL.rotation.z = 0.45;
    g.add(armL);

    const armR = createCartoonMesh(new THREE.CapsuleGeometry(0.16, 0.48, 5, 8), 0x5ca63c, {
      thickness: 0.045,
    });
    armR.position.set(0.38, 1.15, 0.05);
    armR.rotation.z = -0.5;
    g.add(armR);

    return g;
  }

  _createPauAPiqueFence() {
    const g = new THREE.Group();
    for (const px of [-1.05, 0, 1.05]) {
      const post = createCartoonMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.9, 7), 0x8a5430, {
        thickness: 0.04,
      });
      post.position.set(px, 0.45, 0);
      post.rotation.z = this.prng.range(-0.06, 0.06);
      g.add(post);

      // Amarração de corda clara
      const rope = createCartoonMesh(new THREE.TorusGeometry(0.14, 0.045, 6, 10), 0xd8c298, {
        thickness: 0.02,
      });
      rope.position.set(px, 0.64, 0);
      rope.rotation.x = Math.PI / 2;
      g.add(rope);
    }

    const railTop = createCartoonMesh(new THREE.CylinderGeometry(0.08, 0.08, 2.35, 7), 0x9b623b, {
      thickness: 0.035,
    });
    railTop.rotation.z = Math.PI / 2;
    railTop.position.set(0, 0.64, 0.02);
    g.add(railTop);

    const railBot = createCartoonMesh(new THREE.CylinderGeometry(0.075, 0.075, 2.35, 7), 0x9b623b, {
      thickness: 0.035,
    });
    railBot.rotation.z = Math.PI / 2;
    railBot.position.set(0, 0.34, 0.02);
    g.add(railBot);

    return g;
  }

  _buildWalkers() {
    // 3 cangaceiros chibi + 1 Chefe de Bando com estandarte para testar 1x/2x/4x e pausa
    const specs = [
      { progress: 0.08, speed: 0.045, isBoss: false, bandana: 0xd93829, coat: 0x8c5630 },
      { progress: 0.24, speed: 0.045, isBoss: false, bandana: 0xe8a829, coat: 0x7c4c2a },
      { progress: 0.48, speed: 0.038, isBoss: true, bandana: 0xc92626, coat: 0x5c3620 },
      { progress: 0.72, speed: 0.055, isBoss: false, bandana: 0x2b86c5, coat: 0x946238 },
    ];

    for (const spec of specs) {
      const unit = this._createChibiCangaceiro(spec);
      this.root.add(unit);
      this._walkers.push({
        mesh: unit,
        progress: spec.progress,
        speed: spec.speed,
        phase: this.prng.range(0, Math.PI * 2),
      });
    }
  }

  _createChibiCangaceiro({ isBoss, bandana, coat }) {
    const g = new THREE.Group();
    const s = isBoss ? 1.42 : 1.0;

    g.add(createContactShadow(0.45 * s, 0.38 * s, 0.38));

    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'body';
    g.add(bodyGroup);

    // Gibão chunky
    const torso = createCartoonMesh(new THREE.CylinderGeometry(0.24 * s, 0.29 * s, 0.45 * s, 8), coat, {
      thickness: 0.045,
    });
    torso.position.y = 0.34 * s;
    bodyGroup.add(torso);

    // Lenço vibrante no pescoço
    const scarf = createCartoonMesh(new THREE.TorusGeometry(0.21 * s, 0.07 * s, 6, 10), bandana, {
      thickness: 0.03,
    });
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.56 * s;
    bodyGroup.add(scarf);

    // Cabeça chibi
    const head = createCartoonMesh(new THREE.SphereGeometry(0.25 * s, 10, 8), 0xe8b588, {
      thickness: 0.045,
    });
    head.position.y = 0.74 * s;
    bodyGroup.add(head);

    // Chapéu de couro meia-lua icônico
    const hatBrim = createCartoonMesh(new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.08 * s, 10), 0x6b3d1e, {
      thickness: 0.04,
    });
    hatBrim.position.y = 0.94 * s;
    hatBrim.rotation.x = -0.18;
    bodyGroup.add(hatBrim);

    const hatCrown = createCartoonMesh(new THREE.ConeGeometry(0.26 * s, 0.28 * s, 8), 0x7c4824, {
      thickness: 0.04,
    });
    hatCrown.position.y = 1.08 * s;
    bodyGroup.add(hatCrown);

    // Estandarte vermelho para o Chefe de Bando (referência visual!)
    if (isBoss) {
      const pole = createCartoonMesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), 0x5c361c, {
        thickness: 0.02,
      });
      pole.position.set(0.38, 1.15, -0.1);
      pole.rotation.z = -0.12;
      bodyGroup.add(pole);

      const flag = createCartoonMesh(new THREE.BoxGeometry(0.55, 0.65, 0.06), 0xc42828, {
        thickness: 0.03,
      });
      flag.position.set(0.68, 1.72, -0.1);
      flag.rotation.z = -0.12;
      bodyGroup.add(flag);
    }

    return g;
  }

  /**
   * Atualiza animação dos cangaceiros e brilho sutil das auras (respeita 1x/2x/4x e pausa).
   */
  update(simDt) {
    this._animTime += simDt;

    for (const w of this._walkers) {
      w.progress = (w.progress + w.speed * simDt) % 1;
      const pos = this.curve.getPointAt(w.progress);
      const ahead = this.curve.getPointAt((w.progress + 0.01) % 1);

      w.mesh.position.set(pos.x, 0, pos.z);
      w.mesh.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);

      // Caminhada saltitante estilo cartoon
      const body = w.mesh.getObjectByName('body');
      if (body) {
        const bounce = Math.abs(Math.sin(this._animTime * 9.5 + w.phase));
        body.position.y = bounce * 0.12;
        body.rotation.z = Math.sin(this._animTime * 9.5 + w.phase) * 0.09;
      }
    }

    for (let i = 0; i < this._auras.length; i++) {
      const pulse = 1 + Math.sin(this._animTime * 3 + i * 1.4) * 0.05;
      this._auras[i].scale.set(pulse, 1, pulse);
    }

    this.root.traverse((obj) => {
      if (obj.userData && obj.userData.floatingTop) {
        obj.userData.floatingTop.rotation.y += simDt * 1.4;
        obj.userData.floatingTop.position.y = 1.72 + Math.sin(this._animTime * 3.2) * 0.08;
      }
    });
  }
}
