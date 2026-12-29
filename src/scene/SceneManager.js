import * as THREE from 'three';
import { PALETTE } from './Palette.js';

/**
 * Gerenciador da cena 3D (WebGLRenderer, iluminação quente do sertão, sombras e atmosfera).
 */
export class SceneManager {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();

    // Atmosfera quente de sertão com poeira leve
    this.scene.background = new THREE.Color(PALETTE.skyWarm);
    this.scene.fog = new THREE.FogExp2(PALETTE.fogWarm, 0.0055);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Sem tone mapping pesado para preservar cores vibrantes do estilo cartoon/cel-shaded
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this._setupLights();
    this._onResizeBound = () => this.resize();
    window.addEventListener('resize', this._onResizeBound);
    this.resize();
  }

  _setupLights() {
    // Luz hemisférica: céu quente claro + rebote terroso ocre
    // Luz plana de desenho: hemisfério forte, sol suave, cor saturada.
    this.hemiLight = new THREE.HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.35);
    this.hemiLight.position.set(0, 25, 0);
    this.scene.add(this.hemiLight);

    // Sol forte do sertão com sombras marcadas
    this.sunLight = new THREE.DirectionalLight(PALETTE.sun, 1.0);
    this.sunLight.position.set(16, 26, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    const frustum = 18;
    this.sunLight.shadow.camera.left = -frustum;
    this.sunLight.shadow.camera.right = frustum;
    this.sunLight.shadow.camera.top = frustum;
    this.sunLight.shadow.camera.bottom = -frustum;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.05;
    this.sunLight.shadow.radius = 4;
    this.scene.add(this.sunLight);

    // Luz de contorno sutil para destacar silhuetas
    this.rimLight = new THREE.DirectionalLight(PALETTE.gold, 0.16);
    this.rimLight.position.set(-14, 12, -14);
    this.scene.add(this.rimLight);
  }

  /**
   * Permite atualizar clima/atmosfera ao trocar de bioma (EPIC-02).
   */
  applyAtmosphere({
    background,
    fogColor,
    fogDensity,
    sunColor,
    sunIntensity,
    hemiSky,
    hemiGround,
  }) {
    if (background !== undefined) this.scene.background.set(background);
    if (fogColor !== undefined) this.scene.fog.color.set(fogColor);
    if (fogDensity !== undefined) this.scene.fog.density = fogDensity;
    if (sunColor !== undefined) this.sunLight.color.set(sunColor);
    // Sol do bioma entra suavizado: desenho chapado não pede contraste duro.
    if (sunIntensity !== undefined) this.sunLight.intensity = sunIntensity * 0.78;
    if (hemiSky !== undefined) this.hemiLight.color.set(hemiSky);
    if (hemiGround !== undefined) this.hemiLight.groundColor.set(hemiGround);
  }

  /**
   * Aplica um preset de qualidade adaptativa (issue #95): resolução,
   * sombra projetada e mapa de sombra. A sombra redonda de contato dos
   * bonecos é separada e continua sempre (é o que ancora no chão).
   */
  setQuality(preset) {
    if (!preset) return;
    this.qualityPreset = preset;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    if (this.renderer.getPixelRatio() !== dpr) {
      this.renderer.setPixelRatio(dpr);
      this.resize();
    }
    const shadowsOn = Boolean(preset.shadows);
    if (this.renderer.shadowMap.enabled !== shadowsOn) {
      this.renderer.shadowMap.enabled = shadowsOn;
      // Trocar shadowMap em runtime exige recompilar materiais.
      this.scene.traverse((obj) => {
        if (obj.material) obj.material.needsUpdate = true;
      });
    }
    this.sunLight.castShadow = shadowsOn;
    if (shadowsOn && this.sunLight.shadow.mapSize.x !== preset.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  /** Draw calls do último frame (medição p/ qualidade adaptativa). */
  get drawCalls() {
    return this.renderer.info?.render?.calls ?? 0;
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    if (this._onResizeCallback) {
      this._onResizeCallback(width, height);
    }
  }

  onResize(callback) {
    this._onResizeCallback = callback;
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    callback(width, height);
  }

  render(camera) {
    this.renderer.render(this.scene, camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    this.renderer.dispose();
  }
}
