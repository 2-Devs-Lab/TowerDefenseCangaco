/**
 * Utilitários matemáticos e projeção 3D -> 2D para HUD flutuante.
 */

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, value) {
  if (a === b) return 0;
  return clamp((value - a) / (b - a), 0, 1);
}

export function smoothstep(edge0, edge1, x) {
  const t = invLerp(edge0, edge1, x);
  return t * t * (3 - 2 * t);
}

/**
 * Amortecimento exponencial independente de framerate.
 */
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

/**
 * Interpolação de ângulo pelo menor arco (radianos).
 */
export function lerpAngle(current, target, t) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

/**
 * Projeta um ponto 3D (THREE.Vector3) para coordenadas de tela (px) do canvas.
 * @param {import('three').Vector3} worldPos
 * @param {import('three').Camera} camera
 * @param {number} viewportWidth
 * @param {number} viewportHeight
 * @returns {{ x: number, y: number, visible: boolean }}
 */
export function projectWorldToScreen(worldPos, camera, viewportWidth, viewportHeight) {
  const projected = worldPos.clone().project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * viewportWidth,
    y: (-projected.y * 0.5 + 0.5) * viewportHeight,
    visible: projected.z >= -1 && projected.z <= 1,
  };
}
