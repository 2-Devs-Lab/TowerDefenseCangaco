import * as THREE from 'three';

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
    this.scene.background = new THREE.Color(0xcfa05a);
    this.scene.fog = new THREE.FogExp2(0xd8ae6d, 0.0085);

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
    this.hemiLight = new THREE.HemisphereLight(0xfff4d6, 0x9b6b3a, 0.95);
    this.hemiLight.position.set(0, 25, 0);
    this.scene.add(this.hemiLight);

    // Sol forte do sertão com sombras marcadas
    this.sunLight = new THREE.DirectionalLight(0xfff1cf, 1.35);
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
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    // Luz de contorno sutil para destacar silhuetas
    this.rimLight = new THREE.DirectionalLight(0xffcf87, 0.35);
    this.rimLight.position.set(-14, 12, -14);
    this.scene.add(this.rimLight);
  }

  /**
   * Permite atualizar clima/atmosfera ao trocar de bioma (EPIC-02).
   */
  applyAtmosphere({ background, fogColor, fogDensity, sunColor, sunIntensity, hemiSky, hemiGround }) {
    if (background !== undefined) this.scene.background.set(background);
    if (fogColor !== undefined) this.scene.fog.color.set(fogColor);
    if (fogDensity !== undefined) this.scene.fog.density = fogDensity;
    if (sunColor !== undefined) this.sunLight.color.set(sunColor);
    if (sunIntensity !== undefined) this.sunLight.intensity = sunIntensity;
    if (hemiSky !== undefined) this.hemiLight.color.set(hemiSky);
    if (hemiGround !== undefined) this.hemiLight.groundColor.set(hemiGround);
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
