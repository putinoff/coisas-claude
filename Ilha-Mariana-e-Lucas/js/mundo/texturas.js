// Texturas pintadas à mão... por código. Tudo desenhado em <canvas>, sem arquivos externos.
import * as THREE from 'three';
import { criarAleatorio } from '../nucleo/util.js';

const cache = new Map();

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function textura(c, { repetir = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function memo(chave, fn) {
  if (!cache.has(chave)) cache.set(chave, fn());
  return cache.get(chave);
}

function manchas(ctx, w, h, r, qtd, cor, alfa, tamMin, tamMax) {
  for (let i = 0; i < qtd; i++) {
    const x = r() * w, y = r() * h, s = tamMin + r() * (tamMax - tamMin);
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, cor.replace('A', alfa * (0.4 + r() * 0.6)));
    g.addColorStop(1, cor.replace('A', 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
}

// reboco caiado: claro, para ser tingido pela cor do material
export function reboco() {
  return memo('reboco', () => {
    const [c, ctx] = canvas(256);
    const r = criarAleatorio(7);
    ctx.fillStyle = '#f4f0e8';
    ctx.fillRect(0, 0, 256, 256);
    manchas(ctx, 256, 256, r, 60, 'rgba(120,100,80,A)', 0.07, 10, 50);
    manchas(ctx, 256, 256, r, 40, 'rgba(255,255,255,A)', 0.12, 8, 40);
    // escorridos de chuva perto do alto
    for (let i = 0; i < 18; i++) {
      const x = r() * 256, l = 20 + r() * 70;
      const g = ctx.createLinearGradient(0, 0, 0, l);
      g.addColorStop(0, 'rgba(90,80,70,0.10)');
      g.addColorStop(1, 'rgba(90,80,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + r() * 4, l);
    }
    const img = ctx.getImageData(0, 0, 256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (r() - 0.5) * 14;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
    return textura(c);
  });
}

// telhas coloniais (capa e canal)
export function telha() {
  return memo('telha', () => {
    const [c, ctx] = canvas(256);
    const r = criarAleatorio(3);
    ctx.fillStyle = '#7a3524';
    ctx.fillRect(0, 0, 256, 256);
    const col = 8, lin = 8, w = 256 / col, h = 256 / lin;
    for (let j = 0; j < lin; j++) {
      for (let i = 0; i < col; i++) {
        const x = i * w + (j % 2) * 0, y = j * h;
        const tom = 150 + r() * 50;
        const g = ctx.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, `rgb(${tom * 0.62},${tom * 0.28},${tom * 0.18})`);
        g.addColorStop(0.5, `rgb(${tom * 1.08},${tom * 0.5},${tom * 0.32})`);
        g.addColorStop(1, `rgb(${tom * 0.62},${tom * 0.28},${tom * 0.18})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h);
        ctx.lineTo(x + 3, y + 2);
        ctx.quadraticCurveTo(x + w / 2, y - 3, x + w - 3, y + 2);
        ctx.lineTo(x + w - 2, y + h);
        ctx.closePath();
        ctx.fill();
        // musgo/sujeira ocasional
        if (r() < 0.15) {
          ctx.fillStyle = `rgba(70,80,40,${0.15 + r() * 0.2})`;
          ctx.fillRect(x + 4, y + h * 0.6, w - 8, h * 0.4);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x, y + h - 3, w, 3);
      }
    }
    return textura(c);
  });
}

// azulejo português azul e branco (padrão de 4 peças)
export function azulejo(corTinta = '#2a4f8a', fundo = '#f3efe6') {
  return memo('azulejo' + corTinta, () => {
    const [c, ctx] = canvas(256);
    const t = 128;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(i * t, j * t);
      ctx.fillStyle = fundo;
      ctx.fillRect(0, 0, t, t);
      ctx.strokeStyle = corTinta;
      ctx.fillStyle = corTinta;
      ctx.lineWidth = 4;
      // flor central
      ctx.translate(t / 2, t / 2);
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(0, -24, 9, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(18, -18);
        ctx.quadraticCurveTo(40, -30, 50, -50);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(46, -46, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = fundo;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = corTinta;
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      // quartos de círculo nos cantos (formam o padrão ao repetir)
      ctx.lineWidth = 5;
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.arc(t / 2, t / 2, 22, Math.PI, Math.PI * 1.5);
        ctx.stroke();
      }
      ctx.restore();
      // rejunte
      ctx.strokeStyle = 'rgba(120,110,95,0.6)';
      ctx.lineWidth = 2;
      ctx.strokeRect(i * t + 1, j * t + 1, t - 2, t - 2);
    }
    // craquelado e variação da tinta
    const r = criarAleatorio(11);
    manchas(ctx, 256, 256, r, 25, 'rgba(255,255,255,A)', 0.25, 6, 30);
    return textura(c);
  });
}

// pedra portuguesa em ondas (preto e branco), o chão das praças brasileiras
export function pedraPortuguesa() {
  return memo('pedraPort', () => {
    const tam = 512;
    const [c, ctx] = canvas(tam);
    const r = criarAleatorio(5);
    const claro = (x, y) => {
      // ondas largas
      const onda = Math.sin((x / tam) * Math.PI * 2 * 2) * 0.14;
      const v = ((y / tam) + onda) * 4;
      return Math.floor(v + 100) % 2 === 0;
    };
    ctx.fillStyle = '#4a4a4c';
    ctx.fillRect(0, 0, tam, tam);
    const s = 9;
    for (let y = 0; y < tam; y += s) {
      for (let x = 0; x < tam; x += s) {
        const jx = x + (r() - 0.5) * 3, jy = y + (r() - 0.5) * 3;
        const cl = claro(x + s / 2, y + s / 2);
        const b = cl ? 215 + r() * 30 : 45 + r() * 25;
        const tint = cl ? [b, b * 0.97, b * 0.9] : [b, b, b * 1.05];
        ctx.fillStyle = `rgb(${tint[0] | 0},${tint[1] | 0},${tint[2] | 0})`;
        const w = s - 1.5 - r() * 1.5, h = s - 1.5 - r() * 1.5;
        ctx.beginPath();
        ctx.roundRect(jx, jy, w, h, 2);
        ctx.fill();
      }
    }
    return textura(c);
  });
}

// calçamento de pedra simples (ruas da vila)
export function paralelepipedo() {
  return memo('paralelo', () => {
    const [c, ctx] = canvas(256);
    const r = criarAleatorio(9);
    ctx.fillStyle = '#6d655c';
    ctx.fillRect(0, 0, 256, 256);
    const h = 21.33;
    for (let j = 0; j < 12; j++) {
      let x = (j % 2) * -16;
      while (x < 256) {
        const w = 26 + r() * 14;
        const t = 150 + r() * 50;
        ctx.fillStyle = `rgb(${t},${t * 0.93},${t * 0.85})`;
        ctx.beginPath();
        ctx.roundRect(x + 1.5, j * h + 1.5, w - 3, h - 3, 4);
        ctx.fill();
        x += w;
      }
    }
    manchas(ctx, 256, 256, r, 30, 'rgba(40,35,30,A)', 0.12, 10, 40);
    return textura(c);
  });
}

export function madeira(cor = [150, 100, 62]) {
  return memo('madeira' + cor.join(), () => {
    const [c, ctx] = canvas(256);
    const r = criarAleatorio(13);
    const tabuas = 6, h = 256 / tabuas;
    for (let j = 0; j < tabuas; j++) {
      const k = 0.85 + r() * 0.3;
      ctx.fillStyle = `rgb(${cor[0] * k},${cor[1] * k},${cor[2] * k})`;
      ctx.fillRect(0, j * h, 256, h);
      for (let i = 0; i < 26; i++) {
        ctx.strokeStyle = `rgba(60,35,20,${0.06 + r() * 0.12})`;
        ctx.lineWidth = 1 + r();
        ctx.beginPath();
        const y = j * h + r() * h;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(80, y + (r() - 0.5) * 6, 170, y + (r() - 0.5) * 6, 256, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30,18,10,0.55)';
      ctx.fillRect(0, j * h, 256, 2);
      // pregos
      ctx.fillStyle = 'rgba(40,40,40,0.6)';
      ctx.fillRect(20, j * h + h / 2, 3, 3);
      ctx.fillRect(230, j * h + h / 2, 3, 3);
    }
    return textura(c);
  });
}

// chita: o tecido floral das festas brasileiras
export function chita(fundo = '#b8312b', variante = 1) {
  return memo('chita' + fundo + variante, () => {
    const [c, ctx] = canvas(512);
    const r = criarAleatorio(21 + variante);
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, 512, 512);
    const flores = [
      ['#f6c945', '#e0752d'], ['#f4f0e6', '#e05a6f'], ['#2f5a8f', '#9fc6e8'], ['#e98aa3', '#f7d2dc'],
    ];
    const folha = (x, y, a, s) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = '#2f6b3a';
      ctx.beginPath(); ctx.ellipse(0, -s, s * 0.45, s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a8c870'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 1.8); ctx.stroke();
      ctx.restore();
    };
    const flor = (x, y, s) => {
      const [p, m] = flores[Math.floor(r() * flores.length)];
      for (let k = 0; k < 3; k++) folha(x, y, r() * 6.28, s * 0.7);
      const n = 5 + Math.floor(r() * 3);
      ctx.fillStyle = p;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.55, s * 0.4, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = m;
      ctx.beginPath(); ctx.arc(x, y, s * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(40,20,10,0.6)';
      for (let k = 0; k < 7; k++) {
        ctx.beginPath(); ctx.arc(x + (r() - 0.5) * s * 0.4, y + (r() - 0.5) * s * 0.4, 1.6, 0, 6.3); ctx.fill();
      }
    };
    // desenha repetindo nas bordas para emendar
    const pts = [];
    for (let i = 0; i < 14; i++) pts.push([r() * 512, r() * 512, 26 + r() * 30]);
    for (const [x, y, s] of pts) for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) flor(x + ox, y + oy, s);
    // pontinhos
    ctx.fillStyle = 'rgba(255,240,200,0.5)';
    for (let i = 0; i < 300; i++) { ctx.beginPath(); ctx.arc(r() * 512, r() * 512, 1.5, 0, 6.3); ctx.fill(); }
    return textura(c);
  });
}

// linho com estampa miúda de folhinhas (camisa do Lucas)
export function linho(fundo = '#c85a3c', tinta = 'rgba(250,236,210,0.55)') {
  return memo('linho' + fundo, () => {
    const [c, ctx] = canvas(256);
    const r = criarAleatorio(31);
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 2) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`;
      ctx.fillRect(0, i, 256, 1);
      ctx.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`;
      ctx.fillRect(i, 0, 1, 256);
    }
    ctx.fillStyle = tinta;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const x = i * 32 + (j % 2) * 16 + 8, y = j * 32 + 8;
      ctx.save(); ctx.translate(x, y); ctx.rotate(((i + j) % 4) * 0.8);
      ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 5.5, 0, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    return textura(c);
  });
}

// listras de toldo
export function listras(a = '#f3ead8', b = '#c4583c', n = 8) {
  return memo('listras' + a + b + n, () => {
    const [c, ctx] = canvas(128, 16);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? b : a;
      ctx.fillRect((i / n) * 128, 0, 128 / n + 1, 16);
    }
    return textura(c);
  });
}

// folha de palmeira (com recorte em alfa)
export function folhaPalmeira() {
  return memo('folhaPalm', () => {
    const [c, ctx] = canvas(128, 512);
    const r = criarAleatorio(41);
    ctx.clearRect(0, 0, 128, 512);
    ctx.strokeStyle = '#6b7f3a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(64, 512); ctx.lineTo(64, 0); ctx.stroke();
    for (let y = 500; y > 10; y -= 9) {
      const t = y / 512;
      const comp = 58 * Math.sin(Math.PI * Math.min(1, (1 - t) * 1.05 + 0.08));
      for (const lado of [-1, 1]) {
        const tom = 90 + r() * 50;
        ctx.strokeStyle = `rgb(${tom * 0.45},${tom},${tom * 0.4})`;
        ctx.lineWidth = 5 + r() * 2;
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.quadraticCurveTo(64 + lado * comp * 0.5, y - 10, 64 + lado * comp, y - 22 - r() * 10);
        ctx.stroke();
      }
    }
    const t = textura(c, { repetir: false });
    return t;
  });
}

// cacho de folhas genérico (copas)
export function folhagem() {
  return memo('folhagem', () => {
    const [c, ctx] = canvas(256);
    const r = criarAleatorio(51);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = r() * 256, y = r() * 256, s = 2.5 + r() * 5;
      const v = 195 + r() * 60;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.6, r() * 3, 0, 6.3); ctx.fill();
    }
    return textura(c, { srgb: true });
  });
}

// palha trançada
export function palha() {
  return memo('palha', () => {
    const [c, ctx] = canvas(128);
    ctx.fillStyle = '#c9a259';
    ctx.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const h = (i + j) % 2;
      const g = ctx.createLinearGradient(i * 16, j * 16, i * 16 + (h ? 16 : 0), j * 16 + (h ? 0 : 16));
      g.addColorStop(0, '#e6c47a'); g.addColorStop(1, '#a8803e');
      ctx.fillStyle = g;
      ctx.fillRect(i * 16 + 1, j * 16 + 1, 14, 14);
    }
    return textura(c);
  });
}

// mancha de luz macia (para poças de luz no chão, brilhos, vaga-lumes)
export function brilho() {
  return memo('brilho', () => {
    const [c, ctx] = canvas(128);
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return textura(c, { repetir: false });
  });
}

// texto pintado em placa (letreiros)
export function letreiro(texto, { largura = 512, altura = 128, fundo = '#2f5a8f', tinta = '#f3ead8', fonte = 'Fraunces', borda = '#f0c56a', italico = true } = {}) {
  const [c, ctx] = canvas(largura, altura);
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, largura, altura);
  ctx.strokeStyle = borda;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, largura - 16, altura - 16);
  ctx.fillStyle = tinta;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let tam = altura * 0.5;
  ctx.font = `${italico ? 'italic ' : ''}600 ${tam}px ${fonte}, Georgia, serif`;
  while (ctx.measureText(texto).width > largura * 0.86 && tam > 10) {
    tam -= 2;
    ctx.font = `${italico ? 'italic ' : ''}600 ${tam}px ${fonte}, Georgia, serif`;
  }
  ctx.fillText(texto, largura / 2, altura / 2 + 2);
  return textura(c, { repetir: false });
}

// mostrador do relógio da torre
export function mostrador() {
  const [c, ctx] = canvas(256);
  ctx.fillStyle = '#f6efdf';
  ctx.beginPath(); ctx.arc(128, 128, 124, 0, 6.3); ctx.fill();
  ctx.strokeStyle = '#2b2a33'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(128, 128, 116, 0, 6.3); ctx.stroke();
  ctx.fillStyle = '#2b2a33';
  ctx.font = '600 30px Fraunces, Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const rom = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(rom[i], 0, 0);
    ctx.restore();
  }
  return textura(c, { repetir: false });
}
