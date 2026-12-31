import * as THREE from 'three';
import { CARTOON_STYLE, PALETTE } from './Palette.js';

export const OUTLINE_SCALE = CARTOON_STYLE.outlineScale;

export const INK_COLOR = PALETTE.ink;

const _toonMatCache = new Map();
const _outlineMatCache = new Map();
let _gradientMap3 = null;
let _shadowTexture = null;
let _shadowGeom = null;
const _shadowMatCache = new Map();
const _auraGeomCache = new Map();
const _auraTextureCache = new Map();
const _outlineGeomCache = new Map();

/**
 * Cria textura de gradiente discreto (3 bandas) para MeshToonMaterial.
 * Garante sombreamento limpo em estilo cartoon / Kingdom Rush.
 */
export function getToonGradientMap() {
  if (_gradientMap3) return _gradientMap3;
  // 3 bandas chapadas: luz plana de desenho animado, cor saturada manda.
  const colors = new Uint8Array([175, 175, 175, 255, 228, 228, 228, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradientMap3 = tex;
  return tex;
}

/**
 * Retorna MeshToonMaterial com cache por cor/emissivo/textura.
 */
export function getToonMaterial(
  color,
  { emissive = 0x000000, emissiveIntensity = 0, map = null, vertexColors = false } = {}
) {
  const mapId = map ? map.uuid : 'none';
  const key = `${color}_${emissive}_${emissiveIntensity}_${mapId}_${vertexColors}`;
  if (_toonMatCache.has(key)) return _toonMatCache.get(key);
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getToonGradientMap(),
    emissive,
    emissiveIntensity,
    vertexColors,
  });
  // Shader toon leve do mockup: sombra tingida quente/fria, rim cartoon
  // e AO falso pela altura local. Um único programa compartilhado.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float vToonLocalY;\nvarying vec3 vToonViewNormal;\n' +
      shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vToonLocalY = position.y;')
        .replace(
          '#include <defaultnormal_vertex>',
          '#include <defaultnormal_vertex>\n vToonViewNormal = normalize(transformedNormal);'
        );
    shader.fragmentShader =
      'varying float vToonLocalY;\nvarying vec3 vToonViewNormal;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float toonRim = pow(1.0 - abs(normalize(vToonViewNormal).z), 3.0);
         float toonAo = mix(0.82, 1.0, smoothstep(-0.55, 0.75, vToonLocalY));
         outgoingLight *= toonAo;
         outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.08, 0.94, 0.82), 0.35);
         outgoingLight += vec3(1.0, 0.86, 0.58) * toonRim * 0.16;
         #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'lampiao-toon-mockup-v1';
  _toonMatCache.set(key, mat);
  return mat;
}

/**
 * Retorna MeshBasicMaterial BackSide para contornos em nanquim.
 */
export function getOutlineMaterial(color = INK_COLOR) {
  if (_outlineMatCache.has(color)) return _outlineMatCache.get(color);
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  _outlineMatCache.set(color, mat);
  return mat;
}

/**
 * Gera uma geometria inflada ao longo de normais suavizadas por posição
 * (welded-normal extrusion) para contornos cartoon contínuos sem fendas nas arestas.
 */
export function createOutlineGeometry(sourceGeometry, thickness = CARTOON_STYLE.outlineDefault) {
  const geom = sourceGeometry.clone();
  geom.computeVertexNormals();

  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const accum = new Map();

  // Soma normais de vértices coincidentes para evitar fendas em faces planas (cubos, cones)
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)}_${Math.round(pos.getY(i) * 1000)}_${Math.round(pos.getZ(i) * 1000)}`;
    let v = accum.get(key);
    if (!v) {
      v = [0, 0, 0];
      accum.set(key, v);
    }
    v[0] += norm.getX(i);
    v[1] += norm.getY(i);
    v[2] += norm.getZ(i);
  }

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)}_${Math.round(pos.getY(i) * 1000)}_${Math.round(pos.getZ(i) * 1000)}`;
    const v = accum.get(key);
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    pos.setXYZ(
      i,
      pos.getX(i) + (v[0] / len) * thickness,
      pos.getY(i) + (v[1] / len) * thickness,
      pos.getZ(i) + (v[2] / len) * thickness
    );
  }

  pos.needsUpdate = true;
  return geom;
}

/**
 * Adiciona contorno escuro estilo xilogravura/cartoon a uma Mesh como filho direto.
 */
export function addToonOutline(
  mesh,
  { thickness = CARTOON_STYLE.outlineDefault, color = INK_COLOR } = {}
) {
  // Contorno grosso estilo desenho: a espessura pedida é multiplicada
  // pelo token global, então bonecos, mobs e props engrossam juntos.
  const scaled = thickness * OUTLINE_SCALE;
  // Contorno em cache por geometria+espessura: dezenas de mobs iguais por
  // onda reaproveitam a mesma geometria inflada, sem vazar GPU por spawn.
  const cacheKey = `${mesh.geometry.uuid}_${scaled}`;
  if (!_outlineGeomCache.has(cacheKey)) {
    _outlineGeomCache.set(cacheKey, createOutlineGeometry(mesh.geometry, scaled));
  }
  const outlineGeom = _outlineGeomCache.get(cacheKey);
  const outlineMesh = new THREE.Mesh(outlineGeom, getOutlineMaterial(color));
  outlineMesh.name = `${mesh.name || 'mesh'}_outline`;
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  mesh.add(outlineMesh);
  return outlineMesh;
}

/**
 * Helper conveniente: cria Mesh cel-shaded já com sombra e contorno nanquim.
 */
export function createCartoonMesh(
  geometry,
  color,
  {
    thickness = CARTOON_STYLE.outlineDefault,
    outlineColor = INK_COLOR,
    castShadow = true,
    receiveShadow = true,
    emissive = 0x000000,
    emissiveIntensity = 0,
    map = null,
  } = {}
) {
  const mesh = new THREE.Mesh(
    geometry,
    getToonMaterial(color, { emissive, emissiveIntensity, map })
  );
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const silhouetteRadius = geometry.boundingSphere?.radius ?? 1;
  // Contorno só na silhueta: balas, teclas e miudezas não ganham casca.
  if (thickness > 0 && silhouetteRadius >= 0.16) {
    addToonOutline(mesh, { thickness, color: outlineColor });
  }
  return mesh;
}

/**
 * Detalhes miúdos (sinos, estrelas, balas da cartucheira) não projetam nem
 * recebem sombra: o visual fica, o custo de render no mobile não dispara
 * com dezenas de mobs e torres detalhadas na tela (issue #81).
 */
export function trimSmallMeshShadows(root, maxRadius = 0.14) {
  root.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    if (!child.geometry.boundingSphere) child.geometry.computeBoundingSphere();
    const radius = child.geometry.boundingSphere?.radius ?? 1;
    if (radius <= maxRadius) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
}

/**
 * Cria sombra de contato oval suave (blob shadow) no chão abaixo de personagens e props.
 */
export function createContactShadow(
  radiusX = 0.55,
  radiusZ = 0.45,
  opacity = CARTOON_STYLE.contactShadowOpacity
) {
  if (!_shadowTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(30, 16, 10, 0.92)');
    grad.addColorStop(0.65, 'rgba(30, 16, 10, 0.45)');
    grad.addColorStop(1, 'rgba(30, 16, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    _shadowTexture = new THREE.CanvasTexture(canvas);
    _shadowTexture.colorSpace = THREE.SRGBColorSpace;
  }

  // Geometria unitária e material por opacidade em cache: dezenas de
  // mobs por onda reaproveitam, sem alocar GPU a cada spawn (issue #95).
  if (!_shadowGeom) {
    _shadowGeom = new THREE.PlaneGeometry(2, 2);
    _shadowGeom.rotateX(-Math.PI / 2);
  }
  let mat = _shadowMatCache.get(opacity);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: _shadowTexture,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    _shadowMatCache.set(opacity, mat);
  }
  const shadow = new THREE.Mesh(_shadowGeom, mat);
  shadow.scale.set(radiusX, 1, radiusZ);
  shadow.position.y = 0.025;
  shadow.renderOrder = 1;
  return shadow;
}

/**
 * Cria aura luminosa colorida na base das torres (identificação instantânea por arquétipo).
 */
export function createTowerAura(hexColor, radius = 1.45) {
  const key = `${hexColor}`;
  let tex = _auraTextureCache.get(key);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const c = new THREE.Color(hexColor);
    const r = Math.round(c.r * 255);
    const g = Math.round(c.g * 255);
    const b = Math.round(c.b * 255);

    const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.85)`);
    grad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, 0.65)`);
    grad.addColorStop(0.82, `rgba(${r}, ${g}, ${b}, 0.28)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    _auraTextureCache.set(key, tex);
  }

  let geom = _auraGeomCache.get(radius);
  if (!geom) {
    geom = new THREE.PlaneGeometry(radius * 2, radius * 2);
    geom.rotateX(-Math.PI / 2);
    _auraGeomCache.set(radius, geom);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geom, mat);
  disc.position.y = 0.035;
  disc.renderOrder = 2;
  return disc;
}

function mergeGeometries(parts) {
  const names = ['position', 'normal', 'uv', 'color'];
  const merged = new THREE.BufferGeometry();
  for (const name of names) {
    const itemSize = parts[0].attributes[name]?.itemSize || (name === 'uv' ? 2 : 3);
    const total = parts.reduce((sum, part) => sum + part.attributes.position.count, 0);
    const array = new Float32Array(total * itemSize);
    let offset = 0;
    for (const part of parts) {
      const attr = part.attributes[name];
      if (attr) array.set(attr.array, offset);
      else if (name === 'color')
        array.fill(1, offset, offset + part.attributes.position.count * itemSize);
      offset += part.attributes.position.count * itemSize;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
  }
  merged.computeBoundingSphere();
  return merged;
}

function _geometryForMerge(geometry, matrix) {
  let geom = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!geom.attributes.uv) {
    const count = geom.attributes.position.count;
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const name of Object.keys(geom.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) geom.deleteAttribute(name);
  }
  geom.applyMatrix4(matrix);
  return geom;
}

/**
 * Junta peças estáticas diretas de um grupo por material, incluindo o
 * contorno de silhueta. Grupos animados e meshes marcados com
 * userData.noMerge ficam intactos. Reduz draw calls sem mudar a pose.
 */
export function mergeStaticChildren(group, { recursive = false } = {}) {
  if (!group?.children?.length) return 0;
  if (recursive) {
    for (const child of [...group.children]) {
      if (child.isGroup && !child.userData?.noMerge) {
        mergeStaticChildren(child, { recursive: true });
      }
    }
  }
  group.updateMatrixWorld(true);
  const buckets = new Map();
  const removable = [];
  for (const child of [...group.children]) {
    if (!child.isMesh || child.userData?.noMerge || child.material?.transparent) continue;
    const outline = child.children.find((c) => c.isMesh && c.name.endsWith('_outline'));
    if (child.children.some((c) => c !== outline)) continue;
    const bakeColor = child.material.isMeshToonMaterial && !child.material.map;
    const key = [
      bakeColor ? 'vertex-color' : child.material.uuid,
      outline?.material.uuid || 'none',
      child.castShadow,
      child.receiveShadow,
    ].join('_');
    if (!buckets.has(key)) buckets.set(key, { child, outline, parts: [], outlines: [], bakeColor });
    const bucket = buckets.get(key);
    child.updateMatrix();
    const part = _geometryForMerge(child.geometry, child.matrix);
    if (bakeColor) {
      const count = part.attributes.position.count;
      const colors = new Float32Array(count * 3);
      const c = child.material.color.clone();
      if (child.material.emissiveIntensity) {
        c.add(child.material.emissive.clone().multiplyScalar(child.material.emissiveIntensity));
      }
      for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    } else if (!part.attributes.color) {
      const count = part.attributes.position.count;
      const colors = new Float32Array(count * 3).fill(1);
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    bucket.parts.push(part);
    if (outline) {
      outline.updateMatrix();
      const matrix = new THREE.Matrix4().multiplyMatrices(child.matrix, outline.matrix);
      bucket.outlines.push(_geometryForMerge(outline.geometry, matrix));
    }
    removable.push(child);
  }
  let mergedCount = 0;
  for (const child of removable) group.remove(child);
  for (const bucket of buckets.values()) {
    const geometry = bucket.parts.length === 1 ? bucket.parts[0] : mergeGeometries(bucket.parts);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(
      geometry,
      bucket.bakeColor ? getToonMaterial(0xffffff, { vertexColors: true }) : bucket.child.material
    );
    mesh.name = 'merged_static';
    mesh.castShadow = bucket.child.castShadow;
    mesh.receiveShadow = bucket.child.receiveShadow;
    group.add(mesh);
    mergedCount += 1;
    if (bucket.outlines.length) {
      const outlineGeometry =
        bucket.outlines.length === 1 ? bucket.outlines[0] : mergeGeometries(bucket.outlines);
      if (outlineGeometry) {
        const outline = new THREE.Mesh(outlineGeometry, bucket.outline.material);
        outline.name = 'merged_static_outline';
        outline.castShadow = false;
        outline.receiveShadow = false;
        group.add(outline);
        mergedCount += 1;
      }
    }
  }
  return mergedCount;
}

export function countRenderMeshes(root) {
  let count = 0;
  root?.traverse?.((obj) => {
    if ((obj.isMesh || obj.isSprite || obj.isInstancedMesh) && obj.visible !== false) count += 1;
  });
  return count;
}
