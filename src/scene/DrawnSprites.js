import * as THREE from 'three';

/**
 * Bonecos desenhados 2D (visual aprovado pelo Ramon): sprites cartoon
 * pintados em canvas no código, sem asset pesado. Cada variante gera um
 * atlas 4x2 (idle0/idle1/tiro/marcha0/marcha1/morte/dano/idle) uma única
 * vez e todas as cópias compartilham a textura: 1 plano por boneco.
 */
export const DRAWN_FRAME_NAMES = Object.freeze([
  'idle0',
  'idle1',
  'shoot',
  'walk0',
  'walk1',
  'death',
  'hit',
  'idle2',
]);
const FRAME_SIZE = 256;
const OUTLINE = '#2b1608';
const _atlasCache = new Map();
const _planeGeom = new THREE.PlaneGeometry(1, 1);

const TOWER_LOOKS = {
  volante: { coat: '#77743a', coatDark: '#55552a', hat: '#1d2f5e', band: '#e8b23a', scarf: '#f2c14e', pants: '#6e4a26', weapon: 'rifle' },
  bacamarte: { coat: '#77743a', coatDark: '#55552a', hat: '#1d2f5e', band: '#ff6229', scarf: '#ff8a3d', pants: '#5e4022', weapon: 'blunderbuss' },
  lacador: { coat: '#7d7a3c', coatDark: '#5a572c', hat: '#1d2f5e', band: '#35c4b5', scarf: '#35c4b5', pants: '#7d5c2e', weapon: 'lasso' },
  canhao: { coat: '#77743a', coatDark: '#55552a', hat: '#1d2f5e', band: '#9b30f0', scarf: '#b388ff', pants: '#5a4632', weapon: 'cannon' },
  luneta: { coat: '#4a6e8a', coatDark: '#35526a', hat: '#1d2f5e', band: '#6ec6ff', scarf: '#6ec6ff', pants: '#2e4e6e', weapon: 'scope' },
  cisterna: { coat: '#e8dcc0', coatDark: '#c9b892', hat: '#3a2c5e', band: '#ffd54f', scarf: '#ffd54f', pants: '#8a7a5c', weapon: 'staff', robe: true, beard: true },
  arrependido: { coat: '#77743a', coatDark: '#55552a', hat: '#1d2f5e', band: '#ff5252', scarf: '#ff5252', pants: '#4a3826', weapon: 'revolvers' },
  sanfoneiro: { coat: '#77743a', coatDark: '#55552a', hat: '#1d2f5e', band: '#ff4f9a', scarf: '#ff4f9a', pants: '#5a4632', weapon: 'accordion' },
  curandeira: { coat: '#4a8a4a', coatDark: '#356636', hat: '#1d3a5e', band: '#7ee787', scarf: '#7ee787', pants: '#6e5638', weapon: 'herbs', female: true, robe: true },
  lampiao: { coat: '#2e6e4a', coatDark: '#1e4f34', hat: '#14264e', band: '#ffd54f', scarf: '#ffd54f', pants: '#2e4a2e', weapon: 'lampiao', heroTrim: true },
};
/**
 * Heróis no mesmo padrão desenhado dos 10 personagens aprovados, mas cada
 * um com paleta e assinatura próprias para ser reconhecido de longe:
 * Zé do Rifle laranja com medalha, Maria Bonita rosa de tranças e flor,
 * Corisco Bravo vermelho com raios, Dadá da Serra verde de tranças
 * brancas e rosário, Volta Seca azul com pena de gavião e alvo, e
 * Lampião Lendário dourado com coroa, capa e lampião ainda maior.
 */
const HERO_LOOKS = {
  ze_do_rifle: {
    coat: '#9a5a1e', coatDark: '#6e3f12', hat: '#3a2410', band: '#ff8a3d',
    scarf: '#ff8a3d', pants: '#4a2c12', heroId: 'ze_do_rifle', accent: '#ff8a3d',
  },
  maria_bonita: {
    coat: '#a82a4e', coatDark: '#7d1c38', hat: '#3a1024', band: '#ff6fa5',
    scarf: '#ff6fa5', pants: '#5e2440', female: true, robe: true,
    heroId: 'maria_bonita', accent: '#ff6fa5',
  },
  corisco: {
    coat: '#a82a1e', coatDark: '#701a12', hat: '#2a1008', band: '#ffd54f',
    scarf: '#ff6229', pants: '#4a160e', heroId: 'corisco', accent: '#ffd54f',
  },
  dada: {
    coat: '#2e6e4a', coatDark: '#1e4f34', hat: '#173a2a', band: '#f2e3c2',
    scarf: '#7ee787', pants: '#3d5c2e', female: true, robe: true,
    hair: '#e8e0d0', hairDark: '#c9bda6', heroId: 'dada', accent: '#7ee787',
  },
  volta_seca: {
    coat: '#244a7a', coatDark: '#17365c', hat: '#10243e', band: '#6ec6ff',
    scarf: '#6ec6ff', pants: '#162e4a', heroId: 'volta_seca', accent: '#6ec6ff',
  },
  lampiao_lendario: {
    coat: '#1e5c3e', coatDark: '#123d29', hat: '#0e1e3e', band: '#ffd54f',
    scarf: '#ffd54f', pants: '#1e3a26', heroId: 'lampiao_lendario', accent: '#ffd54f',
  },
};
/**
 * Inimigos com identidade oposta à do bando (pedido do Ramon: estavam
 * iguais aos personagens): nada de chapéu azul-marinho com estrela nem
 * gibão verde-oliva. Roupas escuras/vermelhas, chapéu marrom/preto de
 * aba larga e rasgado, máscara/bandana, manto rasgado e armas próprias.
 */
const ENEMY_LOOKS = {
  cabra: { coat: '#4a2a1a', coatDark: '#2e1a10', hat: '#241408', band: '#a82a1e', scarf: '#7a1c14', pants: '#2a1c14', weapon: 'machete', enemyId: 'cabra', accent: '#ff5252' },
  coiteiro: { coat: '#33231f', coatDark: '#1f1512', hat: '#17100c', band: '#8e1f1f', scarf: '#5e1420', pants: '#241a16', weapon: 'garrucha', mask: true, enemyId: 'coiteiro', accent: '#ff5252' },
  rifle: { coat: '#3a2430', coatDark: '#241620', hat: '#1c1216', band: '#8e1f1f', scarf: '#6e1423', pants: '#2a1a22', weapon: 'espingarda', enemyId: 'rifle', accent: '#ff5252' },
  couraceiro: { coat: '#3d3833', coatDark: '#272320', hat: '#241d18', band: '#7a1c14', scarf: '#5e1420', pants: '#2a2622', weapon: 'shield', armor: true, enemyId: 'couraceiro', accent: '#ff8a80' },
  corredor_polvora: { coat: '#5e2418', coatDark: '#3d160e', hat: '#2a1408', band: '#d93a2b', scarf: '#a82a1e', pants: '#3a1c12', weapon: 'dynamite', enemyId: 'corredor_polvora', accent: '#ff6229' },
  meizinheiro: { coat: '#2e2620', coatDark: '#1c1712', hat: '#1c1512', band: '#6e1423', scarf: '#4a0f1c', pants: '#241e18', weapon: 'herbs', beard: true, robe: true, enemyId: 'meizinheiro', accent: '#b388ff' },
  chefe_bando: { coat: '#6e1423', coatDark: '#470d18', hat: '#17100c', band: '#c62828', scarf: '#8e1f1f', pants: '#33121a', weapon: 'espingarda', cape: '#2a0a12', boss: true, enemyId: 'chefe_bando', accent: '#ff5252' },
  chefe_regiao: { coat: '#2a0f1e', coatDark: '#180812', hat: '#120a10', band: '#a82a1e', scarf: '#7a1c14', pants: '#1e0c16', weapon: 'machado', cape: '#12060e', boss: true, beard: true, enemyId: 'chefe_regiao', accent: '#ff5252' },
  carro_boi: { coat: '#3a2418', coatDark: '#26170f', hat: '#241408', band: '#a82a1e', scarf: '#7a1c14', pants: '#2a1c14', weapon: 'cart', enemyId: 'carro_boi', accent: '#ff5252' },
};

function hexCss(value, fallback) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
  return fallback;
}

function shape(ctx, fill, draw, lineWidth = 7) {
  ctx.beginPath();
  draw();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width + 9;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function star(ctx, cx, cy, r, fill = '#f7cf47') {
  shape(ctx, fill, () => {
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r * 0.45 : r;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }, 3.5);
}

function drawWeapon(ctx, look, pose) {
  const kick = pose === 'shoot' ? -10 : 0;
  const w = look.weapon;
  ctx.save();
  ctx.translate(kick, pose === 'shoot' ? -3 : 0);
  if (w === 'rifle' || w === 'scope' || w === 'lampiao') {
    // Coronha + cano longo diagonal para a direita, fora do corpo.
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(118, 176);
      ctx.lineTo(176, 132);
      ctx.lineTo(190, 144);
      ctx.lineTo(142, 190);
      ctx.lineTo(122, 192);
      ctx.closePath();
    }, 6);
    limb(ctx, 168, 140, 238, 82, 11, '#333a42');
    limb(ctx, 232, 86, 246, 74, 7, '#59636e');
    if (w === 'scope') {
      shape(ctx, '#22262c', () => ctx.ellipse(196, 112, 17, 8, -0.7, 0, Math.PI * 2), 4);
      ctx.fillStyle = '#9be7ff';
      ctx.beginPath();
      ctx.arc(208, 104, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (w === 'lampiao') {
      // Lampião aceso na mão esquerda.
      limb(ctx, 92, 150, 62, 176, 8, '#3a2c18');
      shape(ctx, '#f7cf47', () => {
        ctx.moveTo(48, 176);
        ctx.lineTo(78, 176);
        ctx.lineTo(72, 214);
        ctx.lineTo(54, 214);
        ctx.closePath();
      }, 5);
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.ellipse(63, 195, 8, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (w === 'blunderbuss') {
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(116, 182);
      ctx.lineTo(172, 140);
      ctx.lineTo(188, 154);
      ctx.lineTo(140, 196);
      ctx.closePath();
    }, 6);
    limb(ctx, 174, 146, 222, 104, 15, '#333a42');
    shape(ctx, '#59636e', () => {
      ctx.moveTo(214, 92);
      ctx.lineTo(248, 78);
      ctx.lineTo(252, 112);
      ctx.lineTo(222, 120);
      ctx.closePath();
    }, 6);
  } else if (w === 'lasso') {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.ellipse(196, 84, 42, 30, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#d9b878';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(196, 84, 42, 30, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    limb(ctx, 168, 108, 150, 150, 6, '#d9b878');
    // Peixeira na outra mão.
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(66, 178);
      ctx.lineTo(34, 206);
      ctx.lineTo(48, 216);
      ctx.lineTo(80, 190);
      ctx.closePath();
    }, 5);
  } else if (w === 'cannon') {
    // Canhão grande ao lado, roda e boca para a direita.
    shape(ctx, '#333a42', () => {
      ctx.moveTo(128, 150);
      ctx.lineTo(238, 118);
      ctx.lineTo(244, 146);
      ctx.lineTo(140, 178);
      ctx.closePath();
    }, 7);
    shape(ctx, '#59636e', () => ctx.ellipse(242, 132, 13, 17, 0.25, 0, Math.PI * 2), 6);
    shape(ctx, '#7a4a22', () => ctx.arc(168, 202, 34, 0, Math.PI * 2), 7);
    ctx.strokeStyle = '#4a2c12';
    ctx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4 + 0.4;
      ctx.beginPath();
      ctx.moveTo(168 - Math.cos(a) * 28, 202 - Math.sin(a) * 28);
      ctx.lineTo(168 + Math.cos(a) * 28, 202 + Math.sin(a) * 28);
      ctx.stroke();
    }
    ctx.fillStyle = '#f7cf47';
    ctx.beginPath();
    ctx.arc(168, 202, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (w === 'staff') {
    limb(ctx, 196, 218, 214, 78, 10, '#7a4a22');
    shape(ctx, '#6ec6ff', () => {
      ctx.moveTo(214, 44);
      ctx.quadraticCurveTo(236, 76, 214, 92);
      ctx.quadraticCurveTo(192, 76, 214, 44);
    }, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(206, 68, 5, 9, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (w === 'revolvers') {
    for (const [x, y, flip] of [[66, 168, -1], [196, 138, 1]]) {
      limb(ctx, x, y, x + flip * 42, y - 24, 10, '#333a42');
      shape(ctx, '#7a4a22', () => {
        ctx.moveTo(x - 6, y - 4);
        ctx.lineTo(x + 10, y + 2);
        ctx.lineTo(x + 4, y + 24);
        ctx.lineTo(x - 10, y + 16);
        ctx.closePath();
      }, 5);
      ctx.fillStyle = '#59636e';
      ctx.beginPath();
      ctx.arc(x + flip * 12, y - 8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  } else if (w === 'accordion') {
    const squeeze = pose === 'shoot' ? 8 : 0;
    shape(ctx, '#b02a3a', () => ctx.rect(82, 140, 34, 66), 6);
    shape(ctx, '#b02a3a', () => ctx.rect(150 - squeeze, 140, 34, 66), 6);
    for (let i = 0; i < 4; i++) {
      shape(ctx, i % 2 ? '#f2e3c2' : '#d9c49a', () =>
        ctx.rect(116 + i * 9 - squeeze * (i / 4), 146, 9, 54), 3);
    }
    ctx.fillStyle = '#fff8e6';
    for (let i = 0; i < 5; i++) ctx.fillRect(156 - squeeze, 148 + i * 11, 22, 6);
    ctx.fillStyle = '#ffd54f';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('♪', 196, 104);
    ctx.fillText('♫', 58, 92);
  } else if (w === 'herbs') {
    for (let i = -2; i <= 2; i++) {
      shape(ctx, i % 2 ? '#35c45e' : '#1e9e4a', () => {
        ctx.moveTo(196, 168);
        ctx.quadraticCurveTo(196 + i * 16, 118, 204 + i * 20, 92 + Math.abs(i) * 8);
        ctx.quadraticCurveTo(214 + i * 14, 132, 206, 168);
        ctx.closePath();
      }, 4);
    }
    limb(ctx, 196, 168, 188, 196, 7, '#7a4a22');
    if (look.female) {
      ctx.fillStyle = '#ff6fa5';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('♥', 58, 120);
    }
  } else if (w === 'machete') {
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(188, 150);
      ctx.quadraticCurveTo(238, 104, 248, 66);
      ctx.quadraticCurveTo(218, 92, 176, 132);
      ctx.closePath();
    }, 6);
    limb(ctx, 178, 140, 162, 164, 10, '#7a4a22');
  } else if (w === 'shield') {
    shape(ctx, '#8a97a5', () => {
      ctx.moveTo(168, 112);
      ctx.lineTo(224, 126);
      ctx.lineTo(218, 196);
      ctx.quadraticCurveTo(196, 222, 172, 196);
      ctx.closePath();
    }, 7);
    star(ctx, 196, 160, 17, '#d9e6f2');
    limb(ctx, 76, 160, 44, 196, 10, '#333a42');
  } else if (w === 'dynamite') {
    for (let i = 0; i < 3; i++) {
      shape(ctx, '#d93a2b', () => ctx.rect(182 + i * 17, 112, 15, 58), 5);
    }
    ctx.strokeStyle = '#3a2c18';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(206, 112);
    ctx.quadraticCurveTo(224, 84, 240, 92);
    ctx.stroke();
    star(ctx, 244, 90, 13, '#ffd54f');
  }
  if (pose === 'shoot' && ['rifle', 'scope', 'lampiao', 'blunderbuss', 'cannon', 'revolvers'].includes(w)) {
    star(ctx, w === 'cannon' ? 252 : 248, w === 'cannon' ? 128 : 70, 20, '#ffd54f');
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(232, 58, 13, 0, Math.PI * 2);
    ctx.arc(248, 48, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCharacter(ctx, look, pose) {
  const bob = pose === 'idle1' ? -5 : pose === 'walk0' ? -7 : pose === 'walk1' ? 1 : 0;
  const lean = pose === 'shoot' ? -0.07 : pose === 'hit' ? 0.1 : pose.startsWith('walk') ? 0.04 : 0;
  ctx.save();
  ctx.translate(128, 238);
  if (pose === 'death') {
    ctx.rotate(-1.25);
    ctx.translate(-18, -34);
  } else {
    ctx.rotate(lean);
  }
  ctx.translate(-128, -238 + bob);

  if (look.cape) {
    shape(ctx, look.cape, () => {
      ctx.moveTo(88, 122);
      ctx.quadraticCurveTo(52, 190, 66, 238);
      ctx.lineTo(112, 226);
      ctx.lineTo(116, 132);
      ctx.closePath();
    }, 6);
  }

  // Pernas e alpercatas.
  const swing = pose === 'walk0' ? 20 : pose === 'walk1' ? -20 : 0;
  const legY = look.robe ? 214 : 232;
  if (!look.robe) {
    limb(ctx, 112, 196, 104 + swing, legY, 24, look.pants);
    limb(ctx, 146, 196, 154 - swing, legY, 24, look.pants);
  }
  for (const [x, s] of [[100 + swing, -1], [158 - swing, 1]]) {
    shape(ctx, '#c47e2e', () => ctx.ellipse(x + s * 4, 240, 21, 9, 0, 0, Math.PI * 2), 5);
    ctx.strokeStyle = '#7a4a22';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 10, 236);
    ctx.lineTo(x + 12, 232);
    ctx.stroke();
  }

  // Gibão/túnica larga com sombra lateral.
  shape(ctx, look.coat, () => {
    ctx.moveTo(84, 128);
    ctx.quadraticCurveTo(128, 112, 174, 128);
    ctx.lineTo(184, look.robe ? 236 : 204);
    ctx.quadraticCurveTo(128, 220, 74, look.robe ? 236 : 204);
    ctx.closePath();
  }, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.moveTo(150, 122);
  ctx.lineTo(174, 128);
  ctx.lineTo(184, look.robe ? 236 : 204);
  ctx.quadraticCurveTo(162, 212, 150, 206);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,244,200,0.18)';
  ctx.beginPath();
  ctx.ellipse(104, 150, 17, 34, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Cartucheiras cruzadas com balas de latão (assinatura do mockup).
  for (const flip of [-1, 1]) {
    ctx.save();
    ctx.translate(128, 164);
    ctx.rotate(flip * 0.62);
    shape(ctx, '#6e3f1c', () => ctx.rect(-58, -13, 116, 26), 5);
    ctx.fillStyle = '#f7cf47';
    for (let x = -46; x <= 46; x += 15) {
      ctx.beginPath();
      ctx.ellipse(x, 0, 5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  }
  // Cinto e fivela.
  shape(ctx, '#4a2c12', () => ctx.rect(78, 198, 102, 17), 5);
  shape(ctx, '#f7cf47', () => ctx.rect(116, 200, 25, 14), 4);
  if (look.armor) {
    shape(ctx, 'rgba(190,205,220,0.9)', () => {
      ctx.moveTo(92, 130);
      ctx.quadraticCurveTo(128, 118, 166, 130);
      ctx.lineTo(172, 178);
      ctx.quadraticCurveTo(128, 194, 86, 178);
      ctx.closePath();
    }, 6);
    star(ctx, 128, 152, 15, '#eef6ff');
  }

  // Arma atrás dos braços, braços por cima segurando.
  drawWeapon(ctx, look, pose);
  const armSwing = pose === 'walk0' ? 12 : pose === 'walk1' ? -12 : 0;
  limb(ctx, 88, 140, 66, 178 + armSwing, 25, look.coatDark);
  limb(ctx, 170, 140, 188, 156 - armSwing, 25, look.coatDark);
  for (const [x, y] of [[64, 182 + armSwing], [190, 158 - armSwing]]) {
    shape(ctx, '#eab07c', () => ctx.arc(x, y, 14, 0, Math.PI * 2), 5);
  }

  // Lenço no pescoço.
  shape(ctx, look.scarf, () => {
    ctx.moveTo(102, 116);
    ctx.quadraticCurveTo(128, 132, 156, 116);
    ctx.lineTo(148, 140);
    ctx.quadraticCurveTo(128, 150, 110, 140);
    ctx.closePath();
  }, 5);

  // Cabeça grande, rosto expressivo.
  const skin = look.female ? '#f2c298' : '#eab07c';
  shape(ctx, skin, () => ctx.ellipse(128, 88, 43, 46, 0, 0, Math.PI * 2), 7);
  for (const side of [-1, 1]) {
    shape(ctx, skin, () => ctx.ellipse(128 + side * 44, 92, 10, 14, 0, 0, Math.PI * 2), 5);
  }
  ctx.fillStyle = 'rgba(205,86,60,0.32)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(128 + side * 27, 104, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const blink = pose === 'idle1';
  for (const side of [-1, 1]) {
    const ex = 128 + side * 17;
    if (pose === 'death') {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 7, 80);
      ctx.lineTo(ex + 7, 94);
      ctx.moveTo(ex + 7, 80);
      ctx.lineTo(ex - 7, 94);
      ctx.stroke();
    } else if (blink) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 9, 88);
      ctx.quadraticCurveTo(ex, 94, ex + 9, 88);
      ctx.stroke();
    } else {
      shape(ctx, '#ffffff', () => ctx.ellipse(ex, 87, 11, 13, 0, 0, Math.PI * 2), 4.5);
      ctx.fillStyle = '#241610';
      ctx.beginPath();
      ctx.arc(ex + side * 2, 89, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, 85, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sobrancelha determinada.
    ctx.strokeStyle = '#2a1810';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * 11, 70);
    ctx.lineTo(ex + side * 10, look.female ? 68 : 74);
    ctx.stroke();
    if (look.female) {
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(ex + side * 10, 80);
      ctx.lineTo(ex + side * 16, 76);
      ctx.stroke();
    }
  }
  // Nariz.
  ctx.strokeStyle = '#b97a4a';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(130, 92);
  ctx.quadraticCurveTo(136, 102, 128, 106);
  ctx.stroke();
  if (look.mask) {
    shape(ctx, look.scarf, () => {
      ctx.moveTo(92, 102);
      ctx.quadraticCurveTo(128, 94, 164, 102);
      ctx.lineTo(154, 132);
      ctx.quadraticCurveTo(128, 142, 102, 132);
      ctx.closePath();
    }, 5);
  } else if (look.female) {
    ctx.strokeStyle = '#b83a4a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(114, 118);
    ctx.quadraticCurveTo(128, 126, 142, 118);
    ctx.stroke();
    // Cabelo e coque.
    shape(ctx, '#3a2110', () => ctx.arc(170, 62, 17, 0, Math.PI * 2), 5);
  } else {
    // Bigode cangaceiro.
    shape(ctx, look.beard ? '#e8e0d0' : '#3d2416', () => {
      ctx.moveTo(128, 112);
      ctx.quadraticCurveTo(108, 104, 96, 118);
      ctx.quadraticCurveTo(110, 128, 128, 120);
      ctx.quadraticCurveTo(146, 128, 160, 118);
      ctx.quadraticCurveTo(148, 104, 128, 112);
      ctx.closePath();
    }, 4);
    if (look.beard) {
      shape(ctx, '#e8e0d0', () => {
        ctx.moveTo(100, 116);
        ctx.quadraticCurveTo(128, 168, 156, 116);
        ctx.quadraticCurveTo(128, 132, 100, 116);
        ctx.closePath();
      }, 4);
    }
  }

  // Chapéu meia-lua azul-marinho, aba virada, estrela e borlas.
  const hatTilt = pose === 'idle1' ? 0.05 : pose === 'death' ? 0.5 : 0;
  ctx.save();
  ctx.translate(128, 58);
  ctx.rotate(hatTilt);
  shape(ctx, look.hat, () => {
    ctx.moveTo(-58, 14);
    ctx.quadraticCurveTo(-54, -52, 0, -58);
    ctx.quadraticCurveTo(54, -52, 58, 14);
    ctx.quadraticCurveTo(28, 30, 0, 28);
    ctx.quadraticCurveTo(-28, 30, -58, 14);
    ctx.closePath();
  }, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(-22, -34, 24, 13, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Aba virada para cima nas laterais.
  shape(ctx, look.hat, () => {
    ctx.moveTo(-72, 22);
    ctx.quadraticCurveTo(-64, -18, -44, -8);
    ctx.quadraticCurveTo(-50, 22, -34, 30);
    ctx.quadraticCurveTo(-58, 36, -72, 22);
    ctx.closePath();
  }, 6);
  shape(ctx, look.hat, () => {
    ctx.moveTo(72, 22);
    ctx.quadraticCurveTo(64, -18, 44, -8);
    ctx.quadraticCurveTo(50, 22, 34, 30);
    ctx.quadraticCurveTo(58, 36, 72, 22);
    ctx.closePath();
  }, 6);
  // Faixa colorida + estrela dourada.
  shape(ctx, look.band, () => {
    ctx.moveTo(-56, 2);
    ctx.quadraticCurveTo(0, 20, 56, 2);
    ctx.lineTo(56, 16);
    ctx.quadraticCurveTo(0, 34, -56, 16);
    ctx.closePath();
  }, 5);
  star(ctx, 0, -24, look.boss || look.heroTrim ? 17 : 14);
  if (look.boss) {
    star(ctx, -34, -12, 10);
    star(ctx, 34, -12, 10);
  }
  // Borlas douradas penduradas.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#f7cf47';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 58, 18);
    ctx.lineTo(side * 62, 42);
    ctx.stroke();
    ctx.fillStyle = '#f7cf47';
    ctx.beginPath();
    ctx.ellipse(side * 62, 50, 7, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}


function hexAlpha(hex, alpha) {
  const n = Number.parseInt(String(hex).replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function lightning(ctx, x, y, s, fill = '#ffd54f') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  shape(ctx, fill, () => {
    ctx.moveTo(8, -42);
    ctx.lineTo(-20, 8);
    ctx.lineTo(-2, 8);
    ctx.lineTo(-12, 44);
    ctx.lineTo(24, -8);
    ctx.lineTo(4, -8);
    ctx.closePath();
  }, 6);
  ctx.restore();
}

/**
 * Fundo de herói: aura colorida respirando entre os frames idle, capa e
 * partículas da assinatura de cada um. Fica atrás do corpo e dentro do
 * sprite; base, pés e sombra continuam contidos na célula, fora da pedra.
 */
function drawHeroBackdrop(ctx, look, pose) {
  if (!look.heroId || pose === 'death') return;
  const pulse = pose === 'shoot' ? 1.1 : pose === 'idle2' ? 1.05 : pose === 'idle1' ? 0.96 : 1;
  ctx.fillStyle = hexAlpha(look.accent, 0.24);
  ctx.beginPath(); ctx.ellipse(256, 262, 202 * pulse, 232 * pulse, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hexAlpha(look.accent, 0.2);
  ctx.beginPath(); ctx.ellipse(256, 262, 164 * pulse, 196 * pulse, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hexAlpha(look.accent, 0.82);
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(256, 262, 188 * pulse, 218 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  if (look.heroId === 'lampiao_lendario' || look.heroId === 'maria_bonita' || look.heroId === 'volta_seca') {
    const cape = look.heroId === 'lampiao_lendario' ? '#7a1c14' : look.heroId === 'maria_bonita' ? '#7d1c38' : '#17365c';
    shape(ctx, cape, () => {
      ctx.moveTo(170, 238);
      ctx.quadraticCurveTo(104, 330, 126, 470);
      ctx.quadraticCurveTo(190, 438, 226, 470);
      ctx.lineTo(286, 470);
      ctx.quadraticCurveTo(322, 438, 386, 470);
      ctx.quadraticCurveTo(408, 330, 342, 238);
      ctx.quadraticCurveTo(256, 202, 170, 238);
      ctx.closePath();
    }, 10);
    ctx.strokeStyle = hexAlpha(look.accent, 0.85);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(140, 438); ctx.quadraticCurveTo(256, 398, 372, 438);
    ctx.stroke();
  }
  if (look.heroId === 'corisco') {
    lightning(ctx, 62, 150, pose === 'shoot' ? 1.15 : 0.9);
    lightning(ctx, 454, 128, pose === 'shoot' ? 1.25 : 0.95);
    lightning(ctx, 462, 340, 0.78, '#fff3b0');
  } else if (look.heroId === 'dada') {
    for (const [x, y, a] of [[64, 170, -0.6], [448, 150, 0.6], [456, 330, 0.8], [58, 338, -0.8]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      shape(ctx, '#43c465', () => {
        ctx.moveTo(0, 30); ctx.quadraticCurveTo(28, -4, 0, -46);
        ctx.quadraticCurveTo(-28, -4, 0, 30); ctx.closePath();
      }, 6);
      ctx.restore();
    }
  } else if (look.heroId === 'volta_seca') {
    for (const [x, y] of [[66, 150], [448, 322]]) {
      for (const [r, c] of [[30, '#ff5252'], [21, '#fff6da'], [12, '#ff5252']]) {
        shape(ctx, c, () => ctx.arc(x, y, r, 0, Math.PI * 2), 5);
      }
    }
  } else {
    star(ctx, 62, 142, pose === 'shoot' ? 24 : 17, look.accent);
    star(ctx, 452, 118, pose === 'shoot' ? 22 : 15, '#fff3b0');
    star(ctx, 462, 336, 14, look.accent);
  }
}

/**
 * Assinatura de cada herói por cima do boneco aprovado: medalha do Zé,
 * flor e coração da Maria, raio do Corisco, rosário da Dadá, pena de
 * gavião e alvo do Volta Seca, coroa do Lampião Lendário.
 */
function drawHeroIdentity(ctx, look, pose) {
  if (!look.heroId || pose === 'death') return;
  if (look.heroId === 'ze_do_rifle') {
    // Medalha de estrela laranja no peito e pontas do lenço voando.
    for (const side of [-1, 1]) {
      shape(ctx, look.accent, () => {
        ctx.moveTo(256 + side * 52, 238);
        ctx.quadraticCurveTo(256 + side * 128, 252, 256 + side * 142, 322);
        ctx.quadraticCurveTo(256 + side * 92, 306, 256 + side * 62, 282);
        ctx.closePath();
      }, 7);
    }
    shape(ctx, '#7a4a22', () => ctx.arc(196, 304, 34, 0, Math.PI * 2), 8);
    star(ctx, 196, 304, 27, '#ffb03a');
    star(ctx, 196, 304, 13, '#fff3b0');
  } else if (look.heroId === 'maria_bonita') {
    // Flor grande no chapéu, brincos e coração no peito.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      shape(ctx, '#ff6fa5', () => ctx.ellipse(356 + Math.cos(a) * 24, 62 + Math.sin(a) * 24, 23, 15, a, 0, Math.PI * 2), 6);
    }
    shape(ctx, '#ffd54f', () => ctx.arc(356, 62, 15, 0, Math.PI * 2), 6);
    for (const side of [-1, 1]) {
      shape(ctx, '#ffd54f', () => ctx.arc(256 + side * 96, 224, 13, 0, Math.PI * 2), 5);
    }
    shape(ctx, '#ff4f7a', () => {
      ctx.moveTo(256, 356);
      ctx.quadraticCurveTo(206, 316, 222, 282);
      ctx.quadraticCurveTo(238, 258, 256, 282);
      ctx.quadraticCurveTo(274, 258, 290, 282);
      ctx.quadraticCurveTo(306, 316, 256, 356);
      ctx.closePath();
    }, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(238, 292, 10, 16, -0.5, 0, Math.PI * 2); ctx.fill();
  } else if (look.heroId === 'corisco') {
    // Raio enorme no peito e arcos elétricos no tiro/idle aberto.
    shape(ctx, '#3a1008', () => ctx.ellipse(256, 322, 54, 62, 0, 0, Math.PI * 2), 8);
    lightning(ctx, 256, 322, 1.35);
    if (pose === 'shoot' || pose === 'idle2') {
      ctx.strokeStyle = 'rgba(255,243,176,0.95)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      for (const [x1, y1, x2, y2, x3, y3] of [[360, 210, 404, 178, 438, 196], [386, 292, 430, 268, 466, 286], [116, 250, 76, 222, 44, 244]]) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();
      }
    }
  } else if (look.heroId === 'dada') {
    // Rosário com cruz e coroa de folhas/flores da serra.
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.1 + (i / 12) * 0.8);
      const x = 256 + Math.cos(a) * 66;
      const y = 262 + Math.sin(a) * 70;
      shape(ctx, i % 3 ? '#7a4a22' : '#f7cf47', () => ctx.arc(x, y, 9, 0, Math.PI * 2), 4);
    }
    shape(ctx, '#f7cf47', () => {
      ctx.rect(249, 338, 14, 52); ctx.rect(234, 352, 44, 14);
    }, 6);
    for (const [x, y, a] of [[168, 62, -0.7], [216, 34, -0.3], [296, 34, 0.3], [344, 62, 0.7]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      shape(ctx, '#43c465', () => {
        ctx.moveTo(0, 28); ctx.quadraticCurveTo(24, -4, 0, -42);
        ctx.quadraticCurveTo(-24, -4, 0, 28); ctx.closePath();
      }, 6);
      ctx.restore();
    }
    for (const [x, y] of [[190, 48], [256, 28], [322, 48]]) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        shape(ctx, '#fff3b0', () => ctx.ellipse(x + Math.cos(a) * 13, y + Math.sin(a) * 13, 13, 9, a, 0, Math.PI * 2), 4);
      }
      shape(ctx, '#f7cf47', () => ctx.arc(x, y, 8, 0, Math.PI * 2), 4);
    }
  } else if (look.heroId === 'volta_seca') {
    // Pena de gavião alta no chapéu e alvo no peito.
    ctx.save();
    ctx.translate(354, 92);
    ctx.rotate(0.42 + (pose === 'shoot' ? -0.08 : pose === 'idle2' ? 0.06 : 0));
    shape(ctx, '#6ec6ff', () => {
      ctx.moveTo(0, 72);
      ctx.quadraticCurveTo(54, 6, 34, -104);
      ctx.quadraticCurveTo(4, -52, -16, 34);
      ctx.quadraticCurveTo(-10, 62, 0, 72);
      ctx.closePath();
    }, 8);
    ctx.strokeStyle = '#17365c'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 68); ctx.quadraticCurveTo(18, -8, 30, -96); ctx.stroke();
    for (const y of [-64, -34, -4, 26]) {
      ctx.beginPath(); ctx.moveTo(16, y); ctx.quadraticCurveTo(38, y + 8, 44, y + 24); ctx.stroke();
    }
    ctx.restore();
    for (const [r, c] of [[38, '#ff5252'], [28, '#fff6da'], [18, '#ff5252'], [9, '#fff6da']]) {
      shape(ctx, c, () => ctx.arc(196, 310, r, 0, Math.PI * 2), 6);
    }
  } else if (look.heroId === 'lampiao_lendario') {
    // Coroa dourada sobre o chapéu e fecho de capa com estrela.
    shape(ctx, '#f2c14e', () => {
      ctx.moveTo(164, 92);
      ctx.lineTo(176, 28); ctx.lineTo(220, 72); ctx.lineTo(256, 12);
      ctx.lineTo(292, 72); ctx.lineTo(336, 28); ctx.lineTo(348, 92);
      ctx.quadraticCurveTo(256, 118, 164, 92);
      ctx.closePath();
    }, 9);
    shape(ctx, '#d9a441', () => ctx.rect(164, 84, 184, 30), 8);
    for (const [x, y, c] of [[176, 24, '#ff5252'], [256, 8, '#6ec6ff'], [336, 24, '#7ee787']]) {
      shape(ctx, c, () => ctx.arc(x, y, 14, 0, Math.PI * 2), 6);
    }
    for (const x of [202, 256, 310]) {
      shape(ctx, '#ff5252', () => ctx.arc(x, 98, 10, 0, Math.PI * 2), 5);
    }
    star(ctx, 256, 258, 30, '#ffd54f');
    star(ctx, 256, 258, 15, '#fff3b0');
  }
}

/**
 * Fundo dos mobs no padrão novo: capa e estandarte dos chefes, linhas de
 * velocidade dos corredores, aura de cura do Meizinheiro e faíscas do
 * Corredor de Pólvora. Atrás do corpo, dentro do sprite.
 */
function drawEnemyBackdrop(ctx, look, pose) {
  if (!look.enemyId || pose === 'death') return;
  const id = look.enemyId;
  // Silhueta inimiga: manto escuro rasgado atrás do corpo inteiro e
  // ombreiras com espinhos — de longe já se sabe que não é do bando.
  const sway = pose.startsWith('walk') ? (pose === 'walk0' ? 10 : -10) : 0;
  shape(ctx, look.cape || '#2a1210', () => {
    ctx.moveTo(168, 226);
    ctx.quadraticCurveTo(96, 320, 104 + sway, 470);
    ctx.lineTo(150 + sway, 428); ctx.lineTo(186 + sway, 478);
    ctx.lineTo(226 + sway, 434); ctx.lineTo(262 + sway, 482);
    ctx.lineTo(300 + sway, 436); ctx.lineTo(338 + sway, 476);
    ctx.lineTo(368 + sway, 430); ctx.lineTo(408 + sway, 468);
    ctx.quadraticCurveTo(416, 320, 344, 226);
    ctx.quadraticCurveTo(256, 194, 168, 226);
    ctx.closePath();
  }, 10);
  ctx.strokeStyle = 'rgba(168,42,30,0.85)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(128 + sway, 438);
  ctx.quadraticCurveTo(256 + sway, 402, 384 + sway, 438); ctx.stroke();
  for (const side of [-1, 1]) {
    shape(ctx, '#3a2a22', () => {
      ctx.moveTo(256 + side * 62, 258);
      ctx.quadraticCurveTo(256 + side * 138, 206, 256 + side * 152, 262);
      ctx.quadraticCurveTo(256 + side * 104, 300, 256 + side * 58, 292);
      ctx.closePath();
    }, 9);
    for (const off of [84, 112, 138]) {
      shape(ctx, '#d9c9a8', () => {
        ctx.moveTo(256 + side * (off - 13), 238);
        ctx.lineTo(256 + side * off, 188 - (off === 112 ? 18 : 0));
        ctx.lineTo(256 + side * (off + 13), 240);
        ctx.closePath();
      }, 6);
    }
  }
  if (look.boss) {
    const pulse = pose === 'shoot' ? 1.08 : pose === 'idle2' ? 1.04 : pose === 'idle1' ? 0.97 : 1;
    ctx.fillStyle = hexAlpha(look.accent, 0.26);
    ctx.beginPath(); ctx.ellipse(256, 262, 206 * pulse, 234 * pulse, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexAlpha(look.accent, 0.85); ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(256, 262, 192 * pulse, 220 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    // Capa grande atrás do corpo inteiro.
    shape(ctx, look.cape, () => {
      ctx.moveTo(166, 232);
      ctx.quadraticCurveTo(92, 330, 116, 474);
      ctx.quadraticCurveTo(184, 438, 226, 474);
      ctx.lineTo(286, 474);
      ctx.quadraticCurveTo(328, 438, 396, 474);
      ctx.quadraticCurveTo(420, 330, 346, 232);
      ctx.quadraticCurveTo(256, 196, 166, 232);
      ctx.closePath();
    }, 10);
    ctx.strokeStyle = hexAlpha(look.band, 0.9); ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(134, 442); ctx.quadraticCurveTo(256, 402, 378, 442); ctx.stroke();
    // Estandarte do bando erguido à esquerda, com caveira e estrela.
    limb(ctx, 96, 478, 84, 66, 16, '#5e3a16');
    shape(ctx, '#f7cf47', () => ctx.arc(84, 58, 17, 0, Math.PI * 2), 7);
    const wave = pose.startsWith('walk') ? 10 : pose === 'idle2' ? 6 : 0;
    shape(ctx, look.cape, () => {
      ctx.moveTo(88, 78);
      ctx.quadraticCurveTo(150, 62 + wave, 196, 84 + wave);
      ctx.lineTo(178, 122 + wave);
      ctx.quadraticCurveTo(196, 150 + wave, 188, 178 + wave);
      ctx.quadraticCurveTo(138, 158 + wave, 88, 172);
      ctx.closePath();
    }, 8);
    shape(ctx, '#fff6da', () => ctx.ellipse(136, 116 + wave, 27, 25, 0, 0, Math.PI * 2), 6);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(126, 112 + wave, 7, 0, Math.PI * 2); ctx.arc(147, 112 + wave, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#241610'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [-10, 0, 10]) {
      ctx.beginPath(); ctx.moveTo(136 + off, 130 + wave); ctx.lineTo(136 + off, 142 + wave); ctx.stroke();
    }
  } else if (id === 'coiteiro' || id === 'corredor_polvora') {
    // Linhas de velocidade na marcha: corredor se reconhece correndo.
    if (pose.startsWith('walk') || pose === 'shoot') {
      ctx.strokeStyle = hexAlpha(look.accent, 0.9); ctx.lineWidth = 11; ctx.lineCap = 'round';
      const off = pose === 'walk1' ? 14 : 0;
      for (const [y, len] of [[170, 92], [246, 124], [330, 104], [414, 78]]) {
        ctx.beginPath(); ctx.moveTo(18 + off, y); ctx.lineTo(18 + off + len, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 6;
      for (const [y, len] of [[208, 70], [288, 88], [372, 64]]) {
        ctx.beginPath(); ctx.moveTo(30 - off, y); ctx.lineTo(30 - off + len, y); ctx.stroke();
      }
    }
  } else if (id === 'meizinheiro') {
    // Aura de cura verde respirando: é o curandeiro inimigo, alvo prioritário.
    const pulse = pose === 'shoot' ? 1.12 : pose === 'idle2' ? 1.05 : pose === 'idle1' ? 0.96 : 1;
    ctx.fillStyle = 'rgba(179,136,255,0.22)';
    ctx.beginPath(); ctx.ellipse(256, 262, 198 * pulse, 228 * pulse, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(179,136,255,0.85)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(256, 262, 184 * pulse, 214 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (id === 'couraceiro') {
    ctx.fillStyle = 'rgba(255,82,82,0.14)';
    ctx.beginPath(); ctx.ellipse(256, 262, 196, 226, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * Assinatura de cada mob por cima do boneco: máscara do Coiteiro, placas
 * do Couraceiro, caveira dos chefes, cruz do Meizinheiro, alvo do Rifle,
 * cicatriz do Cabra e barril de pólvora do Corredor. Dano ganha estrela
 * de impacto e morte ganha espiral, sem virar papel parado.
 */
function drawEnemyIdentity(ctx, look, pose) {
  if (!look.enemyId) return;
  const id = look.enemyId;
  if (pose === 'hit') {
    star(ctx, 392, 150, 34, '#ffd54f');
    star(ctx, 404, 132, 20, '#ff8a3d');
    star(ctx, 118, 196, 22, '#fff3b0');
  }
  if (pose === 'death') {
    ctx.strokeStyle = 'rgba(255,246,218,0.95)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 4;
      const r = 6 + i * 1.15;
      const x = 402 + Math.cos(a) * r;
      const y = 96 + Math.sin(a) * r * 0.72;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return;
  }
  if (id === 'coiteiro') {
    // Máscara turquesa cobrindo boca/nariz, só os olhos de fora.
    shape(ctx, '#5e1420', () => {
      ctx.moveTo(182, 196);
      ctx.quadraticCurveTo(256, 176, 330, 196);
      ctx.quadraticCurveTo(326, 252, 286, 268);
      ctx.quadraticCurveTo(256, 280, 226, 268);
      ctx.quadraticCurveTo(186, 252, 182, 196);
      ctx.closePath();
    }, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const y of [216, 236]) {
      ctx.beginPath(); ctx.moveTo(204, y); ctx.quadraticCurveTo(256, y + 14, 308, y); ctx.stroke();
    }
    shape(ctx, '#a82a1e', () => ctx.ellipse(256, 262, 24, 15, 0, 0, Math.PI * 2), 6);
    // Bornal de escoteiro atravessado, com mapa enrolado.
    shape(ctx, '#6e3f1c', () => ctx.rect(132, 386, 66, 58), 7);
    shape(ctx, '#fff6da', () => ctx.ellipse(150, 382, 15, 26, 0.35, 0, Math.PI * 2), 6);
    shape(ctx, '#a82a1e', () => ctx.rect(138, 404, 42, 18), 5);
  } else if (id === 'cabra') {
    // Cicatriz e dente de ouro: jagunço básico, cara de mau.
    ctx.strokeStyle = '#a84a3a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(318, 150); ctx.quadraticCurveTo(330, 182, 322, 210); ctx.stroke();
    shape(ctx, '#f7cf47', () => ctx.rect(262, 238, 17, 20), 5);
    // Bornal de couro com balas sobrando.
    shape(ctx, '#6e3f1c', () => ctx.rect(316, 398, 62, 54), 7);
    for (const x of [330, 348, 366]) {
      shape(ctx, '#f7cf47', () => ctx.ellipse(x, 396, 9, 16, 0, 0, Math.PI * 2), 4);
    }
  } else if (id === 'rifle') {
    // Alvo roxo no peito e bolsa de munição grande: atirador blindado leve.
    for (const [r, c] of [[36, '#a82a1e'], [26, '#2a1210'], [16, '#c62828'], [8, '#fff6da']]) {
      shape(ctx, c, () => ctx.arc(196, 312, r, 0, Math.PI * 2), 6);
    }
    shape(ctx, '#2a1a22', () => ctx.rect(318, 394, 64, 58), 7);
    for (const x of [332, 350, 368]) {
      shape(ctx, '#f7cf47', () => ctx.ellipse(x, 392, 9, 17, 0, 0, Math.PI * 2), 4);
    }
  } else if (id === 'couraceiro') {
    // Placas de couraça no peito/ombros e elmo de couro reforçado.
    for (const side of [-1, 1]) {
      shape(ctx, '#57504a', () => ctx.ellipse(256 + side * 104, 252, 52, 42, side * 0.35, 0, Math.PI * 2), 9);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(256 + side * 92, 236, 18, 10, side * 0.4, 0, Math.PI * 2); ctx.fill();
      for (const off of [-24, 0, 24]) {
        ctx.fillStyle = '#f7cf47';
        ctx.beginPath(); ctx.arc(256 + side * 104 + off, 262, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    shape(ctx, '#453f3a', () => {
      ctx.moveTo(188, 268); ctx.quadraticCurveTo(256, 240, 324, 268);
      ctx.lineTo(314, 352); ctx.quadraticCurveTo(256, 376, 198, 352); ctx.closePath();
    }, 9);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(214, 282); ctx.quadraticCurveTo(256, 268, 298, 282); ctx.stroke();
    shape(ctx, '#d9c9a8', () => ctx.ellipse(256, 318, 26, 24, 0, 0, Math.PI * 2), 6);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(246, 314, 7, 0, Math.PI * 2); ctx.arc(266, 314, 7, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'corredor_polvora') {
    // Barrilzinho de pólvora nas costas, com pavio aceso faíscando.
    shape(ctx, '#8a5426', () => ctx.ellipse(132, 330, 46, 62, 0.18, 0, Math.PI * 2), 9);
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 9;
    for (const y of [292, 330, 368]) {
      ctx.beginPath(); ctx.moveTo(90, y); ctx.quadraticCurveTo(132, y + 14, 174, y); ctx.stroke();
    }
    shape(ctx, '#ff6229', () => ctx.ellipse(132, 330, 27, 27, 0, 0, Math.PI * 2), 6);
    star(ctx, 132, 330, 18, '#ffd54f');
    ctx.strokeStyle = '#5e3a16'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(132, 272); ctx.quadraticCurveTo(116, 240, 136, 222); ctx.stroke();
    star(ctx, 140, 214, pose.startsWith('walk') ? 20 : 14, '#ff8a3d');
    star(ctx, 140, 214, 9, '#fff3b0');
  } else if (id === 'meizinheiro') {
    // Cruz de cura no peito, por cima da barba: curandeiro inimigo.
    shape(ctx, '#eaffea', () => ctx.ellipse(256, 352, 40, 40, 0, 0, Math.PI * 2), 7);
    shape(ctx, '#7a1fa2', () => { ctx.rect(247, 326, 18, 52); ctx.rect(230, 343, 52, 18); }, 6);
  } else if (look.boss) {
    // Caveira dourada no peito e ombreiras: chefe se reconhece de longe.
    for (const side of [-1, 1]) {
      shape(ctx, '#4a3428', () => ctx.ellipse(256 + side * 108, 250, 54, 40, side * 0.35, 0, Math.PI * 2), 9);
    }
    shape(ctx, '#fff6da', () => ctx.ellipse(256, 322, 42, 40, 0, 0, Math.PI * 2), 8);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(240, 316, 10, 0, Math.PI * 2); ctx.arc(272, 316, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(256, 330); ctx.lineTo(246, 346); ctx.lineTo(266, 346); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#241610'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const off of [-16, 0, 16]) {
      ctx.beginPath(); ctx.moveTo(256 + off, 352); ctx.lineTo(256 + off, 366); ctx.stroke();
    }
    if (id === 'chefe_regiao') {
      // Coroa de espinhos dourada sobre o chapéu do chefe maior.
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(168, 44); ctx.quadraticCurveTo(256, 4, 344, 44); ctx.stroke();
      for (const [x, y, a] of [[186, 30, -0.7], [222, 14, -0.3], [256, 8, 0], [290, 14, 0.3], [326, 30, 0.7]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        shape(ctx, '#f7cf47', () => { ctx.moveTo(-11, 16); ctx.lineTo(0, -34); ctx.lineTo(11, 16); ctx.closePath(); }, 6);
        ctx.restore();
      }
      shape(ctx, '#ff5252', () => ctx.arc(256, 30, 13, 0, Math.PI * 2), 6);
    }
  }
}

/**
 * Bonecos em alto detalhe, refeitos com calma e aprovados peça por peça
 * (Volante, Vaqueiro, Bacamarte, Rebelde, Beato, Sanfona, Canhão, Curandeira, Luneta e Lampião): desenhados
 * em 512px, chapéu de couro de aba virada com estrela, rosto, gibão
 * costurado, cartucheiras cruzadas e arma grande fora do corpo — rifle
 * do Volante, laço grande do Vaqueiro, bacamarte de boca larga do
 * Bacamarteiro, revólveres grandes do Rebelde, cajado grande do Beato
 * sanfona grande animada do Sanfoneiro, canhão bem maior e legível à frente do Artilheiro
ervas/frasco grandes da Curandeira com animação de cura
rifle de luneta grande do Atirador de Luneta
e lampião aceso enorme brilhando fora do corpo do Lampião, bem maior
que os demais, com óculos grandes, aura dourada única e chama tremulando.
 * Heróis reaproveitam a arma do personagem correspondente, mas com
 * paleta, aura, capa/acessório e assinatura próprios por herói.
 * Os demais bonecos seguem no desenho anterior até a vez deles.
 */
function drawDetailedCharacter(ctx, look, pose, typeId) {
  const vaqueiro = typeId === 'lacador';
  const bacamarte = typeId === 'bacamarte';
  const rebelde = typeId === 'arrependido';
  const beato = typeId === 'cisterna';
  const sanfona = typeId === 'sanfoneiro';
  const canhao = typeId === 'canhao';
  const curandeira = typeId === 'curandeira' || typeId === 'meizinheiro';
  const cabra = typeId === 'cabra';
  const couraceiro = typeId === 'couraceiro';
  const corredor = typeId === 'corredor_polvora';
  const beard = beato || typeId === 'meizinheiro' || typeId === 'chefe_regiao';
  const luneta = typeId === 'luneta';
  const lampiao = typeId === 'lampiao';
  const female = Boolean(look.female);
  const enemy = Boolean(look.enemyId);
  const robe = beato || curandeira || Boolean(look.robe);
  const bob = sanfona
    ? pose === 'idle0' ? 2 : pose === 'idle1' ? -3 : pose === 'idle2' ? -7 : pose === 'shoot' ? -9 : pose === 'walk0' ? -9 : pose === 'walk1' ? 2 : 0
    : lampiao && pose === 'shoot' ? -8 : lampiao && pose === 'idle2' ? -5 : curandeira && pose === 'shoot' ? -8 : curandeira && pose === 'idle2' ? -5 : pose === 'idle1' ? -6 : pose === 'walk0' ? -9 : pose === 'walk1' ? 2 : 0;
  const lean = sanfona
    ? pose === 'shoot' ? -0.035 : pose === 'idle2' ? 0.028 : pose === 'idle0' ? -0.02 : pose === 'hit' ? 0.09 : pose.startsWith('walk') ? 0.035 : 0
    : lampiao && pose === 'shoot' ? -0.04 : curandeira && pose === 'shoot' ? -0.025 : pose === 'shoot' ? -0.06 : pose === 'hit' ? 0.09 : pose.startsWith('walk') ? 0.035 : 0;
  const kick = pose === 'shoot' ? (canhao ? -28 : bacamarte ? -22 : rebelde ? -10 : beato ? -6 : sanfona ? -4 : curandeira ? 0 : luneta ? -18 : lampiao ? -16 : -14) : 0;
  // Abertura do fole por frame: a Tower alterna idle0/idle1/idle2 para a
  // sanfona respirar abrindo e fechando; no tiro ela abre inteira.
  const bellows = !sanfona ? 0
    : pose === 'shoot' ? 1
    : pose === 'idle2' ? 0.88
    : pose === 'idle1' ? 0.62
    : pose === 'walk1' ? 0.74
    : pose === 'walk0' ? 0.5
    : pose === 'hit' ? 0.45
    : pose === 'death' ? 0.3
    : 0.35;
  const accordionHalf = 124 + bellows * 58;
  const accordionLeft = 256 - accordionHalf;
  const accordionRight = 256 + accordionHalf;
  ctx.save();
  // Sombra suave no chão, dentro do sprite.
  ctx.fillStyle = 'rgba(43,22,8,0.30)';
  ctx.beginPath(); ctx.ellipse(256, 482, 118, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(43,22,8,0.18)';
  ctx.beginPath(); ctx.ellipse(256, 482, 150, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(256, 478);
  if (pose === 'death') { ctx.rotate(-1.22); ctx.translate(-30, -70); }
  else ctx.rotate(lean);
  ctx.translate(-256, -478 + bob);

  if (lampiao && pose !== 'death') {
    // Aura dourada única do Rei do Cangaço: brilho grande atrás do corpo
    // inteiro, respirando com a chama, para identificar o Lampião de
    // longe sem depender só do lampião na mão.
    const auraPulse = pose === 'shoot' ? 1.08 : pose === 'idle2' ? 1.04 : pose === 'idle1' ? 0.97 : 1;
    ctx.fillStyle = 'rgba(255,170,32,0.38)';
    ctx.beginPath(); ctx.ellipse(256, 258, 218 * auraPulse, 242 * auraPulse, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,213,79,0.42)';
    ctx.beginPath(); ctx.ellipse(256, 258, 182 * auraPulse, 208 * auraPulse, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,176,0.38)';
    ctx.beginPath(); ctx.ellipse(256, 252, 142 * auraPulse, 168 * auraPulse, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,40,0.88)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(256, 258, 204 * auraPulse, 228 * auraPulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,140,0.72)'; ctx.lineWidth = 7;
    for (const a of [-2.45, -1.95, -1.45, -0.95, -0.45, 0.25, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 178 * auraPulse, 258 + Math.sin(a) * 202 * auraPulse);
      ctx.lineTo(256 + Math.cos(a) * 216 * auraPulse, 258 + Math.sin(a) * 242 * auraPulse);
      ctx.stroke();
    }
    star(ctx, 58, 92, pose === 'shoot' ? 24 : 17, '#ffd54f');
    star(ctx, 456, 76, pose === 'shoot' ? 22 : 15, '#fff3b0');
    star(ctx, 472, 330, 14, '#ffd54f');
  }

  drawHeroBackdrop(ctx, look, pose);
  drawEnemyBackdrop(ctx, look, pose);
  const swing = pose === 'walk0' ? 26 : pose === 'walk1' ? -26 : 0;
  // Pernas com calça, joelho e alpercatas de couro com tiras.
  limb(ctx, 226, 382, 208 + swing, 458, 44, look.pants);
  limb(ctx, 290, 382, 310 - swing, 458, 44, look.pants);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(214 + swing, 424, 18, 30, 0.2, 0, Math.PI * 2); ctx.fill();
  for (const [x, dir] of [[202 + swing, -1], [318 - swing, 1]]) {
    shape(ctx, '#c47e2e', () => ctx.ellipse(x + dir * 8, 472, 42, 17, 0, 0, Math.PI * 2), 8);
    shape(ctx, '#8a5426', () => ctx.ellipse(x + dir * 8, 466, 36, 12, 0, 0, Math.PI * 2), 5);
    ctx.strokeStyle = '#5e3a16'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const off of [-18, 0, 18]) {
      ctx.beginPath(); ctx.moveTo(x + off, 462); ctx.lineTo(x + off + dir * 10, 452); ctx.stroke();
    }
  }

  // Gibão largo verde-oliva: volume, luz, sombra, costura e remendo.
  shape(ctx, look.coat, () => {
    ctx.moveTo(158, 238);
    ctx.quadraticCurveTo(256, 208, 356, 238);
    ctx.lineTo(372, robe ? 446 : 402);
    ctx.quadraticCurveTo(256, robe ? 472 : 438, 142, (beato || curandeira) ? 446 : 402);
    ctx.closePath();
  }, 11);
  if (robe) {
    // Barra da túnica com faixa dourada e costura, sem cobrir as alpercatas.
    shape(ctx, look.band, () => {
      ctx.moveTo(150, 428); ctx.quadraticCurveTo(256, 456, 364, 428);
      ctx.lineTo(368, 448); ctx.quadraticCurveTo(256, 474, 146, 448); ctx.closePath();
    }, 6);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.beginPath();
  ctx.moveTo(306, 226); ctx.lineTo(356, 238); ctx.lineTo(372, 402);
  ctx.quadraticCurveTo(330, 420, 304, 410); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,244,200,0.20)';
  ctx.beginPath(); ctx.ellipse(198, 300, 34, 72, 0.22, 0, Math.PI * 2); ctx.fill();
  // Gola e abertura frontal com botões de latão.
  shape(ctx, look.coatDark, () => {
    ctx.moveTo(214, 222); ctx.lineTo(256, 292); ctx.lineTo(298, 222);
    ctx.quadraticCurveTo(256, 206, 214, 222); ctx.closePath();
  }, 7);
  ctx.strokeStyle = 'rgba(43,22,8,0.55)'; ctx.lineWidth = 4; ctx.setLineDash([9, 8]);
  ctx.beginPath(); ctx.moveTo(256, 292); ctx.lineTo(256, 402); ctx.stroke();
  ctx.setLineDash([]);
  for (let y = 306; y <= 390; y += 28) {
    ctx.fillStyle = enemy ? '#3a2a22' : '#f7cf47'; ctx.beginPath(); ctx.arc(256, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
  }
  shape(ctx, enemy ? '#4a1c14' : '#8a6a34', () => ctx.rect(176, 348, 44, 38), 5);
  ctx.strokeStyle = 'rgba(255,244,200,0.8)'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
  ctx.strokeRect(182, 354, 32, 26); ctx.setLineDash([]);

  if (enemy) {
    // Inimigo não usa cartucheiras cruzadas do bando: faixa vermelha
    // diagonal única, colete escuro rasgado e caveira pintada no peito.
    ctx.save(); ctx.translate(256, 322); ctx.rotate(0.62);
    shape(ctx, '#7a1c14', () => ctx.rect(-132, -30, 264, 60), 9);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-132, 12, 264, 18);
    ctx.strokeStyle = 'rgba(255,180,160,0.5)'; ctx.lineWidth = 4; ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(-122, -20); ctx.lineTo(122, -20); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    shape(ctx, '#e8dcc0', () => ctx.ellipse(206, 300, 30, 28, 0, 0, Math.PI * 2), 7);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(195, 296, 8, 0, Math.PI * 2); ctx.arc(217, 296, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#241610'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const off of [-11, 0, 11]) {
      ctx.beginPath(); ctx.moveTo(206 + off, 316); ctx.lineTo(206 + off, 328); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 6;
    for (const [x1, y1, x2, y2] of [[300, 272, 332, 306], [318, 262, 344, 292], [176, 368, 206, 396]]) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  }
  // Cartucheiras cruzadas de couro com balas de latão detalhadas (só bando/heróis).
  for (const flip of enemy ? [] : [-1, 1]) {
    ctx.save(); ctx.translate(256, 322); ctx.rotate(flip * 0.60);
    shape(ctx, '#6e3f1c', () => ctx.rect(-118, -27, 236, 54), 8);
    ctx.fillStyle = 'rgba(255,220,160,0.25)'; ctx.fillRect(-118, -27, 236, 12);
    ctx.strokeStyle = 'rgba(255,244,200,0.75)'; ctx.lineWidth = 3; ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.moveTo(-110, -19); ctx.lineTo(110, -19);
    ctx.moveTo(-110, 19); ctx.lineTo(110, 19); ctx.stroke(); ctx.setLineDash([]);
    for (let x = -96; x <= 96; x += 27) {
      shape(ctx, '#f7cf47', () => ctx.ellipse(x, 0, 10, 18, 0, 0, Math.PI * 2), 4);
      ctx.fillStyle = '#fff0a8'; ctx.beginPath(); ctx.ellipse(x - 3, -6, 3.5, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b97a1e'; ctx.fillRect(x - 10, 10, 20, 6);
    }
    ctx.restore();
  }
  // Cinto com fivela e cartucheira lateral.
  shape(ctx, '#4a2c12', () => ctx.rect(150, 396, 214, 34), 8);
  shape(ctx, enemy ? '#8a8a8a' : '#f7cf47', () => ctx.rect(232, 400, 50, 27), 6);
  shape(ctx, '#8a5426', () => ctx.rect(232, 407, 50, 13), 4);
  shape(ctx, '#6e3f1c', () => ctx.rect(322, 402, 40, 52), 6);
  ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(342, 416, 7, 0, Math.PI * 2); ctx.fill();

  if (rebelde) {
    // Revólveres grandes fora do corpo, um em cada mão: cano longo com
    // mira, tambor com câmaras, cão, guarda-mato e cabo de madeira.
    // Coldres de couro dos dois lados do cinto.
    for (const side of [-1, 1]) {
      shape(ctx, '#6e3f1c', () => {
        const x = side < 0 ? 146 : 330;
        ctx.moveTo(x, 408); ctx.lineTo(x + 38, 408); ctx.lineTo(x + 30, 472);
        ctx.quadraticCurveTo(x + 19, 486, x + 8, 472); ctx.closePath();
      }, 7);
      ctx.strokeStyle = 'rgba(255,244,200,0.75)'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
      const sx = side < 0 ? 154 : 338;
      ctx.beginPath(); ctx.moveTo(sx, 418); ctx.lineTo(sx + 4, 464); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(sx + 12, 428, 6, 0, Math.PI * 2); ctx.fill();
    }
    const drawRevolver = (gripX, gripY, dir, lift) => {
      ctx.save();
      ctx.translate(dir * kick * 0.55, lift);
      ctx.translate(gripX, gripY); ctx.scale(1.3, 1.3); ctx.translate(-gripX, -gripY);
      // Cabo de madeira com veio e soleira.
      shape(ctx, '#7a4a22', () => {
        ctx.moveTo(gripX - dir * 16, gripY - 18);
        ctx.lineTo(gripX + dir * 24, gripY - 8);
        ctx.lineTo(gripX + dir * 14, gripY + 52);
        ctx.quadraticCurveTo(gripX - dir * 4, gripY + 66, gripX - dir * 20, gripY + 48);
        ctx.closePath();
      }, 8);
      ctx.strokeStyle = 'rgba(58,33,16,0.68)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (const off of [-6, 6]) {
        ctx.beginPath(); ctx.moveTo(gripX + dir * off, gripY + 2);
        ctx.quadraticCurveTo(gripX + dir * (off + 4), gripY + 26, gripX + dir * off, gripY + 48); ctx.stroke();
      }
      shape(ctx, '#c98a2e', () => {
        ctx.moveTo(gripX - dir * 20, gripY + 44); ctx.lineTo(gripX + dir * 15, gripY + 50);
        ctx.lineTo(gripX + dir * 12, gripY + 64); ctx.quadraticCurveTo(gripX - dir * 6, gripY + 70, gripX - dir * 20, gripY + 56);
        ctx.closePath();
      }, 5);
      // Armação, tambor giratório com câmaras e cão.
      shape(ctx, '#333a42', () => {
        ctx.moveTo(gripX - dir * 8, gripY - 34);
        ctx.lineTo(gripX + dir * 58, gripY - 44);
        ctx.lineTo(gripX + dir * 62, gripY - 8);
        ctx.lineTo(gripX + dir * 16, gripY + 2);
        ctx.closePath();
      }, 8);
      shape(ctx, '#59636e', () => ctx.ellipse(gripX + dir * 30, gripY - 22, 27, 25, 0, 0, Math.PI * 2), 8);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.35;
        ctx.fillStyle = '#171b20';
        ctx.beginPath(); ctx.arc(gripX + dir * 30 + Math.cos(a) * 14, gripY - 22 + Math.sin(a) * 13, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f7cf47';
        ctx.beginPath(); ctx.arc(gripX + dir * 30 + Math.cos(a) * 14 - 1.5, gripY - 24 + Math.sin(a) * 13, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#22262c'; ctx.beginPath(); ctx.arc(gripX + dir * 30, gripY - 22, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#22262c'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gripX - dir * 4, gripY - 34);
      ctx.quadraticCurveTo(gripX - dir * 26, gripY - 58, gripX - dir * 8, gripY - 66); ctx.stroke();
      shape(ctx, '#59636e', () => ctx.ellipse(gripX - dir * 6, gripY - 66, 13, 8, dir * 0.5, 0, Math.PI * 2), 5);
      // Guarda-mato e gatilho.
      ctx.strokeStyle = '#22262c'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(gripX + dir * 28, gripY + 8, 19, dir > 0 ? -0.2 : Math.PI + 0.2, dir > 0 ? Math.PI * 1.15 : Math.PI * 2.15); ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(gripX + dir * 30, gripY - 2); ctx.quadraticCurveTo(gripX + dir * 38, gripY + 12, gripX + dir * 30, gripY + 20); ctx.stroke();
      // Cano longo e grosso, faixa superior, mira e boca.
      limb(ctx, gripX + dir * 48, gripY - 34, gripX + dir * 104, gripY - 76, 30, '#333a42');
      ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gripX + dir * 58, gripY - 44); ctx.lineTo(gripX + dir * 100, gripY - 82); ctx.stroke();
      limb(ctx, gripX + dir * 54, gripY - 16, gripX + dir * 100, gripY - 58, 12, '#454e59');
      ctx.strokeStyle = '#22262c'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(gripX + dir * 96, gripY - 78); ctx.lineTo(gripX + dir * 102, gripY - 102); ctx.stroke();
      shape(ctx, '#59636e', () => ctx.ellipse(gripX + dir * 108, gripY - 78, 13, 19, dir * 0.38, 0, Math.PI * 2), 7);
      shape(ctx, '#171b20', () => ctx.ellipse(gripX + dir * 110, gripY - 78, 7, 12, dir * 0.38, 0, Math.PI * 2), 4);
      if (pose === 'shoot') {
        star(ctx, gripX + dir * 120, gripY - 84, 26, '#ffd54f');
        star(ctx, gripX + dir * 112, gripY - 72, 16, '#ff8a3d');
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        for (const [dx, dy, r] of [[104, -112, 15], [126, -100, 11], [88, -100, 10]]) {
          ctx.beginPath(); ctx.arc(gripX + dir * dx, gripY + dy, r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    };
    drawRevolver(166, 330, -1, pose === 'shoot' ? -8 : 0);
    drawRevolver(346, 286, 1, pose === 'shoot' ? -10 : 0);
  } else if (vaqueiro) {
    // Laço grande fora do corpo: rabo da corda até a mão erguida, rolo
    // de corda no cinto e peixeira na outra mão. A argola é desenhada
    // por cima do chapéu, no fim do desenho.
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 24; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(340, 168); ctx.quadraticCurveTo(378, 192, 400, 206); ctx.stroke();
    ctx.strokeStyle = '#d9b878'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(340, 168); ctx.quadraticCurveTo(378, 192, 400, 206); ctx.stroke();
    for (const [r, w, color] of [[34, 22, OUTLINE], [34, 13, '#d9b878'], [19, 16, OUTLINE], [19, 9, '#e8cc96']]) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(168, 424, r, r * 0.82, 0.15, 0, Math.PI * 2); ctx.stroke();
    }
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(140, 344); ctx.quadraticCurveTo(84, 382, 58, 438);
      ctx.quadraticCurveTo(104, 420, 152, 372); ctx.closePath();
    }, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(132, 362); ctx.quadraticCurveTo(98, 394, 78, 426); ctx.stroke();
    limb(ctx, 146, 352, 164, 326, 17, '#7a4a22');
  } else if (beato) {
    // Cajado grande fora do corpo: madeira nodosa com veios, amarrações
    // de couro, cabaça d'água no cinto e gota de cisterna brilhando no
    // topo. No tiro ele ergue o cajado e a gota espalha anéis e gotas.
    shape(ctx, '#a8642e', () => ctx.ellipse(158, 438, 34, 42, 0.15, 0, Math.PI * 2), 7);
    shape(ctx, '#c98a2e', () => ctx.ellipse(146, 422, 15, 22, 0.3, 0, Math.PI * 2), 5);
    shape(ctx, '#5e3a16', () => ctx.rect(146, 392, 24, 18), 5);
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(158, 396); ctx.quadraticCurveTo(176, 410, 196, 408); ctx.stroke();
    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -16 : 0);
    limb(ctx, 398, 480, 438, 104, 26, '#7a4a22');
    ctx.strokeStyle = 'rgba(58,33,16,0.68)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [-7, 5]) {
      ctx.beginPath(); ctx.moveTo(404 + off, 462);
      ctx.quadraticCurveTo(420 + off, 300, 438 + off, 122); ctx.stroke();
    }
    for (const [x, y, r] of [[410, 392, 13], [424, 282, 11], [434, 188, 10]]) {
      shape(ctx, '#9a622e', () => ctx.ellipse(x, y, r, r * 0.72, -0.2, 0, Math.PI * 2), 5);
      ctx.fillStyle = '#5e3a16'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    for (const [x, y] of [[416, 330], [430, 226], [440, 132]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.1);
      shape(ctx, '#6e3f1c', () => ctx.rect(-17, -11, 34, 22), 5);
      ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // Forquilha de galhos segurando a gota d'água da cisterna.
    limb(ctx, 438, 112, 416, 74, 14, '#7a4a22');
    limb(ctx, 438, 112, 462, 76, 14, '#7a4a22');
    const glow = pose === 'shoot' ? 1.22 : 1;
    ctx.fillStyle = 'rgba(110,198,255,0.30)';
    ctx.beginPath(); ctx.ellipse(440, 62, 52 * glow, 58 * glow, 0, 0, Math.PI * 2); ctx.fill();
    shape(ctx, '#35b6e8', () => {
      ctx.moveTo(440, 6);
      ctx.quadraticCurveTo(478, 58, 470, 88);
      ctx.quadraticCurveTo(462, 116, 440, 116);
      ctx.quadraticCurveTo(418, 116, 410, 88);
      ctx.quadraticCurveTo(402, 58, 440, 6);
      ctx.closePath();
    }, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.beginPath(); ctx.ellipse(426, 70, 9, 20, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(10,90,140,0.35)';
    ctx.beginPath(); ctx.ellipse(456, 92, 10, 16, 0.3, 0, Math.PI * 2); ctx.fill();
    star(ctx, 440, 82, pose === 'shoot' ? 17 : 12, '#e8fbff');
    if (pose === 'shoot') {
      ctx.strokeStyle = 'rgba(110,198,255,0.85)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const r of [62, 84]) {
        ctx.beginPath(); ctx.ellipse(440, 70, r, r * 0.82, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      }
      for (const [x, y, r] of [[372, 52, 11], [500, 44, 9], [388, 118, 8], [498, 122, 10], [440, 146, 8]]) {
        shape(ctx, '#6ec6ff', () => {
          ctx.moveTo(x, y - r * 1.7);
          ctx.quadraticCurveTo(x + r, y, x, y + r);
          ctx.quadraticCurveTo(x - r, y, x, y - r * 1.7);
          ctx.closePath();
        }, 4);
      }
    }
    ctx.restore();
  } else if (sanfona) {
    // Sanfona grande fora do corpo, segurada pelas duas mãos: caixa dos
    // baixos à esquerda, teclado à direita e fole sanfonado no meio.
    // O fole abre e fecha de verdade entre os frames idle0/idle1/idle2
    // e abre inteiro no tiro, com notas musicais saindo do instrumento.
    const accTop = 300;
    const accBottom = 466;
    const leftBoxW = 82;
    const rightBoxW = 88;
    const bellowsLeft = accordionLeft + leftBoxW;
    const bellowsRight = accordionRight - rightBoxW;
    ctx.save();
    ctx.translate(kick, pose === 'shoot' ? -5 : 0);
    // Alças de couro ligando o instrumento aos ombros, por cima do gibão.
    limb(ctx, 196, 252, accordionLeft + 34, accTop + 16, 18, '#6e3f1c');
    limb(ctx, 322, 252, accordionRight - 36, accTop + 16, 18, '#6e3f1c');
    // Fole: fundo escuro e dobras alternadas em zigue-zague, que esticam
    // e encolhem conforme a abertura de cada frame.
    shape(ctx, '#5e1c34', () => ctx.rect(bellowsLeft, accTop + 10, bellowsRight - bellowsLeft, accBottom - accTop - 20), 8);
    const folds = Math.max(5, Math.round((bellowsRight - bellowsLeft) / 22));
    const foldW = (bellowsRight - bellowsLeft) / folds;
    for (let i = 0; i < folds; i++) {
      const x = bellowsLeft + i * foldW;
      const inset = i % 2 ? 13 : 3;
      const foldColor = i % 3 === 0 ? '#f2e3c2' : i % 3 === 1 ? '#c23a6b' : '#8e2447';
      shape(ctx, foldColor, () => {
        ctx.moveTo(x, accTop + inset);
        ctx.lineTo(x + foldW, accTop + (i % 2 ? 3 : 13));
        ctx.lineTo(x + foldW, accBottom - (i % 2 ? 3 : 13));
        ctx.lineTo(x, accBottom - inset);
        ctx.closePath();
      }, 5);
      ctx.strokeStyle = 'rgba(255,240,168,0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + foldW * 0.5, accTop + 18);
      ctx.lineTo(x + foldW * 0.5, accBottom - 18);
      ctx.stroke();
    }
    // Trilhos dourados em cima e embaixo do fole.
    shape(ctx, '#d9a441', () => ctx.rect(bellowsLeft - 4, accTop + 2, bellowsRight - bellowsLeft + 8, 15), 5);
    shape(ctx, '#d9a441', () => ctx.rect(bellowsLeft - 4, accBottom - 17, bellowsRight - bellowsLeft + 8, 15), 5);
    // Caixa dos baixos (esquerda): grade dourada, botões e correia da mão.
    shape(ctx, '#a83a5e', () => {
      ctx.moveTo(accordionLeft + 12, accTop);
      ctx.lineTo(accordionLeft + leftBoxW, accTop);
      ctx.lineTo(accordionLeft + leftBoxW, accBottom);
      ctx.lineTo(accordionLeft + 12, accBottom);
      ctx.quadraticCurveTo(accordionLeft - 4, (accTop + accBottom) / 2, accordionLeft + 12, accTop);
      ctx.closePath();
    }, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(accordionLeft + 8, accTop + 12, 12, accBottom - accTop - 24);
    shape(ctx, '#7d2a46', () => ctx.rect(accordionLeft + 18, accTop + 18, 46, accBottom - accTop - 36), 5);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 2; col++) {
        const bx = accordionLeft + 30 + col * 20;
        const by = accTop + 42 + row * 24;
        ctx.fillStyle = row % 2 ? '#f7cf47' : '#fff6da';
        ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    shape(ctx, '#6e3f1c', () => ctx.rect(accordionLeft + 2, accTop + 58, 15, 82), 5);
    star(ctx, accordionLeft + 42, accBottom - 26, 14, '#ffd54f');
    // Caixa do teclado (direita): teclas brancas e pretas bem legíveis.
    shape(ctx, '#c23a6b', () => {
      ctx.moveTo(accordionRight - rightBoxW, accTop);
      ctx.lineTo(accordionRight - 12, accTop);
      ctx.quadraticCurveTo(accordionRight + 4, (accTop + accBottom) / 2, accordionRight - 12, accBottom);
      ctx.lineTo(accordionRight - rightBoxW, accBottom);
      ctx.closePath();
    }, 9);
    shape(ctx, '#fff6da', () => ctx.rect(accordionRight - 64, accTop + 14, 48, accBottom - accTop - 28), 6);
    ctx.strokeStyle = 'rgba(43,22,8,0.62)';
    ctx.lineWidth = 3;
    for (let y = accTop + 32; y < accBottom - 14; y += 18) {
      ctx.beginPath(); ctx.moveTo(accordionRight - 64, y); ctx.lineTo(accordionRight - 16, y); ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      if (i % 3 === 2) continue;
      shape(ctx, '#241610', () => ctx.rect(accordionRight - 64, accTop + 26 + i * 18, 28, 10), 3);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(accordionRight - 13, accTop + 14, 7, accBottom - accTop - 28);
    star(ctx, accordionRight - 78, accTop + 30, 10, '#ffd54f');
    star(ctx, accordionRight - 78, accBottom - 30, 10, '#ffd54f');
    // Cantoneiras de latão nas quatro pontas do instrumento.
    for (const [x, y] of [
      [accordionLeft + 8, accTop + 8],
      [accordionRight - 8, accTop + 8],
      [accordionLeft + 8, accBottom - 8],
      [accordionRight - 8, accBottom - 8],
    ]) {
      shape(ctx, '#f7cf47', () => ctx.arc(x, y, 9, 0, Math.PI * 2), 4);
    }
    // Notas musicais: poucas no fole aberto, festa no tiro.
    const drawNote = (x, y, s, color) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.16);
      shape(ctx, color, () => ctx.ellipse(0, 0, 13, 10, -0.35, 0, Math.PI * 2), 4);
      ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(11, -4); ctx.lineTo(11, -42); ctx.stroke();
      shape(ctx, color, () => {
        ctx.moveTo(11, -42); ctx.quadraticCurveTo(34, -34, 28, -12);
        ctx.quadraticCurveTo(22, -26, 11, -28); ctx.closePath();
      }, 4);
      ctx.restore();
    };
    if (pose === 'shoot') {
      drawNote(58, 286, 1.05, '#ffd54f');
      drawNote(456, 276, 1.15, '#35c4b5');
      drawNote(104, 238, 0.82, '#ff4f9a');
      drawNote(414, 226, 0.9, '#ffd54f');
      ctx.strokeStyle = 'rgba(255,213,79,0.85)';
      ctx.lineWidth = 7; ctx.lineCap = 'round';
      for (const r of [34, 54]) {
        ctx.beginPath(); ctx.arc(256, accTop - 6, r, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
      }
    } else if (pose === 'idle2') {
      drawNote(68, 286, 0.82, '#ffd54f');
      drawNote(446, 280, 0.88, '#35c4b5');
    }
    ctx.restore();
  } else if (canhao) {
    // Canhão bem maior e legível à frente, fora do corpo: silhueta clara
    // separando a peça do mapa, tubo grosso, boca enorme, rodas grandes
    // raiadas e carreta roxa. Rodas e base ficam centradas na célula,
    // sem entrar na pedra; no tiro a peça recua com clarão e fumaça.
    ctx.save();
    ctx.translate(kick, pose === 'shoot' ? -80 : -72);

    // Halo creme da silhueta: faz tubo, boca e rodas saltarem do chão.
    limb(ctx, 118, 402, 414, 292, 150, '#fff3cf');
    shape(ctx, '#fff3cf', () => ctx.ellipse(438, 286, 66, 98, 0.16, 0, Math.PI * 2), 4);
    for (const [x, y, r] of [[178, 424, 82], [348, 438, 68]]) {
      shape(ctx, '#fff3cf', () => ctx.arc(x, y, r + 9, 0, Math.PI * 2), 4);
    }

    // Rabo e laterais da carreta, em roxo/madeira para ler como suporte.
    shape(ctx, '#6d3bbd', () => {
      ctx.moveTo(112, 452); ctx.lineTo(238, 338); ctx.lineTo(354, 366);
      ctx.lineTo(382, 452); ctx.closePath();
    }, 11);
    shape(ctx, '#8a5426', () => {
      ctx.moveTo(150, 452); ctx.lineTo(252, 356); ctx.lineTo(330, 380);
      ctx.lineTo(352, 452); ctx.closePath();
    }, 8);
    ctx.strokeStyle = 'rgba(255,226,170,0.72)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const off of [0, 26, 52]) {
      ctx.beginPath(); ctx.moveTo(176 + off, 438);
      ctx.quadraticCurveTo(244 + off * 0.5, 398, 318 + off * 0.35, 386 + off * 0.25); ctx.stroke();
    }

    // Rodas grandes e claras, com aro escuro, raios grossos e cubo dourado.
    for (const [x, y, r] of [[178, 424, 76], [348, 438, 62]]) {
      shape(ctx, '#a8642e', () => ctx.arc(x, y, r, 0, Math.PI * 2), 12);
      ctx.strokeStyle = '#241610'; ctx.lineWidth = 13;
      ctx.beginPath(); ctx.arc(x, y, r - 7, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 16; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25 + (pose === 'shoot' ? -0.14 : 0);
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(a) * (r - 16), y - Math.sin(a) * (r - 16));
        ctx.lineTo(x + Math.cos(a) * (r - 16), y + Math.sin(a) * (r - 16));
        ctx.stroke();
      }
      shape(ctx, '#fff3cf', () => ctx.arc(x, y, 25, 0, Math.PI * 2), 8);
      shape(ctx, '#d9a441', () => ctx.arc(x, y, 16, 0, Math.PI * 2), 6);
      ctx.fillStyle = '#5e3a16'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }

    // Tubo muito grosso, azul-aço claro, apontado para a frente/direita.
    limb(ctx, 118, 402, 414, 292, 128, '#46586b');
    limb(ctx, 132, 382, 404, 278, 76, '#71869c');
    ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 15; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(154, 366); ctx.lineTo(392, 272); ctx.stroke();
    ctx.strokeStyle = 'rgba(10,18,28,0.42)'; ctx.lineWidth = 17;
    ctx.beginPath(); ctx.moveTo(166, 430); ctx.lineTo(398, 326); ctx.stroke();

    // Culatra redonda bem visível na esquerda.
    shape(ctx, '#71869c', () => ctx.ellipse(112, 404, 52, 58, 0.55, 0, Math.PI * 2), 11);
    shape(ctx, '#aebfd0', () => ctx.arc(82, 428, 30, 0, Math.PI * 2), 9);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath(); ctx.ellipse(72, 416, 9, 16, -0.5, 0, Math.PI * 2); ctx.fill();

    // Anéis de latão largos, impossíveis de confundir com o corpo.
    for (const [x, y, w] of [[218, 366, 122], [306, 334, 114], [382, 306, 104]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.36);
      shape(ctx, '#f2c14e', () => ctx.rect(-17, -w / 2, 34, w), 8);
      ctx.fillStyle = 'rgba(255,248,205,0.9)'; ctx.fillRect(-11, -w / 2 + 7, 9, w - 14);
      ctx.restore();
    }

    // Boca enorme com aro claro e interior preto bem aberto.
    shape(ctx, '#8fa6ba', () => ctx.ellipse(438, 286, 58, 90, 0.16, 0, Math.PI * 2), 12);
    shape(ctx, '#fff3cf', () => ctx.ellipse(444, 286, 45, 76, 0.16, 0, Math.PI * 2), 7);
    shape(ctx, '#090d12', () => ctx.ellipse(448, 286, 34, 64, 0.16, 0, Math.PI * 2), 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(414, 238); ctx.quadraticCurveTo(438, 210, 462, 216); ctx.stroke();

    // Pavio aceso sobre a culatra e alavanca de mira.
    shape(ctx, '#f2c14e', () => ctx.ellipse(190, 330, 20, 15, -0.4, 0, Math.PI * 2), 7);
    ctx.strokeStyle = '#8a5426'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(190, 322); ctx.quadraticCurveTo(172, 292, 190, 270); ctx.stroke();
    star(ctx, 192, 262, pose === 'shoot' ? 22 : 15, '#ff8a3d');
    star(ctx, 192, 262, pose === 'shoot' ? 12 : 8, '#fff3b0');
    limb(ctx, 238, 382, 164, 438, 19, '#6e3f1c');
    shape(ctx, '#f2c14e', () => ctx.arc(160, 442, 17, 0, Math.PI * 2), 7);

    // Balas grandes ao pé da carreta, sem roubar a leitura da peça.
    for (const [x, y, r] of [[92, 466, 27], [132, 474, 23]]) {
      shape(ctx, '#333a42', () => ctx.arc(x, y, r, 0, Math.PI * 2), 8);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(x - 9, y - 11, 8, 5, -0.6, 0, Math.PI * 2); ctx.fill();
    }

    if (pose === 'shoot') {
      // Clarão saindo da boca enorme, anel de choque e fumaça densa.
      star(ctx, 452, 286, 58, '#ffd54f');
      star(ctx, 438, 308, 38, '#ff8a3d');
      star(ctx, 466, 260, 24, '#fff3b0');
      ctx.strokeStyle = 'rgba(255,213,79,0.92)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(452, 292, 68, 90, 0.16, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      for (const [x, y, r] of [[414, 226, 29], [452, 204, 24], [386, 252, 21], [438, 364, 22], [404, 340, 18]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(190,190,190,0.58)';
      for (const [x, y, r] of [[396, 200, 21], [436, 180, 17], [372, 230, 16]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  } else if (curandeira) {
    // Ervas e frasco grandes fora do corpo: maço de ervas medicinais com
    // flores numa mão e frasco de garrafada brilhando na outra. Na cura
    // ela ergue o frasco e espalha cruzes, folhas e anéis verdes.
    const heal = pose === 'shoot';
    const glowPulse = heal ? 1.25 : pose === 'idle2' ? 1.12 : pose === 'idle1' ? 0.92 : 1;
    // Bornal de couro no cinto, com ervas e frasquinhos aparecendo.
    shape(ctx, '#6e3f1c', () => {
      ctx.moveTo(318, 404); ctx.lineTo(378, 404); ctx.lineTo(370, 470);
      ctx.quadraticCurveTo(348, 484, 326, 470); ctx.closePath();
    }, 7);
    shape(ctx, '#8a5426', () => ctx.rect(318, 404, 60, 24), 6);
    ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(348, 420, 8, 0, Math.PI * 2); ctx.fill();
    for (const [x, y, c] of [[332, 396, '#35b6e8'], [352, 390, '#7ee787'], [368, 398, '#ff8ac2']]) {
      shape(ctx, c, () => ctx.ellipse(x, y, 11, 18, 0, 0, Math.PI * 2), 5);
      shape(ctx, '#c98a2e', () => ctx.rect(x - 6, y - 27, 12, 11), 4);
    }

    // Maço grande de ervas à esquerda, folhas e flores bem legíveis.
    ctx.save();
    ctx.translate(0, heal ? -8 : pose === 'idle2' ? -4 : 0);
    ctx.translate(128, 352); ctx.scale(1.16, 1.16); ctx.translate(-128, -352);
    const leaf = (x, y, len, wid, angle, color) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      shape(ctx, color, () => {
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(wid, -len * 0.45, 0, -len);
        ctx.quadraticCurveTo(-wid, -len * 0.45, 0, 0);
        ctx.closePath();
      }, 6);
      ctx.strokeStyle = 'rgba(220,255,210,0.82)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(3, -len * 0.55, 0, -len + 12); ctx.stroke();
      ctx.restore();
    };
    for (const [x, y, len, wid, a, c] of [
      [118, 348, 150, 34, -0.72, '#1f7a3a'], [124, 350, 172, 38, -0.38, '#2fa84f'],
      [130, 352, 184, 40, -0.05, '#43c465'], [136, 350, 168, 37, 0.30, '#2fa84f'],
      [142, 348, 142, 33, 0.62, '#1f7a3a'], [112, 344, 118, 30, -1.02, '#43c465'],
      [148, 344, 116, 30, 0.92, '#35b657'],
    ]) leaf(x, y, len, wid, a, c);
    // Caules amarrados e laço de palha na mão.
    for (const off of [-18, -8, 2, 12, 22]) {
      limb(ctx, 128 + off, 326, 130 + off * 0.35, 392, 9, '#2e7d32');
    }
    shape(ctx, '#d9a441', () => ctx.ellipse(130, 356, 42, 20, -0.08, 0, Math.PI * 2), 7);
    shape(ctx, '#f2c14e', () => ctx.ellipse(104, 374, 24, 13, 0.65, 0, Math.PI * 2), 6);
    shape(ctx, '#f2c14e', () => ctx.ellipse(158, 374, 24, 13, -0.65, 0, Math.PI * 2), 6);
    // Flores do sertão no maço.
    for (const [x, y, c] of enemy ? [[58, 238, '#6a1b9a'], [104, 196, '#8e1f1f'], [154, 214, '#6a1b9a'], [196, 258, '#4a0f1c'], [82, 292, '#311b92']] : [[58, 238, '#ff8ac2'], [104, 196, '#ffd54f'], [154, 214, '#ff8ac2'], [196, 258, '#fff3b0'], [82, 292, '#c39bff']]) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        shape(ctx, c, () => ctx.ellipse(x + Math.cos(a) * 15, y + Math.sin(a) * 15, 14, 10, a, 0, Math.PI * 2), 4);
      }
      shape(ctx, '#f7cf47', () => ctx.arc(x, y, 9, 0, Math.PI * 2), 4);
    }
    ctx.restore();

    // Frasco grande de garrafada à direita, erguido na cura.
    ctx.save();
    ctx.translate(heal ? 4 : 0, heal ? -34 : pose === 'idle2' ? -12 : 0);
    ctx.translate(414, 304); ctx.scale(1.18, 1.18); ctx.translate(-414, -304);
    ctx.fillStyle = `rgba(126,231,135,${heal ? 0.34 : 0.22})`;
    ctx.beginPath(); ctx.ellipse(414, 292, 78 * glowPulse, 92 * glowPulse, 0, 0, Math.PI * 2); ctx.fill();
    // Corpo redondo de vidro verde, líquido, bolhas e brilho.
    shape(ctx, enemy ? '#c39bff' : '#9be7c4', () => ctx.ellipse(414, 316, 62, 72, 0, 0, Math.PI * 2), 10);
    shape(ctx, enemy ? '#6a1b9a' : '#1fae62', () => {
      ctx.moveTo(360, 306);
      ctx.quadraticCurveTo(414, 282, 468, 306);
      ctx.quadraticCurveTo(466, 374, 414, 386);
      ctx.quadraticCurveTo(362, 374, 360, 306);
      ctx.closePath();
    }, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath(); ctx.ellipse(382, 292, 13, 34, -0.35, 0, Math.PI * 2); ctx.fill();
    for (const [x, y, r] of [[392, 344, 9], [424, 326, 7], [442, 356, 10], [404, 366, 6], [448, 318, 5]]) {
      ctx.fillStyle = 'rgba(225,255,225,0.82)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(20,100,55,0.55)'; ctx.lineWidth = 3; ctx.stroke();
    }
    // Ervas dentro do líquido e rótulo com cruz de cura.
    for (const [x, y, a] of [[386, 352, -0.5], [414, 362, 0], [442, 350, 0.5]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      shape(ctx, '#7ee787', () => {
        ctx.moveTo(0, 18); ctx.quadraticCurveTo(18, -8, 0, -34);
        ctx.quadraticCurveTo(-18, -8, 0, 18); ctx.closePath();
      }, 5);
      ctx.restore();
    }
    shape(ctx, '#fff6da', () => ctx.ellipse(414, 322, 34, 30, 0, 0, Math.PI * 2), 6);
    shape(ctx, enemy ? '#6a1b9a' : '#1fae62', () => {
      ctx.rect(406, 302, 16, 42); ctx.rect(393, 315, 42, 16);
    }, 5);
    // Gargalo, anel de latão, rolha e cordão com folha.
    shape(ctx, '#9be7c4', () => {
      ctx.moveTo(390, 268); ctx.lineTo(394, 214); ctx.lineTo(434, 214); ctx.lineTo(438, 268);
      ctx.quadraticCurveTo(414, 282, 390, 268); ctx.closePath();
    }, 9);
    shape(ctx, '#1fae62', () => ctx.rect(396, 232, 36, 38), 5);
    shape(ctx, '#d9a441', () => ctx.rect(386, 202, 56, 22), 7);
    shape(ctx, '#c98a2e', () => {
      ctx.moveTo(392, 204); ctx.lineTo(398, 158); ctx.quadraticCurveTo(414, 146, 430, 158);
      ctx.lineTo(436, 204); ctx.closePath();
    }, 8);
    ctx.strokeStyle = 'rgba(94,58,22,0.72)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const y of [172, 188]) {
      ctx.beginPath(); ctx.moveTo(398, y); ctx.quadraticCurveTo(414, y + 7, 430, y); ctx.stroke();
    }
    ctx.strokeStyle = '#6e3f1c'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(390, 218); ctx.quadraticCurveTo(414, 240, 438, 218); ctx.stroke();
    shape(ctx, '#43c465', () => {
      ctx.moveTo(438, 224); ctx.quadraticCurveTo(468, 214, 474, 240);
      ctx.quadraticCurveTo(452, 254, 438, 224); ctx.closePath();
    }, 5);
    star(ctx, 414, 322, heal ? 15 : 10, '#eaffea');
    ctx.restore();

    // Animação de cura: cruzes, folhas e anéis subindo do frasco/ervas.
    const drawCross = (x, y, s, color) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      shape(ctx, color, () => { ctx.rect(-7, -22, 14, 44); ctx.rect(-22, -7, 44, 14); }, 5);
      ctx.restore();
    };
    if (heal) {
      ctx.strokeStyle = 'rgba(126,231,135,0.9)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      for (const r of [58, 86]) {
        ctx.beginPath(); ctx.ellipse(414, 258, r, r * 0.78, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      }
      drawCross(330, 176, 1.05, '#7ee787');
      drawCross(478, 190, 0.9, '#b8ffd9');
      drawCross(414, 118, 1.2, '#eaffea');
      drawCross(104, 150, 0.82, '#7ee787');
      for (const [x, y, a] of [[286, 220, -0.6], [492, 286, 0.7], [356, 132, 0.25], [154, 132, -0.3]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        shape(ctx, '#43c465', () => {
          ctx.moveTo(0, 24); ctx.quadraticCurveTo(24, -4, 0, -38);
          ctx.quadraticCurveTo(-24, -4, 0, 24); ctx.closePath();
        }, 5);
        ctx.restore();
      }
      star(ctx, 252, 178, 17, '#eaffea');
      star(ctx, 472, 126, 14, '#7ee787');
    } else if (pose === 'idle2') {
      drawCross(468, 206, 0.68, '#b8ffd9');
      star(ctx, 356, 214, 12, '#eaffea');
      star(ctx, 96, 176, 10, '#7ee787');
    } else if (pose === 'idle0') {
      star(ctx, 462, 224, 10, '#eaffea');
    }
  } else if (cabra) {
    // Peixeira grande fora do corpo: lâmina larga e curva erguida, cabo
    // de madeira e bainha no cinto — jagunço básico se lê pela peixeira.
    shape(ctx, '#6e3f1c', () => {
      ctx.moveTo(330, 404); ctx.lineTo(372, 404); ctx.lineTo(362, 474);
      ctx.quadraticCurveTo(346, 486, 334, 470); ctx.closePath();
    }, 7);
    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -14 : pose.startsWith('walk') ? -6 : 0);
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(368, 300);
      ctx.quadraticCurveTo(430, 196, 492, 138);
      ctx.quadraticCurveTo(478, 230, 420, 322);
      ctx.quadraticCurveTo(392, 336, 368, 300);
      ctx.closePath();
    }, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(398, 292); ctx.quadraticCurveTo(440, 214, 478, 162); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,107,122,0.65)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(384, 306); ctx.quadraticCurveTo(432, 238, 470, 176); ctx.stroke();
    shape(ctx, '#d9a441', () => ctx.ellipse(366, 308, 30, 15, -0.72, 0, Math.PI * 2), 7);
    limb(ctx, 362, 314, 330, 356, 30, '#7a4a22');
    ctx.strokeStyle = 'rgba(58,33,16,0.7)'; ctx.lineWidth = 5;
    for (const off of [-12, 0, 12]) {
      ctx.beginPath(); ctx.moveTo(344 + off, 330); ctx.lineTo(334 + off, 352); ctx.stroke();
    }
    shape(ctx, '#c98a2e', () => ctx.arc(326, 362, 16, 0, Math.PI * 2), 7);
    if (pose === 'shoot' || pose.startsWith('walk')) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const [x1, y1, x2, y2] of [[404, 150, 448, 132], [392, 196, 438, 184], [386, 244, 424, 238]]) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
    ctx.restore();
    // Peixeira menor na outra mão, para baixo.
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(142, 344); ctx.quadraticCurveTo(88, 386, 60, 446);
      ctx.quadraticCurveTo(110, 426, 156, 374); ctx.closePath();
    }, 7);
    limb(ctx, 148, 352, 166, 326, 18, '#7a4a22');
  } else if (couraceiro) {
    // Escudo de couraça enorme à frente, fora do corpo: placas de couro
    // e ferro com rebites, estrela e borda reforçada. É o blindado.
    ctx.save(); ctx.translate(kick * 0.4, pose === 'hit' ? 4 : 0);
    shape(ctx, '#46586b', () => {
      ctx.moveTo(316, 210);
      ctx.quadraticCurveTo(414, 196, 462, 248);
      ctx.lineTo(452, 408);
      ctx.quadraticCurveTo(414, 472, 368, 486);
      ctx.quadraticCurveTo(322, 472, 306, 408);
      ctx.lineTo(298, 252);
      ctx.quadraticCurveTo(302, 222, 316, 210);
      ctx.closePath();
    }, 12);
    shape(ctx, '#453f3a', () => {
      ctx.moveTo(330, 236);
      ctx.quadraticCurveTo(402, 226, 436, 262);
      ctx.lineTo(430, 398);
      ctx.quadraticCurveTo(404, 446, 372, 456);
      ctx.quadraticCurveTo(338, 444, 330, 398);
      ctx.lineTo(324, 264);
      ctx.closePath();
    }, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(344, 262); ctx.quadraticCurveTo(344, 356, 356, 420); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,30,42,0.5)'; ctx.lineWidth = 7;
    for (const y of [300, 362]) {
      ctx.beginPath(); ctx.moveTo(330, y); ctx.quadraticCurveTo(382, y + 16, 434, y); ctx.stroke();
    }
    for (const [x, y] of [[336, 252], [382, 240], [428, 262], [334, 410], [382, 432], [426, 404]]) {
      ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#fff0a8'; ctx.beginPath(); ctx.arc(x - 3, y - 3, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    star(ctx, 382, 338, 42, '#d9e6f2');
    star(ctx, 382, 338, 22, '#f7cf47');
    if (pose === 'hit') {
      star(ctx, 452, 286, 30, '#ffd54f');
      star(ctx, 438, 322, 18, '#fff3b0');
    }
    ctx.restore();
    // Peixeira curta aparecendo do outro lado do escudo.
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(150, 340); ctx.quadraticCurveTo(96, 380, 68, 438);
      ctx.quadraticCurveTo(116, 420, 162, 370); ctx.closePath();
    }, 7);
    limb(ctx, 156, 348, 174, 322, 18, '#7a4a22');
  } else if (corredor) {
    // Dinamite grande fora do corpo: feixe de bananas vermelhas erguido,
    // pavio aceso faíscando e caixa de fósforos na outra mão.
    ctx.save(); ctx.translate(0, pose.startsWith('walk') ? -10 : pose === 'shoot' ? -16 : 0);
    for (const [x, y, a] of [[384, 252, -0.16], [420, 244, 0.02], [456, 252, 0.18]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      shape(ctx, '#d93a2b', () => ctx.rect(-27, -104, 54, 208), 9);
      ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fillRect(-19, -96, 13, 192);
      ctx.fillStyle = 'rgba(90,10,5,0.34)'; ctx.fillRect(10, -96, 13, 192);
      shape(ctx, '#fff6da', () => ctx.ellipse(0, -104, 27, 14, 0, 0, Math.PI * 2), 7);
      shape(ctx, '#fff6da', () => ctx.ellipse(0, 104, 27, 14, 0, 0, Math.PI * 2), 7);
      ctx.restore();
    }
    for (const y of [206, 292]) {
      shape(ctx, '#5e3a16', () => ctx.rect(348, y, 144, 30), 8);
      ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(420, y + 15, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
    }
    shape(ctx, '#fff6da', () => ctx.ellipse(420, 250, 34, 34, 0, 0, Math.PI * 2), 7);
    star(ctx, 420, 250, 24, '#ff6229');
    // Pavios torcidos subindo e faísca grande no topo.
    ctx.strokeStyle = '#5e3a16'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    for (const x of [384, 420, 456]) {
      ctx.beginPath(); ctx.moveTo(x, 140);
      ctx.quadraticCurveTo(x - 12, 104, 420, 88); ctx.stroke();
    }
    star(ctx, 420, 76, pose.startsWith('walk') || pose === 'shoot' ? 34 : 24, '#ff8a3d');
    star(ctx, 420, 76, 18, '#fff3b0');
    star(ctx, 468, 104, 14, '#ffd54f');
    star(ctx, 374, 108, 12, '#ffd54f');
    ctx.restore();
    // Caixa de fósforos na mão esquerda.
    ctx.save(); ctx.translate(126, 356); ctx.rotate(-0.22);
    shape(ctx, '#f2c14e', () => ctx.rect(-44, -30, 88, 60), 8);
    shape(ctx, '#d93a2b', () => ctx.rect(-44, -30, 88, 20), 6);
    star(ctx, 0, 12, 17, '#ff6229');
    ctx.restore();
    limb(ctx, 150, 330, 176, 306, 13, '#d9b878');
    shape(ctx, '#ff8a3d', () => ctx.ellipse(182, 300, 12, 17, 0.4, 0, Math.PI * 2), 5);
  } else if (bacamarte) {
    // Bacamarte grande fora do corpo: coronha curta e grossa, cano curto
    // de ferro, boca larga em sino, cintas de latão, vareta e fecho.
    // Chifre de pólvora pendurado no cinto, do lado oposto da arma.
    shape(ctx, '#a8642e', () => {
      ctx.moveTo(150, 414);
      ctx.quadraticCurveTo(104, 424, 112, 466);
      ctx.quadraticCurveTo(142, 478, 168, 446);
      ctx.quadraticCurveTo(176, 424, 150, 414);
      ctx.closePath();
    }, 7);
    ctx.strokeStyle = 'rgba(255,226,170,0.75)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(132, 426); ctx.quadraticCurveTo(124, 448, 140, 462); ctx.stroke();
    shape(ctx, '#5e3a16', () => ctx.ellipse(158, 416, 17, 11, -0.35, 0, Math.PI * 2), 5);
    ctx.strokeStyle = '#3a2410';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(158, 410); ctx.quadraticCurveTo(176, 398, 196, 404); ctx.stroke();

    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -7 : 0);
    // Coronha robusta com veio de madeira e soleira de latão.
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(176, 392); ctx.lineTo(326, 272); ctx.lineTo(362, 304);
      ctx.lineTo(266, 414); ctx.lineTo(204, 414); ctx.closePath();
    }, 10);
    ctx.strokeStyle = 'rgba(58,33,16,0.68)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [0, 17, 34]) {
      ctx.beginPath(); ctx.moveTo(224 + off, 384 - off * 0.35);
      ctx.quadraticCurveTo(282, 338 - off * 0.45, 334, 300 - off * 0.25); ctx.stroke();
    }
    shape(ctx, '#c98a2e', () => {
      ctx.moveTo(176, 392); ctx.lineTo(204, 414); ctx.lineTo(230, 406); ctx.lineTo(210, 366); ctx.closePath();
    }, 6);
    // Fuste sob o cano e vareta de carregar.
    shape(ctx, '#9a622e', () => {
      ctx.moveTo(312, 282); ctx.lineTo(424, 206); ctx.lineTo(444, 236); ctx.lineTo(344, 322); ctx.closePath();
    }, 8);
    limb(ctx, 342, 326, 452, 240, 10, '#c9a45e');
    shape(ctx, '#8a6a34', () => ctx.ellipse(456, 238, 13, 10, -0.65, 0, Math.PI * 2), 5);
    // Cano curto e grosso, com brilho e cintas de latão.
    limb(ctx, 344, 282, 456, 188, 42, '#333a42');
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(360, 264); ctx.lineTo(448, 192); ctx.stroke();
    for (const [x, y] of [[374, 258], [416, 222]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.72);
      shape(ctx, '#d9a441', () => ctx.rect(-10, -24, 20, 48), 5);
      ctx.fillStyle = 'rgba(255,240,168,0.75)'; ctx.fillRect(-6, -20, 5, 40);
      ctx.restore();
    }
    // Boca larga em sino, assinatura do bacamarte, bem fora do corpo.
    shape(ctx, '#454e59', () => {
      ctx.moveTo(432, 164); ctx.lineTo(492, 122); ctx.lineTo(508, 204); ctx.lineTo(452, 232); ctx.closePath();
    }, 9);
    shape(ctx, '#59636e', () => ctx.ellipse(492, 166, 27, 46, 0.42, 0, Math.PI * 2), 9);
    shape(ctx, '#171b20', () => ctx.ellipse(495, 166, 17, 34, 0.42, 0, Math.PI * 2), 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(448, 184); ctx.quadraticCurveTo(474, 156, 488, 134); ctx.stroke();
    // Fecho, cão e guarda-mato.
    shape(ctx, '#22262c', () => ctx.rect(336, 268, 42, 26), 6);
    ctx.strokeStyle = '#22262c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(350, 268); ctx.quadraticCurveTo(338, 240, 356, 232); ctx.stroke();
    shape(ctx, '#59636e', () => ctx.arc(362, 252, 12, 0, Math.PI * 2), 5);
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(326, 332, 20, 0.15, Math.PI * 1.3); ctx.stroke();
    if (pose === 'shoot') {
      // Clarão enorme e nuvem de pólvora negra: recuo e fumaça do tiro.
      star(ctx, 484, 160, 40, '#ffd54f');
      star(ctx, 470, 176, 27, '#ff8a3d');
      star(ctx, 494, 142, 18, '#fff3b0');
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      for (const [x, y, r] of [[452, 128, 24], [486, 108, 19], [424, 142, 16], [466, 214, 17]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(190,190,190,0.55)';
      for (const [x, y, r] of [[438, 104, 17], [472, 86, 13]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  } else if (luneta) {
    // Rifle de luneta grande fora do corpo: coronha longa com apoio de
    // bochecha, ferrolho, carregador, bipé e luneta enorme com lente azul
    // brilhando no topo — a assinatura do atirador, legível de longe.
    // Bolsa de munição e binóculo pendurados no cinto.
    shape(ctx, '#5e4a26', () => ctx.rect(140, 402, 46, 56), 7);
    shape(ctx, '#7a6234', () => ctx.rect(140, 402, 46, 20), 6);
    ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(163, 412, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2c12'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(150, 402); ctx.quadraticCurveTo(196, 372, 232, 398); ctx.stroke();
    for (const bx of [196, 226]) {
      shape(ctx, '#333a42', () => ctx.rect(bx, 392, 26, 44), 6);
      shape(ctx, '#6ec6ff', () => ctx.ellipse(bx + 13, 398, 9, 6, 0, 0, Math.PI * 2), 4);
    }
    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -6 : 0);
    // Coronha longa de madeira com veio, soleira e apoio de bochecha.
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(196, 384); ctx.lineTo(336, 268); ctx.lineTo(368, 296);
      ctx.lineTo(292, 398); ctx.lineTo(232, 404); ctx.closePath();
    }, 10);
    ctx.strokeStyle = 'rgba(58,33,16,0.68)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [0, 17, 34]) {
      ctx.beginPath(); ctx.moveTo(232 + off, 384 - off * 0.42);
      ctx.quadraticCurveTo(292, 330 - off * 0.5, 344, 286 - off * 0.3); ctx.stroke();
    }
    shape(ctx, '#c98a2e', () => {
      ctx.moveTo(196, 384); ctx.lineTo(232, 404); ctx.lineTo(256, 392); ctx.lineTo(232, 344); ctx.closePath();
    }, 6);
    shape(ctx, '#9a622e', () => {
      ctx.moveTo(258, 330); ctx.lineTo(330, 274); ctx.lineTo(348, 292); ctx.lineTo(286, 352); ctx.closePath();
    }, 6);
    // Fuste longo sob o cano e carregador curvo.
    shape(ctx, '#9a622e', () => {
      ctx.moveTo(330, 276); ctx.lineTo(424, 214); ctx.lineTo(442, 240); ctx.lineTo(358, 306); ctx.closePath();
    }, 8);
    shape(ctx, '#454e59', () => {
      ctx.moveTo(330, 316); ctx.lineTo(366, 292); ctx.lineTo(384, 340);
      ctx.quadraticCurveTo(360, 362, 340, 348); ctx.closePath();
    }, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(348, 312); ctx.quadraticCurveTo(360, 330, 368, 344); ctx.stroke();
    // Cano bem longo e fino de atirador, com freio de boca.
    limb(ctx, 404, 228, 500, 138, 17, '#333a42');
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(420, 214); ctx.lineTo(492, 146); ctx.stroke();
    limb(ctx, 472, 164, 504, 132, 26, '#454e59');
    for (const off of [0, 14]) {
      ctx.strokeStyle = '#171b20'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(478 + off, 150 - off); ctx.lineTo(490 + off, 164 - off); ctx.stroke();
    }
    shape(ctx, '#171b20', () => ctx.ellipse(506, 130, 10, 15, 0.72, 0, Math.PI * 2), 5);
    // Bipé aberto sob o fuste.
    ctx.strokeStyle = '#22262c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(414, 252); ctx.lineTo(392, 330); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(424, 244); ctx.lineTo(452, 318); ctx.stroke();
    shape(ctx, '#59636e', () => ctx.arc(418, 248, 13, 0, Math.PI * 2), 6);
    for (const [fx, fy] of [[392, 334], [452, 322]]) {
      shape(ctx, '#333a42', () => ctx.ellipse(fx, fy, 18, 9, 0, 0, Math.PI * 2), 5);
    }
    // Luneta enorme no topo: tubo, torres de ajuste, ocular e objetiva
    // com lente azul brilhando — tem que se ver de longe.
    ctx.strokeStyle = '#22262c'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(348, 252); ctx.lineTo(360, 222); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(398, 218); ctx.lineTo(406, 190); ctx.stroke();
    limb(ctx, 312, 206, 446, 118, 40, '#22262c');
    ctx.strokeStyle = 'rgba(255,255,255,0.40)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(328, 190); ctx.lineTo(436, 122); ctx.stroke();
    shape(ctx, '#333a42', () => ctx.ellipse(368, 196, 20, 15, -0.6, 0, Math.PI * 2), 6);
    shape(ctx, '#59636e', () => ctx.arc(368, 188, 10, 0, Math.PI * 2), 5);
    shape(ctx, '#333a42', () => ctx.ellipse(398, 176, 17, 13, -0.6, 0, Math.PI * 2), 6);
    // Ocular (perto do olho) e objetiva grande com lente azul.
    shape(ctx, '#171b20', () => ctx.ellipse(306, 212, 20, 28, 0.6, 0, Math.PI * 2), 7);
    shape(ctx, '#2a4a6e', () => ctx.ellipse(302, 214, 11, 18, 0.6, 0, Math.PI * 2), 4);
    shape(ctx, '#171b20', () => ctx.ellipse(454, 114, 31, 43, 0.6, 0, Math.PI * 2), 8);
    shape(ctx, '#3a9ad9', () => ctx.ellipse(458, 112, 21, 33, 0.6, 0, Math.PI * 2), 5);
    shape(ctx, '#bfe9ff', () => ctx.ellipse(450, 98, 9, 16, 0.6, 0, Math.PI * 2), 3);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(464, 94, 6, 0, Math.PI * 2); ctx.fill();
    // Brilho da lente: estrela no idle e clarão no tiro.
    if (pose === 'shoot') {
      star(ctx, 508, 124, 38, '#ffd54f');
      star(ctx, 492, 140, 22, '#ff8a3d');
      star(ctx, 462, 94, 20, '#bfe9ff');
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (const [x, y, r] of [[478, 100, 18], [504, 88, 13], [452, 108, 12]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (pose !== 'death') {
      star(ctx, 468, 92, 15, '#eaf7ff');
    }
    // Ferrolho com bola e guarda-mato.
    shape(ctx, '#22262c', () => ctx.rect(348, 244, 38, 22), 6);
    ctx.strokeStyle = '#22262c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(372, 262); ctx.quadraticCurveTo(392, 282, 384, 300); ctx.stroke();
    shape(ctx, '#59636e', () => ctx.arc(384, 304, 12, 0, Math.PI * 2), 5);
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(330, 330, 18, 0.2, Math.PI * 1.35); ctx.stroke();
    ctx.restore();
  } else if (lampiao) {
    // Lampião aceso enorme brilhando fora do corpo, erguido alto na mão
    // esquerda ao lado da cabeça, e rifle grande na direita: a assinatura
    // inconfundível do Rei do Cangaço. A chama
    // tremula entre os frames idle (muda altura, inclinação e brilho) e
    // no tiro o lampião levanta, espalha fagulhas e o rifle recua com
    // clarão — nada de papel parado.
    const flameSway = pose === 'idle2' ? 9 : pose === 'idle1' ? -7 : pose === 'walk0' ? 7 : pose === 'walk1' ? -7 : pose === 'shoot' ? 12 : 0;
    const flameH = pose === 'shoot' ? 1.22 : pose === 'idle2' ? 1.12 : pose === 'idle1' ? 0.9 : 1;
    const lampLift = pose === 'shoot' ? -22 : pose === 'idle2' ? -10 : 0;
    const lampCx = 98;
    const lampTop = 158 + lampLift;
    const lampBottom = 408 + lampLift;

    // Rifle grande à direita, com acabamento dourado de rei.
    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -6 : 0);
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(238, 392); ctx.lineTo(352, 282); ctx.lineTo(382, 308);
      ctx.lineTo(302, 408); ctx.lineTo(258, 414); ctx.closePath();
    }, 10);
    ctx.strokeStyle = 'rgba(58,33,16,0.68)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [0, 17, 34]) {
      ctx.beginPath(); ctx.moveTo(260 + off, 398 - off * 0.42);
      ctx.quadraticCurveTo(312, 344 - off * 0.5, 360, 300 - off * 0.3); ctx.stroke();
    }
    shape(ctx, '#f2c14e', () => {
      ctx.moveTo(238, 392); ctx.lineTo(258, 414); ctx.lineTo(282, 402); ctx.lineTo(258, 360); ctx.closePath();
    }, 6);
    star(ctx, 292, 372, 15, '#ffd54f');
    shape(ctx, '#9a622e', () => {
      ctx.moveTo(346, 288); ctx.lineTo(414, 240); ctx.lineTo(432, 264); ctx.lineTo(372, 314); ctx.closePath();
    }, 8);
    limb(ctx, 402, 252, 500, 154, 22, '#333a42');
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(420, 236); ctx.lineTo(492, 166); ctx.stroke();
    limb(ctx, 478, 172, 506, 144, 15, '#59636e');
    shape(ctx, '#171b20', () => ctx.ellipse(508, 142, 10, 16, 0.72, 0, Math.PI * 2), 5);
    for (const [x, y] of [[386, 274], [430, 238]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.72);
      shape(ctx, '#f2c14e', () => ctx.rect(-9, -20, 18, 40), 5);
      ctx.restore();
    }
    shape(ctx, '#22262c', () => ctx.rect(368, 256, 36, 22), 6);
    ctx.strokeStyle = '#22262c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(486, 160); ctx.lineTo(494, 138); ctx.stroke();
    ctx.beginPath(); ctx.arc(348, 342, 18, 0.2, Math.PI * 1.35); ctx.stroke();
    shape(ctx, '#59636e', () => ctx.arc(384, 286, 13, 0, Math.PI * 2), 5);
    // Peixeira grande no cinto, do lado do rifle.
    shape(ctx, '#cfd8e3', () => {
      ctx.moveTo(356, 420); ctx.quadraticCurveTo(410, 442, 438, 486);
      ctx.quadraticCurveTo(392, 480, 348, 446); ctx.closePath();
    }, 7);
    limb(ctx, 342, 414, 364, 402, 17, '#6e3f1c');
    if (pose === 'shoot') {
      star(ctx, 500, 142, 40, '#ffd54f');
      star(ctx, 484, 158, 24, '#ff8a3d');
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      for (const [x, y, r] of [[468, 118, 21], [496, 102, 15], [444, 132, 14]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // Halo quente do lampião, respirando com a chama.
    const halo = pose === 'shoot' ? 1.28 : pose === 'idle2' ? 1.14 : pose === 'idle1' ? 0.94 : 1;
    ctx.fillStyle = 'rgba(255,170,32,0.44)';
    ctx.beginPath(); ctx.ellipse(lampCx, (lampTop + lampBottom) / 2, 102 * halo, 150 * halo, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,226,140,0.42)';
    ctx.beginPath(); ctx.ellipse(lampCx, (lampTop + lampBottom) / 2, 80 * halo, 120 * halo, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,205,0.42)';
    ctx.beginPath(); ctx.ellipse(lampCx, (lampTop + lampBottom) / 2, 56 * halo, 88 * halo, 0, 0, Math.PI * 2); ctx.fill();
    if (pose === 'shoot' || pose === 'idle2') {
      ctx.strokeStyle = 'rgba(255,213,79,0.9)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const r of [96, 118]) {
        ctx.beginPath(); ctx.ellipse(lampCx, (lampTop + lampBottom) / 2, r * halo, r * 1.16 * halo, 0, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
      }
    }

    // Alça de ferro até a mão erguida e argola de pendurar.
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 19; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(154, 218 + lampLift * 0.4);
    ctx.quadraticCurveTo(118, 132 + lampLift, lampCx, lampTop - 30); ctx.stroke();
    ctx.strokeStyle = '#4a3a20'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(154, 218 + lampLift * 0.4);
    ctx.quadraticCurveTo(118, 132 + lampLift, lampCx, lampTop - 30); ctx.stroke();
    shape(ctx, '#d9a441', () => ctx.arc(154, 216 + lampLift * 0.4, 19, 0, Math.PI * 2), 7);
    shape(ctx, '#fff3cf', () => ctx.arc(154, 216 + lampLift * 0.4, 9, 0, Math.PI * 2), 4);

    // Chaminé/tampa com respiros e chapéu do lampião.
    shape(ctx, '#8a5a1e', () => {
      ctx.moveTo(lampCx - 74, lampTop + 20); ctx.lineTo(lampCx - 40, lampTop - 30);
      ctx.lineTo(lampCx + 40, lampTop - 30); ctx.lineTo(lampCx + 74, lampTop + 20);
      ctx.quadraticCurveTo(lampCx, lampTop + 38, lampCx - 74, lampTop + 20); ctx.closePath();
    }, 10);
    shape(ctx, '#f2c14e', () => ctx.ellipse(lampCx, lampTop - 32, 45, 17, 0, 0, Math.PI * 2), 8);
    for (const off of [-40, -20, 0, 20, 40]) {
      ctx.fillStyle = '#3a2410';
      ctx.beginPath(); ctx.ellipse(lampCx + off, lampTop + 4, 6, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,248,205,0.85)';
    ctx.beginPath(); ctx.ellipse(lampCx - 28, lampTop - 8, 22, 8, -0.45, 0, Math.PI * 2); ctx.fill();

    // Vidro bojudo aceso: camadas quentes, brilho e chama tremulando.
    shape(ctx, '#ffd76a', () => {
      ctx.moveTo(lampCx - 56, lampTop + 30);
      ctx.quadraticCurveTo(lampCx - 84, lampTop + 112, lampCx - 66, lampBottom - 46);
      ctx.quadraticCurveTo(lampCx, lampBottom - 24, lampCx + 66, lampBottom - 46);
      ctx.quadraticCurveTo(lampCx + 84, lampTop + 112, lampCx + 56, lampTop + 30);
      ctx.quadraticCurveTo(lampCx, lampTop + 48, lampCx - 56, lampTop + 30);
      ctx.closePath();
    }, 10);
    ctx.fillStyle = 'rgba(255,122,20,0.56)';
    ctx.beginPath(); ctx.ellipse(lampCx, lampBottom - 96, 62, 80, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath(); ctx.ellipse(lampCx - 42, lampTop + 98, 14, 56, 0.18, 0, Math.PI * 2); ctx.fill();
    // Pavio e chama em três camadas, inclinando a cada frame.
    shape(ctx, '#3a2410', () => ctx.rect(lampCx - 7, lampBottom - 62, 14, 28), 4);
    const flameBase = lampBottom - 58;
    const flame = (w, h, color, sway) => {
      shape(ctx, color, () => {
        ctx.moveTo(lampCx, flameBase);
        ctx.quadraticCurveTo(lampCx - w, flameBase - h * 0.42, lampCx + sway, flameBase - h);
        ctx.quadraticCurveTo(lampCx + w, flameBase - h * 0.42, lampCx, flameBase);
        ctx.closePath();
      }, 5);
    };
    flame(56, 154 * flameH, '#ff5a00', flameSway);
    flame(40, 122 * flameH, '#ff9e00', flameSway * 0.8);
    flame(23, 84 * flameH, '#fff8d6', flameSway * 0.55);
    star(ctx, lampCx + flameSway, flameBase - 130 * flameH, pose === 'shoot' ? 22 : 15, '#fff8d6');
    // Fagulhas subindo da chama.
    for (const [dx, dy, r] of [[-44, -118, 7], [42, -132, 6], [-24, -152, 5], [28, -96, 5]]) {
      const lift = pose === 'shoot' ? 18 : pose === 'idle2' ? 10 : 0;
      shape(ctx, '#ffd54f', () => ctx.arc(lampCx + dx + flameSway * 0.4, flameBase + dy - lift, r, 0, Math.PI * 2), 3);
    }

    // Armação de latão: montantes laterais, travessas e rebites.
    for (const side of [-1, 1]) {
      limb(ctx, lampCx + side * 68, lampTop + 24, lampCx + side * 72, lampBottom - 30, 17, '#8a5a1e');
      ctx.strokeStyle = 'rgba(255,240,168,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lampCx + side * 64, lampTop + 38);
      ctx.lineTo(lampCx + side * 68, lampBottom - 46); ctx.stroke();
      for (const y of [lampTop + 62, lampTop + 128, lampBottom - 72]) {
        shape(ctx, '#f2c14e', () => ctx.arc(lampCx + side * 70, y, 9, 0, Math.PI * 2), 4);
      }
    }
    shape(ctx, '#d9a441', () => ctx.rect(lampCx - 76, lampTop + 22, 152, 20), 8);
    shape(ctx, '#d9a441', () => ctx.rect(lampCx - 78, lampBottom - 52, 156, 22), 8);

    // Tanque de querosene, botão do pavio e base larga.
    shape(ctx, '#b97a1e', () => {
      ctx.moveTo(lampCx - 74, lampBottom - 32); ctx.lineTo(lampCx + 74, lampBottom - 32);
      ctx.lineTo(lampCx + 60, lampBottom + 14);
      ctx.quadraticCurveTo(lampCx, lampBottom + 30, lampCx - 60, lampBottom + 14);
      ctx.closePath();
    }, 9);
    ctx.fillStyle = 'rgba(255,248,205,0.72)';
    ctx.beginPath(); ctx.ellipse(lampCx - 30, lampBottom - 12, 26, 9, -0.2, 0, Math.PI * 2); ctx.fill();
    shape(ctx, '#f2c14e', () => ctx.arc(lampCx + 46, lampBottom - 8, 17, 0, Math.PI * 2), 7);
    ctx.strokeStyle = '#8a5a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(lampCx + 46, lampBottom - 8);
      ctx.lineTo(lampCx + 46 + Math.cos(a) * 13, lampBottom - 8 + Math.sin(a) * 13); ctx.stroke();
    }
    star(ctx, lampCx - 18, lampBottom - 6, 13, '#fff3b0');
  } else if (enemy) {
    // Armas inimigas próprias, pretas e diferentes das do bando:
    // garrucha curta do Coiteiro, espingarda preta com baioneta e pano
    // vermelho do Rifle/Chefe de Bando e machado enorme do Chefe de Região.
    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -4 : 0);
    if (look.weapon === 'machado') {
      limb(ctx, 330, 392, 452, 150, 26, '#4a2c14');
      shape(ctx, '#8a8f96', () => {
        ctx.moveTo(420, 118);
        ctx.quadraticCurveTo(512, 150, 500, 252);
        ctx.quadraticCurveTo(452, 224, 424, 196);
        ctx.closePath();
      }, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(472, 180, 14, 44, 0.3, 0, Math.PI * 2); ctx.fill();
      shape(ctx, '#a82a1e', () => ctx.rect(404, 216, 44, 22), 6);
      if (pose === 'shoot') {
        star(ctx, 486, 140, 34, '#ffd54f');
        star(ctx, 470, 160, 20, '#ff5252');
      }
    } else if (look.weapon === 'garrucha') {
      shape(ctx, '#3a2412', () => {
        ctx.moveTo(318, 366); ctx.lineTo(392, 300); ctx.lineTo(416, 326);
        ctx.lineTo(356, 392); ctx.closePath();
      }, 8);
      limb(ctx, 398, 308, 472, 238, 30, '#1c1c20');
      shape(ctx, '#3a3a40', () => ctx.ellipse(476, 234, 20, 26, 0.7, 0, Math.PI * 2), 8);
      shape(ctx, '#09090c', () => ctx.ellipse(480, 232, 11, 17, 0.7, 0, Math.PI * 2), 5);
      shape(ctx, '#a82a1e', () => ctx.rect(414, 282, 34, 20), 6);
      if (pose === 'shoot') {
        star(ctx, 492, 220, 38, '#ffd54f');
        star(ctx, 478, 238, 22, '#ff6229');
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (const [x, y, r] of [[466, 196, 20], [492, 182, 15]]) {
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else {
      shape(ctx, '#2e1c10', () => {
        ctx.moveTo(252, 392); ctx.lineTo(356, 296); ctx.lineTo(384, 322);
        ctx.lineTo(300, 416); ctx.closePath();
      }, 8);
      limb(ctx, 362, 306, 478, 186, 24, '#141418');
      limb(ctx, 448, 218, 504, 152, 10, '#c9ccd2');
      shape(ctx, '#a82a1e', () => ctx.rect(396, 262, 40, 24), 6);
      shape(ctx, '#e8dcc0', () => ctx.ellipse(330, 348, 18, 16, 0, 0, Math.PI * 2), 5);
      ctx.fillStyle = '#241610';
      ctx.beginPath(); ctx.arc(324, 345, 5, 0, Math.PI * 2); ctx.arc(337, 345, 5, 0, Math.PI * 2); ctx.fill();
      if (pose === 'shoot') {
        star(ctx, 496, 170, 36, '#ffd54f');
        star(ctx, 482, 186, 21, '#ff6229');
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (const [x, y, r] of [[470, 148, 20], [494, 134, 15]]) {
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
  } else {
    // Rifle grande fora do corpo: coronha com veio, ferrolho, mira e cano.
    ctx.save(); ctx.translate(kick, pose === 'shoot' ? -5 : 0);
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(218, 356); ctx.lineTo(338, 262); ctx.lineTo(366, 288);
      ctx.lineTo(282, 386); ctx.lineTo(238, 392); ctx.closePath();
    }, 9);
    ctx.strokeStyle = 'rgba(58,33,16,0.65)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [0, 16, 32]) {
      ctx.beginPath(); ctx.moveTo(238 + off, 368 - off * 0.4);
      ctx.quadraticCurveTo(292, 322 - off * 0.5, 342, 282 - off * 0.3); ctx.stroke();
    }
    shape(ctx, '#9a622e', () => {
      ctx.moveTo(330, 270); ctx.lineTo(392, 228); ctx.lineTo(408, 250); ctx.lineTo(356, 296); ctx.closePath();
    }, 7);
    limb(ctx, 382, 240, 478, 150, 20, '#333a42');
    limb(ctx, 462, 164, 492, 138, 13, '#59636e');
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.save(); ctx.translate(430, 196); ctx.rotate(-0.76); ctx.fillRect(-52, -9, 104, 5); ctx.restore();
    shape(ctx, '#22262c', () => ctx.rect(352, 238, 34, 20), 5);
    ctx.strokeStyle = '#22262c'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(470, 152); ctx.lineTo(478, 132); ctx.stroke();
    ctx.beginPath(); ctx.arc(330, 322, 17, 0.2, Math.PI * 1.35); ctx.stroke();
    shape(ctx, '#59636e', () => ctx.arc(366, 268, 13, 0, Math.PI * 2), 5);
    if (pose === 'shoot') {
      star(ctx, 492, 132, 34, '#ffd54f');
      star(ctx, 478, 146, 20, '#ff8a3d');
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (const [x, y, r] of [[462, 112, 20], [488, 96, 15], [440, 124, 13]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Braços com manga, punho e mãos na arma: no Vaqueiro o braço direito
  // fica erguido girando o laço e o esquerdo segura a peixeira.
  const armSwing = pose === 'walk0' ? 16 : pose === 'walk1' ? -16 : 0;
  if (sanfona) limb(ctx, 168, 262, accordionLeft + 2 + kick, 398, 38, look.coatDark);
  else if (canhao) limb(ctx, 168, 262, 150, 388 + armSwing, 34, look.coatDark);
  else if (bacamarte) limb(ctx, 168, 262, 252, 350 + armSwing, 50, look.coatDark);
  else if (luneta) limb(ctx, 168, 262, 386, 282 + armSwing, 46, look.coatDark);
  else if (lampiao) limb(ctx, 168, 262, 154, 218 + armSwing + (pose === 'shoot' ? -9 : pose === 'idle2' ? -4 : 0), 50, look.coatDark);
  else if (curandeira) limb(ctx, 168, 262, 130, 350 + armSwing, 46, look.coatDark);
  else if (beato) limb(ctx, 168, 262, 138, 318 + armSwing, 50, look.coatDark);
  else if (rebelde) limb(ctx, 168, 262, 166, 322 + armSwing, 50, look.coatDark);
  else if (cabra || couraceiro) limb(ctx, 168, 262, 150, 336 + armSwing, 50, look.coatDark);
  else if (corredor) limb(ctx, 168, 262, 132, 348 + armSwing, 44, look.coatDark);
  else limb(ctx, 168, 262, 132, 348 + armSwing, 50, look.coatDark);
  if (sanfona) limb(ctx, 346, 262, accordionRight - 2 + kick, 398, 38, look.coatDark);
  else if (vaqueiro) limb(ctx, 346, 262, 398, 212 - armSwing, 50, look.coatDark);
  else if (lampiao) limb(ctx, 346, 262, 356, 306 - armSwing, 50, look.coatDark);
  else if (curandeira) limb(ctx, 346, 262, 398, (pose === 'shoot' ? 238 : 274) - armSwing, 46, look.coatDark);
  else if (beato) limb(ctx, 346, 262, 410, 282 - armSwing + (pose === 'shoot' ? -14 : 0), 50, look.coatDark);
  else if (canhao) limb(ctx, 346, 262, 352, 388 - armSwing, 34, look.coatDark);
  else if (rebelde) limb(ctx, 346, 262, 346, 278 - armSwing, 50, look.coatDark);
  else if (luneta) limb(ctx, 346, 262, 330, 336 - armSwing, 50, look.coatDark);
  else if (cabra) limb(ctx, 346, 262, 338, 348 - armSwing, 50, look.coatDark);
  else if (couraceiro) limb(ctx, 346, 262, 368, 340 - armSwing, 50, look.coatDark);
  else if (corredor) limb(ctx, 346, 262, 404, 330 - armSwing, 44, look.coatDark);
  else limb(ctx, 346, 262, 386, 292 - armSwing, 50, look.coatDark);
  shape(ctx, look.band, () => ctx.ellipse(sanfona ? accordionLeft + 34 + kick : canhao ? 154 : bacamarte ? 240 : luneta ? 378 : rebelde ? 164 : beato ? 144 : lampiao ? 152 : curandeira ? 136 : 138, sanfona ? 382 : (canhao ? 378 : bacamarte ? 342 : luneta ? 276 : rebelde ? 314 : beato ? 310 : lampiao ? 222 + (pose === 'shoot' ? -9 : pose === 'idle2' ? -4 : 0) : curandeira ? 342 : 338) + armSwing, sanfona ? 23 : 30, sanfona ? 14 : 18, 0.7, 0, Math.PI * 2), 6);
  if (vaqueiro) shape(ctx, look.band, () => ctx.ellipse(392, 224 - armSwing, 30, 18, -0.9, 0, Math.PI * 2), 6);
  else shape(ctx, look.band, () => ctx.ellipse(sanfona ? accordionRight - 34 + kick : canhao ? 350 : luneta ? 330 : rebelde ? 344 : beato ? 398 : lampiao ? 352 : curandeira ? 390 : 378, sanfona ? 382 : (canhao ? 378 : luneta ? 330 : rebelde ? 270 : beato ? 276 : lampiao ? 302 : curandeira ? (pose === 'shoot' ? 246 : 282) : 284) - armSwing, sanfona ? 23 : 30, sanfona ? 14 : 18, -0.7, 0, Math.PI * 2), 6);
  const hands = sanfona
    ? [[accordionLeft - 4 + kick, 404], [accordionRight + 4 + kick, 404]]
    : vaqueiro
    ? [[140, 352 + armSwing], [400, 206 - armSwing]]
    : curandeira
      ? [[130, 356 + armSwing + (pose === 'shoot' ? -8 : 0)], [402, (pose === 'shoot' ? 240 : 276) - armSwing]]
    : beato
      ? [[136, 326 + armSwing], [414 + kick, 286 - armSwing + (pose === 'shoot' ? -16 : 0)]]
    : rebelde
      ? [[166, 330 + armSwing], [346, 286 - armSwing]]
      : canhao
        ? [[148 + kick, 398 + armSwing], [354 + kick, 398 - armSwing]]
      : bacamarte
      ? [[262 + kick, 352 + armSwing], [376 - armSwing + kick, 300 - armSwing]]
      : lampiao
      ? [[154, 218 + armSwing + (pose === 'shoot' ? -9 : pose === 'idle2' ? -4 : 0)], [356 + kick, 306 - armSwing]]
      : luneta
      ? [[392 + kick, 278 + armSwing], [332 + kick, 342 - armSwing]]
      : cabra
        ? [[156, 338 + armSwing], [334, 354 - armSwing]]
      : couraceiro
        ? [[162, 334 + armSwing], [372, 346 - armSwing]]
      : corredor
        ? [[130, 356 + armSwing], [410, 336 - armSwing]]
      : [[238 + kick, 356], [384 - armSwing + kick, 288 - armSwing]];
  for (const [x, y] of hands) {
    shape(ctx, '#eab07c', () => ctx.arc(x, y, 27, 0, Math.PI * 2), 8);
    ctx.strokeStyle = '#b97a4a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [-13, 0, 13]) {
      ctx.beginPath(); ctx.moveTo(x + off, y - 16); ctx.quadraticCurveTo(x + off + 6, y, x + off, y + 15); ctx.stroke();
    }
  }

  if (beato) {
    // Rosário de contas de madeira pendurado na mão esquerda, com cruz.
    const hx = 136; const hy = 326 + armSwing;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.08 + (i / 10) * 0.84);
      const x = hx + Math.cos(a) * 34;
      const y = hy + 18 + Math.sin(a) * 52;
      shape(ctx, i % 3 ? '#7a4a22' : '#d9a441', () => ctx.arc(x, y, 8, 0, Math.PI * 2), 4);
    }
    shape(ctx, '#f7cf47', () => {
      ctx.rect(hx - 6, hy + 76, 12, 42); ctx.rect(hx - 19, hy + 88, 38, 12);
    }, 5);
  }

  // Lenço na cor do personagem, com nó e pontas.
  shape(ctx, look.scarf, () => {
    ctx.moveTo(198, 224); ctx.quadraticCurveTo(256, 258, 316, 224);
    ctx.lineTo(300, 272); ctx.quadraticCurveTo(256, 292, 214, 272); ctx.closePath();
  }, 8);
  shape(ctx, enemy ? '#2a1210' : '#d9a441', () => ctx.arc(256, 262, 19, 0, Math.PI * 2), 6);
  shape(ctx, look.scarf, () => {
    ctx.moveTo(244, 276); ctx.lineTo(232, 330); ctx.lineTo(258, 318); ctx.lineTo(266, 280); ctx.closePath();
  }, 6);

  // Cabeça grande: orelhas, bochechas, olhos, nariz, bigode e boca.
  const skin = enemy ? '#cf8a5c' : '#eab07c';
  for (const side of [-1, 1]) {
    shape(ctx, skin, () => ctx.ellipse(256 + side * 88, 176, 20, 28, 0, 0, Math.PI * 2), 8);
    ctx.strokeStyle = '#b97a4a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(256 + side * 88, 176, 10, -1.1, 1.1); ctx.stroke();
  }
  if (female) {
    // Cabelo com tranças laterais e fitas, sem bigode: escuro na
    // Curandeira/Maria Bonita e branco na Dadá da Serra.
    for (const side of [-1, 1]) {
      shape(ctx, look.hair || '#2a1810', () => ctx.ellipse(256 + side * 82, 150, 34, 74, side * 0.18, 0, Math.PI * 2), 8);
      for (let i = 0; i < 6; i++) {
        const bx = 256 + side * (92 - (i % 2) * 10);
        const by = 196 + i * 27;
        shape(ctx, i % 2 ? (look.hairDark || '#3d2416') : (look.hair || '#2a1810'), () => ctx.ellipse(bx, by, 25, 20, side * 0.45, 0, Math.PI * 2), 6);
        ctx.strokeStyle = 'rgba(255,220,180,0.42)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx - 12, by - 8); ctx.quadraticCurveTo(bx, by + 2, bx + 12, by - 6); ctx.stroke();
      }
      shape(ctx, look.band, () => ctx.ellipse(256 + side * 88, 356, 28, 15, side * 0.55, 0, Math.PI * 2), 6);
      shape(ctx, '#f7cf47', () => ctx.arc(256 + side * 92, 214, 10, 0, Math.PI * 2), 5);
    }
  }
  shape(ctx, skin, () => ctx.ellipse(256, 168, 86, 92, 0, 0, Math.PI * 2), 11);
  ctx.fillStyle = 'rgba(255,230,190,0.35)';
  ctx.beginPath(); ctx.ellipse(222, 138, 34, 52, 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(205,86,60,0.34)';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(256 + side * 54, 202, 20, 12, 0, 0, Math.PI * 2); ctx.fill();
  }
  const blink = pose === 'idle1';
  for (const side of [-1, 1]) {
    const ex = 256 + side * 34;
    if (pose === 'death') {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 13, 154); ctx.lineTo(ex + 13, 180);
      ctx.moveTo(ex + 13, 154); ctx.lineTo(ex - 13, 180); ctx.stroke();
    } else if (blink) {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ex - 18, 168); ctx.quadraticCurveTo(ex, 180, ex + 18, 168); ctx.stroke();
    } else {
      shape(ctx, '#ffffff', () => ctx.ellipse(ex, 166, 21, 25, 0, 0, Math.PI * 2), 7);
      ctx.fillStyle = enemy ? '#8e1f1f' : '#241610'; ctx.beginPath(); ctx.arc(ex + side * 4, 170, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex, 161, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + side * 7, 178, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#140b06'; ctx.lineWidth = female ? 8 : enemy ? 15 : 11; ctx.lineCap = 'round';
    ctx.beginPath();
    if (female) { ctx.moveTo(ex - 22, 140); ctx.quadraticCurveTo(ex, 126, ex + 22, 140); }
    else if (enemy) { ctx.moveTo(ex - side * 26, 124); ctx.lineTo(ex + side * 22, 150); }
    else { ctx.moveTo(ex - side * 22, 132); ctx.lineTo(ex + side * 20, 142); }
    ctx.stroke();
    if (female && pose !== 'death' && !blink) {
      ctx.lineWidth = 6;
      for (const off of [-16, 0, 16]) {
        ctx.beginPath(); ctx.moveTo(ex + off, 146); ctx.lineTo(ex + off + side * 5, 136); ctx.stroke();
      }
    }
  }
  if (lampiao && pose !== 'death') {
    // Óculos redondos enormes do Lampião, aro dourado grosso e lente
    // brilhando: outro sinal para reconhecer o Rei de longe.
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.fillStyle = 'rgba(191,233,255,0.34)';
      ctx.beginPath(); ctx.arc(256 + side * 34, 166, 37, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a5a1e'; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.arc(256 + side * 34, 166, 37, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,168,0.95)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(256 + side * 34, 166, 32, Math.PI * 1.08, Math.PI * 1.62); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(256 + side * 34 - 20, 188); ctx.lineTo(256 + side * 34 + 8, 146); ctx.stroke();
      ctx.strokeStyle = '#8a5a1e'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(256 + side * 71, 158); ctx.lineTo(256 + side * 92, 148); ctx.stroke();
    }
    ctx.strokeStyle = '#8a5a1e'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(249, 156); ctx.quadraticCurveTo(256, 146, 263, 156); ctx.stroke();
  }
  ctx.strokeStyle = '#b97a4a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(260, 174); ctx.quadraticCurveTo(272, 194, 254, 202); ctx.stroke();
  if (!female) shape(ctx, beard ? (enemy ? '#5a4a42' : '#e8e0d0') : enemy ? '#140b06' : '#3d2416', () => {
    ctx.moveTo(256, 214);
    ctx.quadraticCurveTo(216, 198, 192, 226);
    ctx.quadraticCurveTo(220, 248, 256, 232);
    ctx.quadraticCurveTo(292, 248, 320, 226);
    ctx.quadraticCurveTo(296, 198, 256, 214);
    ctx.closePath();
  }, 7);
  ctx.strokeStyle = 'rgba(255,220,180,0.5)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(214, 222); ctx.quadraticCurveTo(236, 232, 252, 226);
  ctx.moveTo(298, 222); ctx.quadraticCurveTo(276, 232, 260, 226); ctx.stroke();
  if (beard) {
    // Barba longa com mechas sobre o peito: branca no Beato/Meizinheiro,
    // grisalha no Chefe de Região.
    shape(ctx, enemy ? '#5a4a42' : '#e8e0d0', () => {
      ctx.moveTo(192, 196);
      ctx.quadraticCurveTo(196, 300, 232, 348);
      ctx.quadraticCurveTo(246, 330, 256, 360);
      ctx.quadraticCurveTo(268, 330, 282, 348);
      ctx.quadraticCurveTo(318, 300, 320, 196);
      ctx.quadraticCurveTo(288, 238, 256, 238);
      ctx.quadraticCurveTo(224, 238, 192, 196);
      ctx.closePath();
    }, 8);
    ctx.strokeStyle = 'rgba(160,145,120,0.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [-38, -18, 0, 18, 38]) {
      ctx.beginPath(); ctx.moveTo(256 + off, 252);
      ctx.quadraticCurveTo(256 + off * 0.8, 302, 256 + off * 0.55, 338); ctx.stroke();
    }
    // Rosário no peito, por cima da barba, com cruz dourada (só Beato).
    if (beato) for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.12 + (i / 12) * 0.76);
      const x = 256 + Math.cos(a) * 58;
      const y = 258 + Math.sin(a) * 62;
      shape(ctx, i % 3 ? '#7a4a22' : '#d9a441', () => ctx.arc(x, y, 8, 0, Math.PI * 2), 4);
    }
    if (beato) shape(ctx, '#f7cf47', () => {
      ctx.rect(250, 326, 12, 44); ctx.rect(237, 338, 38, 12);
    }, 5);
  }
  if (female) {
    shape(ctx, '#c95f6e', () => {
      ctx.moveTo(232, 232); ctx.quadraticCurveTo(246, 220, 256, 230);
      ctx.quadraticCurveTo(266, 220, 280, 232); ctx.quadraticCurveTo(268, 250, 256, 248);
      ctx.quadraticCurveTo(244, 250, 232, 232); ctx.closePath();
    }, 6);
    ctx.strokeStyle = 'rgba(255,220,220,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(244, 238); ctx.quadraticCurveTo(256, 244, 268, 238); ctx.stroke();
  } else {
    ctx.strokeStyle = '#8a4a34'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(238, 240); ctx.quadraticCurveTo(256, pose === 'shoot' ? 232 : 248, 274, 240); ctx.stroke();
  }

  if (enemy && !beard && pose !== 'death') {
    // Máscara escura de jagunço cobrindo nariz e boca, com caveira pintada.
    shape(ctx, '#241612', () => {
      ctx.moveTo(180, 192);
      ctx.quadraticCurveTo(256, 172, 332, 192);
      ctx.quadraticCurveTo(328, 252, 288, 270);
      ctx.quadraticCurveTo(256, 282, 224, 270);
      ctx.quadraticCurveTo(184, 252, 180, 192);
      ctx.closePath();
    }, 9);
    ctx.strokeStyle = 'rgba(200,60,40,0.8)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(196, 210); ctx.quadraticCurveTo(256, 228, 316, 210); ctx.stroke();
    shape(ctx, '#e8dcc0', () => ctx.ellipse(256, 240, 21, 19, 0, 0, Math.PI * 2), 5);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(248, 237, 5.5, 0, Math.PI * 2); ctx.arc(264, 237, 5.5, 0, Math.PI * 2); ctx.fill();
  }

  // Chapéu do bando: couro azul-marinho, aba virada, estrela e borlas.
  // Chapéu inimigo: aba larga e reta marrom/preta, copa baixa rasgada,
  // faixa vermelha, sem estrela e sem borlas.
  const hatTilt = pose === 'idle1' ? 0.045 : pose === 'death' ? 0.45 : 0;
  if (enemy) {
    ctx.save(); ctx.translate(256, 112); ctx.rotate(hatTilt - 0.06);
    // Aba larga e reta, bem maior que a do bando, com rasgo na ponta.
    shape(ctx, look.hat, () => {
      ctx.moveTo(-196, 34);
      ctx.quadraticCurveTo(-120, -6, 0, 2);
      ctx.quadraticCurveTo(120, -6, 196, 34);
      ctx.quadraticCurveTo(120, 66, 0, 62);
      ctx.quadraticCurveTo(-120, 66, -196, 34);
      ctx.closePath();
    }, 11);
    shape(ctx, look.hat, () => {
      ctx.moveTo(150, 30); ctx.lineTo(196, 34); ctx.lineTo(168, 52); ctx.closePath();
    }, 8);
    // Copa baixa e amassada, sem estrela.
    shape(ctx, look.hat, () => {
      ctx.moveTo(-96, 26);
      ctx.quadraticCurveTo(-92, -78, -30, -92);
      ctx.quadraticCurveTo(6, -70, 42, -94);
      ctx.quadraticCurveTo(94, -80, 96, 26);
      ctx.quadraticCurveTo(0, 52, -96, 26);
      ctx.closePath();
    }, 11);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(46, -40, 40, 52, 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,190,0.14)';
    ctx.beginPath(); ctx.ellipse(-46, -56, 36, 22, -0.5, 0, Math.PI * 2); ctx.fill();
    // Faixa vermelha rasgada com nó e pontas caindo.
    shape(ctx, look.band, () => {
      ctx.moveTo(-98, -2); ctx.quadraticCurveTo(0, 26, 98, -2);
      ctx.lineTo(98, 26); ctx.quadraticCurveTo(0, 54, -98, 26); ctx.closePath();
    }, 8);
    shape(ctx, look.band, () => {
      ctx.moveTo(86, 18); ctx.lineTo(124, 96); ctx.lineTo(96, 104); ctx.lineTo(70, 34); ctx.closePath();
    }, 7);
    shape(ctx, '#e8dcc0', () => ctx.ellipse(0, -46, 24, 22, 0, 0, Math.PI * 2), 6);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(-9, -50, 6, 0, Math.PI * 2); ctx.arc(9, -50, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#241610'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [-9, 0, 9]) {
      ctx.beginPath(); ctx.moveTo(off, -32); ctx.lineTo(off, -22); ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.save(); ctx.translate(256, 108); ctx.rotate(hatTilt);
    shape(ctx, look.hat, () => {
      ctx.moveTo(-116, 28);
      ctx.quadraticCurveTo(-108, -104, 0, -116);
      ctx.quadraticCurveTo(108, -104, 116, 28);
      ctx.quadraticCurveTo(56, 60, 0, 56);
      ctx.quadraticCurveTo(-56, 60, -116, 28);
      ctx.closePath();
    }, 11);
    ctx.fillStyle = 'rgba(255,255,255,0.17)';
    ctx.beginPath(); ctx.ellipse(-44, -68, 48, 26, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(62, -42, 42, 62, 0.25, 0, Math.PI * 2); ctx.fill();
    for (const side of [-1, 1]) {
      shape(ctx, look.hat, () => {
        ctx.moveTo(side * 144, 44);
        ctx.quadraticCurveTo(side * 128, -36, side * 88, -16);
        ctx.quadraticCurveTo(side * 100, 44, side * 68, 60);
        ctx.quadraticCurveTo(side * 116, 72, side * 144, 44);
        ctx.closePath();
      }, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.ellipse(side * 112, 8, 20, 34, side * 0.35, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(247,207,71,0.85)'; ctx.lineWidth = 4; ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.moveTo(-104, -58); ctx.quadraticCurveTo(0, -96, 104, -58); ctx.stroke();
    ctx.setLineDash([]);
    shape(ctx, look.band, () => {
      ctx.moveTo(-112, 4); ctx.quadraticCurveTo(0, 40, 112, 4);
      ctx.lineTo(112, 32); ctx.quadraticCurveTo(0, 68, -112, 32); ctx.closePath();
    }, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(-104, 12, 208, 8);
    star(ctx, 0, -48, lampiao ? 40 : 30);
    if (typeId === 'curandeira') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        shape(ctx, '#ff8ac2', () => ctx.ellipse(74 + Math.cos(a) * 17, -58 + Math.sin(a) * 17, 16, 11, a, 0, Math.PI * 2), 4);
      }
      shape(ctx, '#f7cf47', () => ctx.arc(74, -58, 10, 0, Math.PI * 2), 4);
      shape(ctx, '#43c465', () => {
        ctx.moveTo(88, -38); ctx.quadraticCurveTo(122, -34, 126, -12);
        ctx.quadraticCurveTo(102, -8, 88, -38); ctx.closePath();
      }, 5);
    }
    ctx.fillStyle = '#fff0a8'; ctx.beginPath(); ctx.arc(-8, -58, 6, 0, Math.PI * 2); ctx.fill();
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#f7cf47'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(side * 116, 36); ctx.lineTo(side * 124, 84); ctx.stroke();
      shape(ctx, '#f7cf47', () => ctx.ellipse(side * 124, 100, 14, 22, 0, 0, Math.PI * 2), 6);
      ctx.strokeStyle = '#b97a1e'; ctx.lineWidth = 4;
      for (const off of [-7, 0, 7]) {
        ctx.beginPath(); ctx.moveTo(side * 124 + off, 86); ctx.lineTo(side * 124 + off, 114); ctx.stroke();
      }
    }
  }
  ctx.restore();
  drawHeroIdentity(ctx, look, pose);
  drawEnemyIdentity(ctx, look, pose);
  if (vaqueiro) {
    // Argola do laço por cima do chapéu, grande e legível fora do corpo.
    // No tiro ela abre e ganha linhas de giro.
    const thrown = pose === 'shoot';
    const loopCx = thrown ? 396 : 390;
    const loopCy = thrown ? 92 : 102;
    const loopRx = thrown ? 108 : 104;
    const loopRy = thrown ? 78 : 74;
    ctx.save();
    ctx.translate(thrown ? 8 : 0, thrown ? -4 : 0);
    if (thrown) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      for (const [x1, y1, x2, y2] of [[296, 36, 346, 54], [288, 86, 334, 92], [300, 134, 340, 126]]) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
    for (const [rx, ry, w, color] of [
      [loopRx, loopRy, 28, OUTLINE],
      [loopRx, loopRy, 18, '#d9b878'],
      [loopRx - 16, loopRy - 14, 21, OUTLINE],
      [loopRx - 16, loopRy - 14, 12, '#e8cc96'],
    ]) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(loopCx, loopCy, rx, ry, -0.38, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(122,74,34,0.75)'; ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = loopCx + Math.cos(a) * loopRx * Math.cos(-0.38) - Math.sin(a) * loopRy * Math.sin(-0.38);
      const y = loopCy + Math.cos(a) * loopRx * Math.sin(-0.38) + Math.sin(a) * loopRy * Math.cos(-0.38);
      ctx.beginPath(); ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y + 7); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,246,214,0.9)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(loopCx, loopCy, loopRx - 4, loopRy - 4, -0.38, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    shape(ctx, '#b98d4e', () => ctx.ellipse(340, 168, 21, 16, 0.5, 0, Math.PI * 2), 6);
    ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(326, 158); ctx.lineTo(354, 180); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Carro de Boi em alto detalhe (512px, mesmo padrão dos bonecos
 * aprovados): boi grande com chifres, canga, carroça de madeira com
 * toldo listrado, dois cangaceiros armados, rodas raiadas girando na
 * marcha, pernas alternando, rabo balançando, dano e morte desenhados.
 */
function drawOxCart(ctx, look, pose) {
  const bob = pose === 'walk0' ? -6 : pose === 'walk1' ? 3 : 0;
  const legSwing = pose === 'walk0' ? 18 : pose === 'walk1' ? -18 : 0;
  const wheelTurn = pose === 'walk0' ? 0.45 : pose === 'walk1' ? -0.1 : 0.15;
  ctx.save();
  // Sombra suave no chão, dentro do sprite.
  ctx.fillStyle = 'rgba(43,22,8,0.30)';
  ctx.beginPath(); ctx.ellipse(256, 484, 218, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(43,22,8,0.16)';
  ctx.beginPath(); ctx.ellipse(256, 484, 242, 32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, bob);
  if (pose === 'death') {
    ctx.translate(256, 420);
    ctx.rotate(-0.16);
    ctx.translate(-256, -420);
  }

  // Rabo do boi balançando atrás do corpo.
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 20; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(226, 300);
  ctx.quadraticCurveTo(258, 360, 244 + legSwing, 430); ctx.stroke();
  ctx.strokeStyle = '#e8d3ae'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(226, 300);
  ctx.quadraticCurveTo(258, 360, 244 + legSwing, 430); ctx.stroke();
  shape(ctx, '#5e3a16', () => ctx.ellipse(244 + legSwing, 446, 17, 28, 0.15, 0, Math.PI * 2), 6);

  // Pernas do boi alternando na marcha, com cascos.
  for (const [x, swing] of [[86, legSwing], [126, -legSwing], [176, -legSwing], [212, legSwing]]) {
    limb(ctx, x, 382, x + swing, 462, 30, '#e8d3ae');
    shape(ctx, '#5e3a16', () => ctx.ellipse(x + swing + 6, 472, 24, 12, 0, 0, Math.PI * 2), 6);
  }
  // Corpo grande do boi, com manchas, luz e sombra.
  shape(ctx, '#f2e3c2', () => ctx.ellipse(142, 326, 112, 82, -0.04, 0, Math.PI * 2), 11);
  shape(ctx, '#c98a5a', () => ctx.ellipse(176, 300, 52, 38, -0.35, 0, Math.PI * 2), 7);
  shape(ctx, '#a8642e', () => ctx.ellipse(104, 356, 40, 30, 0.3, 0, Math.PI * 2), 6);
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath(); ctx.ellipse(104, 286, 52, 24, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,72,32,0.24)';
  ctx.beginPath(); ctx.ellipse(168, 380, 72, 26, 0, 0, Math.PI * 2); ctx.fill();
  // Corcova e canga de madeira sobre o pescoço.
  shape(ctx, '#e8d3ae', () => ctx.ellipse(196, 252, 44, 34, -0.2, 0, Math.PI * 2), 8);
  shape(ctx, '#7a4a22', () => ctx.rect(196, 238, 30, 118), 8);
  ctx.strokeStyle = '#4a2c12'; ctx.lineWidth = 6;
  for (const y of [262, 300, 338]) {
    ctx.beginPath(); ctx.moveTo(198, y); ctx.lineTo(224, y); ctx.stroke();
  }
  // Cabeça grande: chifres enormes, orelhas, olhos, focinho e argola.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 24; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(62 + side * 34, 238);
    ctx.quadraticCurveTo(62 + side * 66, 196, 62 + side * 72, 128); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(62 + side * 34, 238);
    ctx.quadraticCurveTo(62 + side * 66, 196, 62 + side * 72, 128); ctx.stroke();
    shape(ctx, '#d9b878', () => ctx.ellipse(62 + side * 72, 122, 13, 20, side * 0.25, 0, Math.PI * 2), 6);
    shape(ctx, '#e8d3ae', () => ctx.ellipse(62 + side * 62, 268, 30, 17, side * 0.55, 0, Math.PI * 2), 7);
    ctx.fillStyle = 'rgba(201,138,107,0.75)';
    ctx.beginPath(); ctx.ellipse(62 + side * 62, 268, 17, 9, side * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  shape(ctx, '#f2e3c2', () => ctx.ellipse(62, 292, 58, 70, 0, 0, Math.PI * 2), 11);
  shape(ctx, '#c98a5a', () => ctx.ellipse(62, 244, 40, 26, 0, 0, Math.PI * 2), 7);
  for (const side of [-1, 1]) {
    const ex = 62 + side * 27;
    if (pose === 'death') {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 11, 282); ctx.lineTo(ex + 11, 304);
      ctx.moveTo(ex + 11, 282); ctx.lineTo(ex - 11, 304); ctx.stroke();
    } else if (pose === 'hit') {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ex - 13, 292); ctx.lineTo(ex + 13, 286); ctx.stroke();
    } else {
      shape(ctx, '#ffffff', () => ctx.ellipse(ex, 292, 15, 18, 0, 0, Math.PI * 2), 6);
      ctx.fillStyle = '#241610'; ctx.beginPath(); ctx.arc(ex + side * 3, 296, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex, 288, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#5e3a16'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex - side * 15, 266); ctx.lineTo(ex + side * 14, 274); ctx.stroke();
  }
  shape(ctx, '#c98a6b', () => ctx.ellipse(62, 348, 42, 30, 0, 0, Math.PI * 2), 8);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#7a3a2a';
    ctx.beginPath(); ctx.ellipse(62 + side * 18, 344, 9, 13, side * 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#7a3a2a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(40, 366); ctx.quadraticCurveTo(62, 376, 84, 366); ctx.stroke();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(62, 386, 21, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  // Sino dourado no pescoço, balançando na marcha.
  ctx.save(); ctx.translate(150 + legSwing * 0.5, 392); ctx.rotate(legSwing * 0.012);
  shape(ctx, '#6e3f1c', () => ctx.rect(-34, -34, 68, 22), 6);
  shape(ctx, '#f7cf47', () => {
    ctx.moveTo(-24, -12); ctx.lineTo(24, -12); ctx.lineTo(32, 30);
    ctx.quadraticCurveTo(0, 44, -32, 30); ctx.closePath();
  }, 7);
  ctx.fillStyle = '#b97a1e'; ctx.beginPath(); ctx.arc(0, 38, 10, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Varal ligando a canga à carroça.
  limb(ctx, 216, 300, 292, 332, 17, '#7a4a22');
  limb(ctx, 216, 348, 292, 372, 15, '#8a5426');

  // Toldo listrado colorido da carroça, com franja e bandeira do bando.
  const canopy = ['#5e1420', '#2a1210', '#7a1c14', '#3a2418', '#5e1420', '#2a1210'];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(244, 292);
  ctx.quadraticCurveTo(252, 146, 366, 138);
  ctx.quadraticCurveTo(480, 146, 488, 292);
  ctx.closePath();
  ctx.clip();
  canopy.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(244 + i * 41, 130, 41, 168);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(250 + i * 41, 140, 9, 150);
  });
  ctx.restore();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 10; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(244, 292);
  ctx.quadraticCurveTo(252, 146, 366, 138);
  ctx.quadraticCurveTo(480, 146, 488, 292);
  ctx.stroke();
  shape(ctx, '#6e3f1c', () => ctx.rect(244, 278, 244, 24), 8);
  for (let x = 258; x <= 474; x += 24) {
    shape(ctx, '#f7cf47', () => ctx.ellipse(x, 314, 9, 15, 0, 0, Math.PI * 2), 5);
  }
  limb(ctx, 474, 282, 486, 150, 11, '#5e3a16');
  const flagWave = pose.startsWith('walk') ? 8 : 0;
  shape(ctx, '#a82a1e', () => {
    ctx.moveTo(486, 150);
    ctx.quadraticCurveTo(452, 138 + flagWave, 424, 154 + flagWave);
    ctx.lineTo(438, 178 + flagWave);
    ctx.quadraticCurveTo(462, 192 + flagWave, 486, 186);
    ctx.closePath();
  }, 7);
  shape(ctx, '#e8dcc0', () => ctx.ellipse(458, 166 + flagWave, 15, 14, 0, 0, Math.PI * 2), 5);
  ctx.fillStyle = '#241610';
  ctx.beginPath(); ctx.arc(452, 163 + flagWave, 4.5, 0, Math.PI * 2); ctx.arc(464, 163 + flagWave, 4.5, 0, Math.PI * 2); ctx.fill();

  // Dois cangaceiros armados na carroça, cabeças/hats/rifles legíveis.
  for (const [cx, band, rifleSide] of [[322, '#a82a1e', 1], [414, '#7a1c14', 1]]) {
    const riderBob = pose === 'walk0' ? -5 : pose === 'walk1' ? 4 : 0;
    ctx.save(); ctx.translate(0, riderBob);
    shape(ctx, '#3a2418', () => {
      ctx.moveTo(cx - 42, 330); ctx.quadraticCurveTo(cx, 292, cx + 42, 330);
      ctx.lineTo(cx + 36, 386); ctx.lineTo(cx - 36, 386); ctx.closePath();
    }, 8);
    ctx.save(); ctx.translate(cx, 322); ctx.rotate(0.6);
    shape(ctx, '#6e3f1c', () => ctx.rect(-52, -14, 104, 28), 6);
    for (let x = -40; x <= 40; x += 20) {
      shape(ctx, '#f7cf47', () => ctx.ellipse(x, 0, 8, 13, 0, 0, Math.PI * 2), 4);
    }
    ctx.restore();
    limb(ctx, cx + 30, 332, cx + 74 * rifleSide, 286, 15, '#333a42');
    shape(ctx, '#7a4a22', () => {
      ctx.moveTo(cx + 18, 344); ctx.lineTo(cx + 62, 306); ctx.lineTo(cx + 76, 320);
      ctx.lineTo(cx + 38, 358); ctx.closePath();
    }, 6);
    shape(ctx, '#eab07c', () => ctx.ellipse(cx, 272, 40, 44, 0, 0, Math.PI * 2), 9);
    for (const side of [-1, 1]) {
      const ex = cx + side * 16;
      if (pose === 'death') {
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 8, 262); ctx.lineTo(ex + 8, 278);
        ctx.moveTo(ex + 8, 262); ctx.lineTo(ex - 8, 278); ctx.stroke();
      } else {
        shape(ctx, '#ffffff', () => ctx.ellipse(ex, 270, 11, 13, 0, 0, Math.PI * 2), 5);
        ctx.fillStyle = '#241610'; ctx.beginPath(); ctx.arc(ex + 3, 273, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex, 266, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    shape(ctx, '#3d2416', () => {
      ctx.moveTo(cx, 292);
      ctx.quadraticCurveTo(cx - 24, 282, cx - 36, 300);
      ctx.quadraticCurveTo(cx - 18, 314, cx, 304);
      ctx.quadraticCurveTo(cx + 18, 314, cx + 36, 300);
      ctx.quadraticCurveTo(cx + 24, 282, cx, 292);
      ctx.closePath();
    }, 6);
    ctx.save(); ctx.translate(cx, 238);
    shape(ctx, look.hat, () => {
      ctx.moveTo(-58, 16);
      ctx.quadraticCurveTo(-52, -52, 0, -58);
      ctx.quadraticCurveTo(52, -52, 58, 16);
      ctx.quadraticCurveTo(28, 32, 0, 30);
      ctx.quadraticCurveTo(-28, 32, -58, 16);
      ctx.closePath();
    }, 9);
    for (const side of [-1, 1]) {
      shape(ctx, look.hat, () => {
        ctx.moveTo(side * 74, 24);
        ctx.quadraticCurveTo(side * 64, -18, side * 44, -8);
        ctx.quadraticCurveTo(side * 50, 24, side * 34, 32);
        ctx.quadraticCurveTo(side * 58, 38, side * 74, 24);
        ctx.closePath();
      }, 8);
    }
    shape(ctx, band, () => {
      ctx.moveTo(-56, 2); ctx.quadraticCurveTo(0, 20, 56, 2);
      ctx.lineTo(56, 17); ctx.quadraticCurveTo(0, 34, -56, 17); ctx.closePath();
    }, 6);
    shape(ctx, '#e8dcc0', () => ctx.ellipse(0, -26, 14, 13, 0, 0, Math.PI * 2), 5);
    ctx.fillStyle = '#241610';
    ctx.beginPath(); ctx.arc(-5, -29, 4, 0, Math.PI * 2); ctx.arc(5, -29, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // Caixote da carroça: tábuas, reforços, sacos e barril de pólvora.
  shape(ctx, '#8a5a30', () => ctx.rect(248, 330, 232, 104), 11);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = 'rgba(58,33,16,0.72)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(252, 356 + i * 24); ctx.lineTo(476, 356 + i * 24); ctx.stroke();
    ctx.fillStyle = 'rgba(255,226,170,0.28)';
    ctx.fillRect(252, 334 + i * 24, 224, 7);
  }
  for (const x of [272, 364, 456]) {
    shape(ctx, '#6e3f1c', () => ctx.rect(x - 11, 330, 22, 104), 7);
    for (const y of [348, 382, 416]) {
      ctx.fillStyle = '#f7cf47'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  shape(ctx, '#d9b878', () => ctx.ellipse(300, 326, 38, 30, -0.15, 0, Math.PI * 2), 8);
  shape(ctx, '#b98d4e', () => ctx.ellipse(300, 306, 17, 15, 0, 0, Math.PI * 2), 6);
  shape(ctx, '#8a5426', () => ctx.ellipse(438, 322, 34, 42, 0, 0, Math.PI * 2), 8);
  ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 8;
  for (const y of [296, 322, 348]) {
    ctx.beginPath(); ctx.moveTo(408, y); ctx.quadraticCurveTo(438, y + 10, 468, y); ctx.stroke();
  }
  shape(ctx, '#e8dcc0', () => ctx.ellipse(438, 322, 16, 15, 0, 0, Math.PI * 2), 5);
  ctx.fillStyle = '#241610';
  ctx.beginPath(); ctx.arc(432, 319, 5, 0, Math.PI * 2); ctx.arc(444, 319, 5, 0, Math.PI * 2); ctx.fill();

  // Rodas grandes raiadas girando na marcha, com cubo dourado.
  for (const [x, y, r] of [[306, 438, 56], [438, 448, 46]]) {
    shape(ctx, '#7a4a22', () => ctx.arc(x, y, r, 0, Math.PI * 2), 11);
    ctx.strokeStyle = '#241610'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.arc(x, y, r - 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + wheelTurn;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * (r - 14), y - Math.sin(a) * (r - 14));
      ctx.lineTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14));
      ctx.stroke();
    }
    shape(ctx, '#fff3cf', () => ctx.arc(x, y, 20, 0, Math.PI * 2), 7);
    shape(ctx, '#d9a441', () => ctx.arc(x, y, 12, 0, Math.PI * 2), 5);
  }
  if (pose === 'hit') {
    star(ctx, 452, 300, 34, '#ffd54f');
    star(ctx, 120, 210, 24, '#fff3b0');
  }
  ctx.restore();
}
function atlasTexture(kind, typeId, cosmetic, hero, heroId = null) {
  const base = kind === 'enemy' ? ENEMY_LOOKS[typeId] || ENEMY_LOOKS.cabra : TOWER_LOOKS[typeId] || TOWER_LOOKS.volante;
  const look = { ...base, ...(heroId ? HERO_LOOKS[heroId] || {} : {}) };
  if (cosmetic?.hatColor) look.hat = hexCss(cosmetic.hatColor, look.hat);
  if (cosmetic?.skinColor) look.coat = hexCss(cosmetic.skinColor, look.coat);
  if (hero) look.heroTrim = true;
  const key = `${kind}:${typeId}:${look.hat}:${look.coat}:${heroId || (hero ? 'hero' : '')}`;
  if (_atlasCache.has(key)) return _atlasCache.get(key);
  const detailed = kind === 'enemy' || (kind === 'tower' && (typeId === 'volante' || typeId === 'lacador' || typeId === 'bacamarte' || typeId === 'arrependido' || typeId === 'cisterna' || typeId === 'sanfoneiro' || typeId === 'canhao' || typeId === 'curandeira' || typeId === 'luneta' || typeId === 'lampiao'));
  const frameSize = detailed ? 512 : FRAME_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = frameSize * 4;
  canvas.height = frameSize * 2;
  const ctx = canvas.getContext('2d');
  DRAWN_FRAME_NAMES.forEach((pose, i) => {
    ctx.save();
    ctx.translate((i % 4) * frameSize, Math.floor(i / 4) * frameSize);
    if (typeId === 'carro_boi') drawOxCart(ctx, look, pose);
    else if (detailed) drawDetailedCharacter(ctx, look, pose, typeId);
    else drawCharacter(ctx, look, pose);
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = detailed ? 8 : 4;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  _atlasCache.set(key, tex);
  return tex;
}

/**
 * Sprite desenhado pronto para campo: plano voltado para a câmera travada,
 * flip pela mira/marcha e troca de frame sem custo por cópia.
 */
export function createDrawnCharacter({
  kind = 'tower',
  typeId = 'volante',
  cosmetic = null,
  hero = false,
  heroId = null,
  scale = 1,
} = {}) {
  const group = new THREE.Group();
  group.name = `drawn_sprite_${kind}_${heroId || typeId}`;
  const map = atlasTexture(kind, typeId, cosmetic, hero, heroId).clone();
  map.repeat.set(1 / 4, 1 / 2);
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  const plane = new THREE.Mesh(_planeGeom, material);
  const cart = typeId === 'carro_boi';
  const detailed = kind === 'enemy' || (kind === 'tower' && (typeId === 'volante' || typeId === 'lacador' || typeId === 'bacamarte' || typeId === 'arrependido' || typeId === 'cisterna' || typeId === 'sanfoneiro' || typeId === 'canhao' || typeId === 'curandeira' || typeId === 'luneta' || typeId === 'lampiao'));
  // Bonecos detalhados aprovados mantêm o desenho em 512px no tamanho
  // aprovado e pés/sombra fora das lajes. O Lampião é a exceção de
  // destaque único: plano bem maior para cima/lados, mas a sombra e a
  // base continuam contidas na célula, sem entrar na pedra.
  const lampiaoKing = kind === 'tower' && typeId === 'lampiao' && (!hero || heroId === 'lampiao_lendario');
  const width = (cart ? 3.6 : lampiaoKing ? 2.54 : detailed ? 2.1 : 2.0) * scale;
  // Plano vertical na câmera a 54° achata: altura compensa a projeção
  // para o boneco desenhado manter a proporção do mockup na tela.
  const height = (cart ? 4.35 : lampiaoKing ? 4.56 : detailed ? 3.63 : 3.5) * scale;
  plane.scale.set(width, height, 1);
  plane.position.y = height / 2 - (lampiaoKing ? 0.34 : 0.22) * scale;
  plane.name = 'drawn_character_plane';
  group.add(plane);
  if (detailed) {
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.56 * scale, 24),
      new THREE.MeshBasicMaterial({ color: 0x2b1608, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0.08 * scale, 0.02, 0.10 * scale);
    shadow.scale.set(1.08, 0.68, 1);
    shadow.name = 'detailed_ground_shadow';
    group.add(shadow);
  }

  let frame = 'idle0';
  let flip = 1;
  const api = {
    group,
    plane,
    material,
    get frame() {
      return frame;
    },
    setFrame(name) {
      if (!DRAWN_FRAME_NAMES.includes(name) || name === frame) return;
      frame = name;
      const i = DRAWN_FRAME_NAMES.indexOf(name);
      // Inset mínimo contra vazamento entre frames no mipmap.
      map.offset.set((i % 4) / 4 + 0.0015, 1 - (Math.floor(i / 4) + 1) / 2 + 0.0015);
      map.repeat.set(1 / 4 - 0.003, 1 / 2 - 0.003);
    },
    /** yaw do mundo (mira/marcha): contra-gira o plano e espelha. */
    setFacingYaw(yaw) {
      group.rotation.y = -yaw;
      const dx = Math.sin(yaw);
      if (dx < -0.12) flip = -1;
      else if (dx > 0.12) flip = 1;
      plane.scale.x = width * flip;
      plane.rotation.z = Math.max(-0.24, Math.min(0.24, -Math.cos(yaw) * 0.2)) * flip;
    },
    setHitFlash(on) {
      material.color.setHex(on ? 0xff9a8a : 0xffffff);
    },
    dispose() {
      material.dispose();
      map.dispose();
    },
  };
  api.setFrame('idle0');
  frame = 'idle0';
  const i = 0;
  map.offset.set((i % 4) / 4 + 0.0015, 1 - (Math.floor(i / 4) + 1) / 2 + 0.0015);
  map.repeat.set(1 / 4 - 0.003, 1 / 2 - 0.003);
  return api;
}

export function drawnSpriteCacheSize() {
  return _atlasCache.size;
}
