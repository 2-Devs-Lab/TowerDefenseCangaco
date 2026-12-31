import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
  getToonMaterial,
  mergeStaticChildren,
} from './ToonMaterials.js';

/**
 * Fábrica procedural de props 3D cel-shaded com contorno nanquim (EPIC-02).
 * Reaproveita geometrias e materiais cacheados para manter 60 FPS estáveis.
 */
const _geomCache = new Map();

function cachedGeom(key, factory) {
  if (!_geomCache.has(key)) {
    _geomCache.set(key, factory());
  }
  return _geomCache.get(key);
}

export function createMandacaru(biome, prng) {
  const g = new THREE.Group();
  g.userData.sway = 0.018;
  const color = biome?.cactusColor ?? 0x4f9333;
  const lightColor = new THREE.Color(color).offsetHSL(0.01, 0.04, 0.06).getHex();

  g.add(createContactShadow(0.62, 0.52, 0.3));

  const trunk = createCartoonMesh(
    cachedGeom('mandacaru_trunk', () => new THREE.CapsuleGeometry(0.24, 1.15, 5, 8)),
    color,
    { thickness: 0.05 }
  );
  trunk.position.y = 0.75;
  g.add(trunk);

  const armL = createCartoonMesh(
    cachedGeom('mandacaru_arm_l', () => new THREE.CapsuleGeometry(0.15, 0.5, 4, 7)),
    lightColor,
    { thickness: 0.042 }
  );
  armL.position.set(-0.36, 0.88, 0);
  armL.rotation.z = 0.48;
  g.add(armL);

  const armR = createCartoonMesh(
    cachedGeom('mandacaru_arm_r', () => new THREE.CapsuleGeometry(0.14, 0.44, 4, 7)),
    lightColor,
    { thickness: 0.042 }
  );
  armR.position.set(0.34, 1.05, 0.04);
  armR.rotation.z = -0.52;
  g.add(armR);

  // Florzinha de mandacaru ocasional
  if (!prng || prng.chance(0.45)) {
    const bloom = createCartoonMesh(
      cachedGeom('cactus_bloom', () => new THREE.SphereGeometry(0.1, 6, 5)),
      0xf7d84a,
      { thickness: 0.025 }
    );
    bloom.position.set(0, 1.48, 0);
    g.add(bloom);
  }

  mergeStaticChildren(g, { recursive: true });
  return g;
}

export function createXiqueXique(biome, prng) {
  const g = new THREE.Group();
  g.userData.sway = 0.028;
  const color = biome?.cactusColor ?? 0x4f9333;
  g.add(createContactShadow(0.58, 0.5, 0.28));

  const branches = [
    [0, 0.26, 0, 0.15, 0.1],
    [-0.3, 0.22, 0.14, 0.55, -0.35],
    [0.28, 0.22, -0.14, -0.55, 0.3],
    [0.05, 0.2, 0.28, 0.1, 0.55],
  ];

  for (const [x, y, z, rz, rx] of branches) {
    const seg = createCartoonMesh(
      cachedGeom('xique_seg', () => new THREE.CapsuleGeometry(0.13, 0.42, 4, 7)),
      color,
      { thickness: 0.038 }
    );
    seg.position.set(x, y, z);
    seg.rotation.set(rx, 0, rz);
    g.add(seg);
  }

  if (!prng || prng.chance(0.5)) {
    const flower = createCartoonMesh(
      cachedGeom('xique_flower', () => new THREE.SphereGeometry(0.085, 6, 5)),
      0xe86b7a,
      { thickness: 0.02 }
    );
    flower.position.set(0, 0.56, 0);
    g.add(flower);
  }

  mergeStaticChildren(g, { recursive: true });
  return g;
}

export function createDryShrub(biome) {
  const g = new THREE.Group();
  g.userData.sway = 0.04;
  const color = biome?.shrubColor ?? 0x7c8e35;
  g.add(createContactShadow(0.48, 0.42, 0.26));

  const offsets = [
    [0, 0.24, 0, 1.0],
    [-0.24, 0.18, 0.14, 0.72],
    [0.22, 0.18, -0.1, 0.78],
  ];
  for (const [x, y, z, s] of offsets) {
    const leaf = createCartoonMesh(
      cachedGeom('shrub_ball', () => new THREE.DodecahedronGeometry(0.28, 0)),
      color,
      { thickness: 0.04 }
    );
    leaf.position.set(x, y, z);
    leaf.scale.set(s * 1.15, s * 0.85, s);
    g.add(leaf);
  }
  mergeStaticChildren(g, { recursive: true });
  return g;
}

export function createRockCluster(biome, prng) {
  const g = new THREE.Group();
  const colors = biome?.rockColors ?? [0x9c8c78, 0x857563];
  g.add(createContactShadow(0.75, 0.58, 0.26));

  for (let i = 0; i < 3; i++) {
    const rock = createCartoonMesh(
      cachedGeom('rock_poly', () => new THREE.DodecahedronGeometry(0.38, 0)),
      colors[i % colors.length],
      { thickness: 0.045 }
    );
    const scale = i === 0 ? 1.15 : prng.range(0.65, 0.9);
    rock.scale.set(scale * 1.25, scale * 0.68, scale);
    rock.position.set(
      i === 0 ? 0 : prng.range(-0.55, 0.55),
      0.16 * scale,
      i === 0 ? 0 : prng.range(-0.35, 0.35)
    );
    rock.rotation.set(prng.range(0, 0.6), prng.range(0, Math.PI * 2), 0);
    g.add(rock);
  }
  mergeStaticChildren(g, { recursive: true });
  return g;
}

export function createCanyonMesa(biome, prng, isFortress = false) {
  const g = new THREE.Group();
  const baseColor = biome?.canyonColor ?? 0x9b6b42;
  const topColor = new THREE.Color(baseColor).offsetHSL(0, -0.02, 0.09).getHex();

  if (isFortress) {
    // Muralha / guarita rústica de pedra para Fortaleza do Sertão
    const wall = createCartoonMesh(
      cachedGeom('fort_block', () => new THREE.BoxGeometry(1.4, 1.35, 1.1)),
      baseColor,
      { thickness: 0.055 }
    );
    wall.position.y = 0.68;
    g.add(wall);

    for (const bx of [-0.45, 0, 0.45]) {
      const merlon = createCartoonMesh(
        cachedGeom('fort_merlon', () => new THREE.BoxGeometry(0.32, 0.28, 0.35)),
        topColor,
        { thickness: 0.035 }
      );
      merlon.position.set(bx, 1.48, 0.35);
      g.add(merlon);
    }
    mergeStaticChildren(g, { recursive: true });
    return g;
  }

  const h = prng.range(1.1, 2.05);
  const r = prng.range(0.75, 1.15);
  const body = createCartoonMesh(new THREE.CylinderGeometry(r * 0.68, r, h, 7), baseColor, {
    thickness: 0.06,
  });
  body.position.y = h / 2;
  g.add(body);

  const cap = createCartoonMesh(new THREE.CylinderGeometry(r * 0.62, r * 0.72, 0.26, 7), topColor, {
    thickness: 0.045,
  });
  cap.position.y = h + 0.1;
  g.add(cap);
  mergeStaticChildren(g, { recursive: true });
  return g;
}

export function createPauAPiqueFence(prng) {
  const g = new THREE.Group();
  for (const px of [-0.95, 0, 0.95]) {
    const post = createCartoonMesh(
      cachedGeom('fence_post', () => new THREE.CylinderGeometry(0.1, 0.12, 0.85, 7)),
      0x8a5430,
      { thickness: 0.038 }
    );
    post.position.set(px, 0.42, 0);
    post.rotation.z = prng ? prng.range(-0.07, 0.07) : 0;
    g.add(post);

    const rope = createCartoonMesh(
      cachedGeom('fence_rope', () => new THREE.TorusGeometry(0.13, 0.04, 5, 9)),
      0xdcc79c,
      { thickness: 0.02 }
    );
    rope.position.set(px, 0.6, 0);
    rope.rotation.x = Math.PI / 2;
    g.add(rope);
  }

  for (const ry of [0.32, 0.6]) {
    const rail = createCartoonMesh(
      cachedGeom('fence_rail', () => new THREE.CylinderGeometry(0.072, 0.072, 2.15, 7)),
      0x9b623b,
      { thickness: 0.032 }
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, ry, 0.02);
    g.add(rail);
  }
  mergeStaticChildren(g, { recursive: true });
  return g;
}

export function createSpawnPost() {
  const g = new THREE.Group();
  g.add(createContactShadow(0.5, 0.42, 0.3));

  const pole = createCartoonMesh(
    cachedGeom('spawn_pole', () => new THREE.CylinderGeometry(0.08, 0.1, 1.5, 7)),
    0x6e4124,
    { thickness: 0.035 }
  );
  pole.position.y = 0.75;
  g.add(pole);

  const sign = createCartoonMesh(
    cachedGeom('spawn_sign', () => new THREE.BoxGeometry(0.85, 0.34, 0.1)),
    0xc8432b,
    { thickness: 0.035 }
  );
  sign.position.set(0.28, 1.25, 0);
  g.add(sign);

  // Bandeirinha escura de alerta de cangaço
  const tip = createCartoonMesh(
    cachedGeom('spawn_tip', () => new THREE.ConeGeometry(0.16, 0.24, 6)),
    0xf4c44e,
    { thickness: 0.03 }
  );
  tip.position.y = 1.62;
  g.add(tip);

  mergeStaticChildren(g, { recursive: true });
  return g;
}

/**
 * Vila Sertaneja + Poço Artesiano (objetivo a proteger ao final da trilha).
 * Expõe controller simples para tremer/piscar quando a vila sofre dano.
 */
export function createVillageAndWell() {
  const group = new THREE.Group();
  group.name = 'village_and_well';

  // Piso de terra batida da pracinha da vila
  group.add(createContactShadow(2.1, 1.9, 0.22));

  // Casa de taipa principal
  const house = new THREE.Group();
  house.position.set(0.45, 0, -0.45);
  group.add(house);

  const walls = createCartoonMesh(
    cachedGeom('village_walls', () => new THREE.BoxGeometry(1.45, 1.05, 1.25)),
    0xf2dfbe,
    { thickness: 0.055 }
  );
  walls.position.y = 0.52;
  house.add(walls);

  const roof = createCartoonMesh(
    cachedGeom('village_roof', () => new THREE.ConeGeometry(1.18, 0.72, 4)),
    0xc6532e,
    { thickness: 0.055 }
  );
  roof.position.y = 1.38;
  roof.rotation.y = Math.PI / 4;
  house.add(roof);

  const door = createCartoonMesh(
    cachedGeom('village_door', () => new THREE.BoxGeometry(0.36, 0.56, 0.08)),
    0x6e4124,
    { thickness: 0.025 }
  );
  door.position.set(0, 0.28, 0.63);
  house.add(door);

  const win = createCartoonMesh(
    cachedGeom('village_win', () => new THREE.BoxGeometry(0.28, 0.26, 0.08)),
    0xffe082,
    { thickness: 0.02, emissive: 0xffb74d, emissiveIntensity: 0.45 }
  );
  win.position.set(-0.42, 0.62, 0.63);
  house.add(win);

  // Poço Artesiano em destaque na frente da vila
  const well = new THREE.Group();
  well.position.set(-0.58, 0, 0.58);
  group.add(well);

  const stoneRing = createCartoonMesh(
    cachedGeom('well_ring', () => new THREE.CylinderGeometry(0.5, 0.56, 0.56, 10)),
    0x9b9286,
    { thickness: 0.05 }
  );
  stoneRing.position.y = 0.28;
  well.add(stoneRing);

  const water = new THREE.Mesh(
    cachedGeom('well_water', () => new THREE.CircleGeometry(0.4, 12)),
    getToonMaterial(0x3ba6d6, { emissive: 0x1d6c94, emissiveIntensity: 0.35 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.52;
  well.add(water);

  // Postes e cobertura de madeira do poço
  for (const px of [-0.42, 0.42]) {
    const post = createCartoonMesh(
      cachedGeom('well_post', () => new THREE.CylinderGeometry(0.06, 0.065, 0.95, 6)),
      0x7c4825,
      { thickness: 0.025 }
    );
    post.position.set(px, 0.95, 0);
    well.add(post);
  }

  const canopy = createCartoonMesh(
    cachedGeom('well_canopy', () => new THREE.ConeGeometry(0.72, 0.44, 4)),
    0xb54b28,
    { thickness: 0.045 }
  );
  canopy.position.y = 1.56;
  canopy.rotation.y = Math.PI / 4;
  well.add(canopy);

  // Balde pendurado
  const bucket = createCartoonMesh(
    cachedGeom('well_bucket', () => new THREE.CylinderGeometry(0.11, 0.09, 0.18, 7)),
    0x6e4727,
    { thickness: 0.022 }
  );
  bucket.position.set(0, 0.92, 0);
  well.add(bucket);

  // Aves do sertão circulando a vila (vida ambiente, TASK-12.4)
  const birds = [];
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion) {
    for (let i = 0; i < 3; i++) {
      const bird = new THREE.Group();
      const wingGeom = cachedGeom('bird_wing', () => new THREE.ConeGeometry(0.09, 0.42, 4));
      const wingL = createCartoonMesh(wingGeom, 0x3a2c20, { thickness: 0.015 });
      const wingR = createCartoonMesh(wingGeom, 0x3a2c20, { thickness: 0.015 });
      wingL.rotation.z = Math.PI / 2.4;
      wingL.position.x = -0.2;
      wingR.rotation.z = -Math.PI / 2.4;
      wingR.position.x = 0.2;
      bird.add(wingL, wingR);
      bird.userData = {
        wingL,
        wingR,
        phase: i * 2.1,
        radius: 2.6 + i * 0.7,
        height: 3.1 + i * 0.45,
        speed: 0.32 + i * 0.07,
      };
      group.add(bird);
      birds.push(bird);
    }
  }

  let damageTimer = 0;
  let shimmerTime = 0;
  return {
    group,
    triggerDamageFlash() {
      damageTimer = 0.45;
    },
    update(dt) {
      shimmerTime += dt;
      for (const bird of birds) {
        const u = bird.userData;
        const ang = shimmerTime * u.speed + u.phase;
        bird.position.set(
          Math.cos(ang) * u.radius,
          u.height + Math.sin(shimmerTime * 1.7 + u.phase) * 0.18,
          Math.sin(ang) * u.radius
        );
        bird.rotation.y = -ang;
        const flap = Math.sin(shimmerTime * 9 + u.phase) * 0.55;
        u.wingL.rotation.z = Math.PI / 2.4 + flap;
        u.wingR.rotation.z = -Math.PI / 2.4 - flap;
      }
      // Brilho suave na água do poço artesiano
      water.position.y = 0.52 + Math.sin(shimmerTime * 3.2) * 0.015;
      if (damageTimer > 0) {
        damageTimer = Math.max(0, damageTimer - dt);
        const shake = Math.sin(damageTimer * 48) * 0.14 * (damageTimer / 0.45);
        house.position.x = 0.45 + shake;
        well.position.x = -0.58 - shake * 0.8;
      } else {
        house.position.x = 0.45;
        well.position.x = -0.58;
      }
    },
  };
}
