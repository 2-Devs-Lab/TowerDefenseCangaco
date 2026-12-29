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
  { emissive = 0x000000, emissiveIntensity = 0, map = null } = {}
) {
  const mapId = map ? map.uuid : 'none';
  const key = `${color}_${emissive}_${emissiveIntensity}_${mapId}`;
  if (_toonMatCache.has(key)) return _toonMatCache.get(key);
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getToonGradientMap(),
    emissive,
    emissiveIntensity,
  });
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
  if (thickness > 0) {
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
