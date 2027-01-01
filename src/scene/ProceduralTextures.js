import * as THREE from 'three';

/**
 * Fábrica de texturas estilizadas pintadas à mão via Canvas 2D (TASK-12.1).
 * Todas as texturas são cacheadas para manter 60 FPS com visual artesanal estilo Kingdom Rush.
 */
const _texCache = new Map();

function cachedTexture(key, width, height, drawFn) {
  if (_texCache.has(key)) return _texCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _texCache.set(key, tex);
  return tex;
}

/**
 * Alvenaria de pedra chanfrada com rejunte escuro de nanquim e brilhos sutis.
 */
export function getStoneMasonryTexture(baseHex = '#a69680') {
  return cachedTexture(`stone_${baseHex}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    const rows = 5;
    const cols = 4;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;

        // Variação tonal sutil por bloco de pedra
        const shade = ((r * 7 + c * 13) % 5) - 2;
        ctx.fillStyle =
          shade > 0
            ? 'rgba(255,245,220,0.12)'
            : shade < 0
              ? 'rgba(30,18,12,0.14)'
              : 'rgba(0,0,0,0)';
        ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);

        // Chanfro superior iluminado
        ctx.fillStyle = 'rgba(255,248,230,0.22)';
        ctx.fillRect(x + 4, y + 4, cw - 8, 5);

        // Sombra inferior
        ctx.fillStyle = 'rgba(32,18,12,0.22)';
        ctx.fillRect(x + 4, y + rh - 8, cw - 8, 4);

        // Rejunte em nanquim
        ctx.strokeStyle = '#291911';
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
  });
}

/**
 * Tábuas rústicas de madeira com veios e pregos de ferro.
 */
export function getWoodPlanksTexture(baseHex = '#8c5630') {
  return cachedTexture(`wood_${baseHex}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    const planks = 4;
    const pw = w / planks;
    for (let i = 0; i < planks; i++) {
      const x = i * pw;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,230,190,0.08)' : 'rgba(28,14,8,0.1)';
      ctx.fillRect(x, 0, pw, h);

      // Veios sutis
      ctx.strokeStyle = 'rgba(42,22,12,0.28)';
      ctx.lineWidth = 2;
      for (let v = 0; v < 4; v++) {
        ctx.beginPath();
        const vx = x + 10 + v * 14;
        ctx.moveTo(vx, 0);
        ctx.bezierCurveTo(vx + 5, h * 0.35, vx - 5, h * 0.7, vx, h);
        ctx.stroke();
      }

      // Divisória em nanquim
      ctx.strokeStyle = '#24150e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      // Pregos
      ctx.fillStyle = '#362d2a';
      for (const py of [28, h - 28]) {
        ctx.beginPath();
        ctx.arc(x + pw * 0.5, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/**
 * Couro costurado de gibão sertanejo com tachinhas metálicas.
 */
export function getLeatherTexture(baseHex = '#7c4a28') {
  return cachedTexture(`leather_${baseHex}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Costura central + reforço
    ctx.strokeStyle = '#3d2212';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.beginPath();
    ctx.moveTo(w / 2, 10);
    ctx.lineTo(w / 2, h - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Botões de latão
    ctx.fillStyle = '#d9a441';
    for (const y of [32, 64, 96]) {
      ctx.beginPath();
      ctx.arc(w / 2 + 12, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * Rosto chibi expressivo pintado para cada arquétipo de cangaceiro / defensor.
 * Mapeado em SphereGeometry com o rosto centrado em u=0.25 (frente +Z na orientação padrão).
 */
export function getFaceTexture(variant = 'cabra') {
  return cachedTexture(`face_${variant}`, 256, 128, (ctx, w, h) => {
    const skins = {
      cabra: '#e7b387',
      coiteiro: '#eab990',
      rifle: '#dfa97c',
      chefe_bando: '#d99e70',
      chefe_regiao: '#cf9264',
      volante: '#f0c298',
    };
    const skin = skins[variant] || skins.cabra;

    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, w, h);

    // Sombra suave na parte inferior da cabeça
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,245,225,0.18)');
    grad.addColorStop(0.65, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(70,35,18,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Centro do rosto voltado para +Z (em SphereGeometry padrão, u=0.25 -> x = 64)
    const cx = w * 0.25;
    const cy = h * 0.52;

    // Bochechas quentes
    ctx.fillStyle = 'rgba(205, 86, 60, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx - 22, cy + 8, 9, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 22, cy + 8, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Olhos expressivos estilo cartoon
    for (const side of [-1, 1]) {
      const ex = cx + side * 14;
      const ey = cy - 4;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#241610';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 9.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupila + brilho
      ctx.fillStyle = variant === 'chefe_regiao' ? '#a81818' : '#241610';
      ctx.beginPath();
      ctx.arc(ex + side * 1, ey + 1, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 1.5, ey - 2.5, 2, 0, Math.PI * 2);
      ctx.fill();

      // Sobrancelha determinada / brava
      ctx.strokeStyle = '#2a1810';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (variant === 'volante') {
        ctx.moveTo(ex - 8, ey - 12);
        ctx.lineTo(ex + 8, ey - 10);
      } else {
        ctx.moveTo(ex - side * 9, ey - 10);
        ctx.lineTo(ex + side * 9, ey - 15);
      }
      ctx.stroke();
    }

    // Lenço no rosto para Coiteiro/Rifle ou Bigode cangaceiro para Cabra/Chefes/Volante
    if (variant === 'coiteiro') {
      ctx.fillStyle = '#2a8fa8';
      ctx.strokeStyle = '#241610';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 32, cy + 6);
      ctx.quadraticCurveTo(cx, cy + 2, cx + 32, cy + 6);
      ctx.lineTo(cx + 24, cy + 28);
      ctx.lineTo(cx, cy + 34);
      ctx.lineTo(cx - 24, cy + 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Bigode estilizado
      ctx.fillStyle = variant === 'chefe_regiao' ? '#1f1410' : '#3d2416';
      ctx.beginPath();
      ctx.moveTo(cx, cy + 10);
      ctx.quadraticCurveTo(cx - 12, cy + 6, cx - 20, cy + 15);
      ctx.quadraticCurveTo(cx - 10, cy + 18, cx, cy + 14);
      ctx.quadraticCurveTo(cx + 10, cy + 18, cx + 20, cy + 15);
      ctx.quadraticCurveTo(cx + 12, cy + 6, cx, cy + 10);
      ctx.fill();

      // Boca / sorriso feroz nos chefes
      if (variant === 'chefe_bando' || variant === 'chefe_regiao') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#241610';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - 10, cy + 16, 20, 7, 3);
        ctx.fill();
        ctx.stroke();
      }
    }
  });
}

/** Atlas procedural 256: rosto maior, gibão xadrez/couro e palha. */
export function getCharacterAtlasTexture(variant = 'volante', coatHex = '#b06a28') {
  return cachedTexture(`character_atlas_${variant}_${coatHex}`, 256, 256, (ctx, w, h) => {
    // Quadrante superior: rosto (também usado via getFaceTexture ampliado).
    ctx.fillStyle = coatHex;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = x % 64 ? 'rgba(255,240,200,0.16)' : 'rgba(40,20,8,0.16)';
      ctx.fillRect(x, 128, 16, 128);
    }
    for (let y = 128; y < h; y += 32) {
      ctx.fillStyle = y % 64 ? 'rgba(255,240,200,0.12)' : 'rgba(40,20,8,0.14)';
      ctx.fillRect(0, y, w, 14);
    }
    ctx.strokeStyle = 'rgba(36,17,5,0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(14, 142, w - 28, h - 156);
    ctx.setLineDash([]);
    ctx.fillStyle = '#f7cf47';
    for (const y of [164, 196, 228]) {
      ctx.beginPath();
      ctx.arc(w / 2, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Palha/couro no topo para chapéus que usam o atlas.
    ctx.fillStyle = 'rgba(255,226,150,0.35)';
    for (let x = -40; x < w + 40; x += 18) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.rotate(0.5);
      ctx.fillRect(0, -30, 7, 180);
      ctx.restore();
    }
  });
}

/** Textura repetível da estrada em geometria: sulcos, pedras e pegadas. */
export function getRoadTexture(outer = '#e6d3a3', inner = '#faf0d2') {
  return cachedTexture(`road_ribbon_v2_${outer}_${inner}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#3a2110');
    grad.addColorStop(0.055, '#3a2110');
    grad.addColorStop(0.1, outer);
    grad.addColorStop(0.5, inner);
    grad.addColorStop(0.9, outer);
    grad.addColorStop(0.945, '#3a2110');
    grad.addColorStop(1, '#3a2110');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Sulcos de roda ao longo do comprimento (eixo V da fita).
    for (const x of [w * 0.27, w * 0.73]) {
      ctx.strokeStyle = 'rgba(91,58,28,0.78)';
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x - 7, h * 0.3, x + 7, h * 0.65, x, h + 10);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,232,0.75)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + 8, -10);
      ctx.lineTo(x + 8, h + 10);
      ctx.stroke();
    }
    // Lajes/pedras com contorno, determinísticas para repetir sem costura feia.
    let seed = 17;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 54; i++) {
      const x = 18 + rand() * (w - 36);
      const y = rand() * h;
      const rx = 12 + rand() * 20;
      const ry = 8 + rand() * 12;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(205,184,142,0.92)' : 'rgba(255,248,226,0.95)';
      ctx.strokeStyle = 'rgba(58,33,16,0.82)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Pegadas alternadas no centro.
    ctx.fillStyle = 'rgba(91,58,28,0.72)';
    for (let i = 0; i < 6; i++) {
      const x = w / 2 + (i % 2 ? 17 : -17);
      const y = 18 + i * 42;
      ctx.beginPath();
      ctx.ellipse(x, y, 9, 15, i % 2 ? 0.18 : -0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
