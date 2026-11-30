// Utilidades pequenas: aleatório com semente, ruído, interpolação.

export function criarAleatorio(semente = 1) {
  let s = semente >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.entre = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.escolher = (lista) => lista[Math.floor(r() * lista.length)];
  return r;
}

// ruído de valor 2D suave (determinístico)
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const suave = (t) => t * t * (3 - 2 * t);

export function ruido2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  const u = suave(xf), v = suave(yf);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

export function fbm(x, y, oitavas = 4) {
  let soma = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < oitavas; i++) {
    soma += ruido2(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return soma / norm;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const suavizar = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// aproximação exponencial independente do framerate
export const amortecer = (atual, alvo, taxa, dt) => lerp(atual, alvo, 1 - Math.exp(-taxa * dt));

export function angDif(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export const amortecerAng = (atual, alvo, taxa, dt) => atual + angDif(atual, alvo) * (1 - Math.exp(-taxa * dt));

export function distSegmento(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-6;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  const qx = ax + dx * t - px, qz = az + dz * t - pz;
  return Math.sqrt(qx * qx + qz * qz);
}

// pequeno barramento de eventos
export class Eventos {
  constructor() { this.m = new Map(); }
  on(nome, fn) { (this.m.get(nome) || this.m.set(nome, []).get(nome)).push(fn); return () => this.off(nome, fn); }
  off(nome, fn) { const l = this.m.get(nome); if (l) l.splice(l.indexOf(fn) >>> 0, 1); }
  emit(nome, dados) { const l = this.m.get(nome); if (l) for (const fn of [...l]) fn(dados); }
}
