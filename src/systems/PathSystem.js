/**
 * Sistema de navegação ao longo das trilhas (simples ou bifurcadas)
 * com leitura de zonas especiais de terreno (lama e cascalho).
 */
export class PathSystem {
  constructor() {
    this.curves = [];
    this.lengths = [];
    this.terrainZones = [];
  }

  configure(curves, terrainZones = []) {
    this.curves = curves;
    this.lengths = curves.map((c) => Math.max(1, c.getLength()));
    this.terrainZones = terrainZones;
  }

  getRouteCount() {
    return this.curves.length;
  }

  getLength(routeIndex = 0) {
    return this.lengths[routeIndex] || this.lengths[0] || 1;
  }

  /**
   * Retorna posição 3D e direção tangente no progresso u em [0, 1].
   */
  sample(routeIndex, progress) {
    const curve = this.curves[routeIndex] || this.curves[0];
    const u = Math.max(0, Math.min(1, progress));
    const pos = curve.getPointAt(u);
    const ahead = curve.getPointAt(Math.min(1, u + 0.015));
    const yaw = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
    return { x: pos.x, z: pos.z, yaw };
  }

  /**
   * Verifica se o inimigo está sobre um trecho especial (mud ou gravel).
   */
  getTerrainZone(routeIndex, progress) {
    for (const z of this.terrainZones) {
      if ((z.routeIndex ?? 0) === routeIndex && progress >= z.tStart && progress <= z.tEnd) {
        return z.type;
      }
    }
    return null;
  }
}
