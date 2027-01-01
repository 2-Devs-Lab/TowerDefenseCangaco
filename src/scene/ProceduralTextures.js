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

/** Estrada de lajes grandes de pedra, qualidade desenho (referência
 * Bloons TD sem copiar arte): pedras largas arredondadas com rejunte
 * escuro, luz no topo de cada laje e sombra embaixo. A textura repete
 * ao longo da fita (v) sem emenda visível e as bordas laterais são
 * escuras para casar com a fita de nanquim. */
export function getRoadTexture(outer = '#e6d3a3', inner = '#faf0d2') {
  void outer;
  void inner;
  return cachedTexture('road_flagstones_v4', 512, 512, (ctx, w, h) => {
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    // Rejunte: terra escura entre as lajes.
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(0, 0, w, h);

    const tones = ['#c9c2b2', '#bab09a', '#d3cab8', '#aca088', '#bfb49c'];
    const rows = 3;
    const rowH = h / rows;
    const drawStone = (x, y, sw, sh, tone) => {
      const r = Math.min(34, sh * 0.32);
      const inset = 7;
      // Corpo da laje com contorno em nanquim.
      ctx.beginPath();
      ctx.roundRect(x + inset, y + inset, sw - inset * 2, sh - inset * 2, r);
      ctx.fillStyle = tone;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#33200f';
      ctx.stroke();
      // Luz chapada no topo (desenho, não degradê realista).
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,252,238,0.38)';
      ctx.beginPath();
      ctx.ellipse(x + sw * 0.5, y + sh * 0.3, sw * 0.4, sh * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sombra quente embaixo da laje.
      ctx.fillStyle = 'rgba(122,84,40,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + sw * 0.5, y + sh * 0.92, sw * 0.46, sh * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pontinhos de pedra, poucos e discretos.
      ctx.fillStyle = 'rgba(120,90,55,0.25)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + 18 + rand() * (sw - 36), y + 16 + rand() * (sh - 32), 2.4 + rand() * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    for (let row = -1; row <= rows; row++) {
      const y = row * rowH;
      // Fileiras alternadas: 2 lajes largas ou 1 larga + 1 estreita,
      // como calçamento desenhado à mão.
      const pattern = ((row % 3) + 3) % 3;
      const cuts =
        pattern === 0 ? [0, 0.58, 1] : pattern === 1 ? [0, 0.3, 0.72, 1] : [0, 0.44, 0.82, 1];
      for (let c = 0; c < cuts.length - 1; c++) {
        const x = cuts[c] * w;
        const sw = (cuts[c + 1] - cuts[c]) * w;
        drawStone(x, y, sw, rowH, tones[Math.floor(rand() * tones.length)]);
      }
    }

    // Bordas laterais escuras: a estrada termina em nanquim contínuo.
    for (const x of [0, w - 16]) {
      ctx.fillStyle = '#33200f';
      ctx.fillRect(x, 0, 16, h);
    }
    ctx.fillStyle = 'rgba(255,244,214,0.35)';
    ctx.fillRect(16, 0, 5, h);
    ctx.fillRect(w - 21, 0, 5, h);
  });
}
