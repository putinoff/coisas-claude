// Colisões simples no plano XZ: círculos e caixas orientadas, numa grade espacial.
import { altura } from '../mundo/mapa.js';

const CEL = 8;

export class Colisao {
  constructor() {
    this.grade = new Map();
    this.limiteAgua = -0.45; // dá para molhar os pés no raso
    this.plataformas = [];   // píer, passarela: retângulos onde se anda acima do chão
  }

  // retângulo (x0..x1, z0..z1) ou, com raio, um disco centrado no meio do retângulo
  plataforma(x0, x1, z0, z1, y, raio = 0) { this.plataformas.push({ x0, x1, z0, z1, y, raio, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }); }

  // altura do chão andável (terreno ou plataforma)
  alturaEm(x, z) {
    let h = altura(x, z);
    for (const p of this.plataformas) {
      const dentro = p.raio ? Math.hypot(x - p.cx, z - p.cz) <= p.raio : x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1;
      if (dentro) h = Math.max(h, p.y);
    }
    return h;
  }

  chave(i, j) { return i * 10007 + j; }

  inserir(c, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / CEL); i <= Math.floor(x1 / CEL); i++)
      for (let j = Math.floor(z0 / CEL); j <= Math.floor(z1 / CEL); j++) {
        const k = this.chave(i, j);
        if (!this.grade.has(k)) this.grade.set(k, []);
        this.grade.get(k).push(c);
      }
    return c;
  }

  circulo(x, z, r, dados = {}) {
    return this.inserir({ tipo: 'c', x, z, r, ativo: true, ...dados }, x - r, z - r, x + r, z + r);
  }

  // caixa centrada em (x,z), largura no eixo x local, fundo no z local, girada em y por rot
  caixa(x, z, largura, fundo, rot = 0, dados = {}) {
    const hw = largura / 2, hd = fundo / 2;
    const ext = Math.hypot(hw, hd);
    return this.inserir({ tipo: 'b', x, z, hw, hd, cos: Math.cos(rot), sin: Math.sin(rot), ativo: true, ...dados }, x - ext, z - ext, x + ext, z + ext);
  }

  // empurra um círculo (px,pz,raio) para fora de tudo.
  // pe: altura dos pés — obstáculos baixos com 'topo' abaixo dos pés são pulados por cima
  resolver(px, pz, raio, ignorar = null, pe = -Infinity) {
    for (let passe = 0; passe < 2; passe++) {
      const i = Math.floor(px / CEL), j = Math.floor(pz / CEL);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const lista = this.grade.get(this.chave(i + di, j + dj));
        if (!lista) continue;
        for (const c of lista) {
          if (!c.ativo || c === ignorar) continue;
          if (c.topo !== undefined && pe > c.topo) continue;
          if (c.tipo === 'c') {
            const dx = px - c.x, dz = pz - c.z;
            const d = Math.hypot(dx, dz), min = c.r + raio;
            if (d < min && d > 1e-5) { px = c.x + (dx / d) * min; pz = c.z + (dz / d) * min; }
          } else {
            // para o espaço local da caixa
            const dx = px - c.x, dz = pz - c.z;
            const lx = dx * c.cos - dz * c.sin;
            const lz = dx * c.sin + dz * c.cos;
            const qx = Math.max(-c.hw, Math.min(c.hw, lx));
            const qz = Math.max(-c.hd, Math.min(c.hd, lz));
            let ex = lx - qx, ez = lz - qz;
            let d = Math.hypot(ex, ez);
            let nx, nz;
            if (d < 1e-5) {
              // dentro: sai pelo lado mais próximo
              const sx = c.hw - Math.abs(lx), sz = c.hd - Math.abs(lz);
              if (sx < sz) { nx = Math.sign(lx) || 1; nz = 0; d = -sx; } else { nx = 0; nz = Math.sign(lz) || 1; d = -sz; }
            } else { nx = ex / d; nz = ez / d; }
            if (d < raio) {
              const empurra = raio - d;
              const lx2 = lx + nx * empurra, lz2 = lz + nz * empurra;
              px = c.x + lx2 * c.cos + lz2 * c.sin;
              pz = c.z - lx2 * c.sin + lz2 * c.cos;
            }
          }
        }
      }
    }
    return [px, pz];
  }

  // ponto dentro de algum obstáculo grande (para a câmera). py: altura do ponto testado
  bloqueia(px, pz, py = -Infinity) {
    const lista = this.grade.get(this.chave(Math.floor(px / CEL), Math.floor(pz / CEL)));
    if (!lista) return false;
    for (const c of lista) {
      if (!c.ativo) continue;
      const tc = c.topoCam ?? c.topo; // topoCam: altura que só vale para a câmera (casas, água)
      if (tc !== undefined && py > tc + 0.3) continue; // a câmera passa por cima de coisas baixas
      if (c.tipo === 'c') { if (c.r >= 0.4 && Math.hypot(px - c.x, pz - c.z) < c.r) return true; }
      else if (c.hw > 0.5 && c.hd > 0.5) {
        const dx = px - c.x, dz = pz - c.z;
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        if (Math.abs(lx) < c.hw && Math.abs(lz) < c.hd) return true;
      }
    }
    return false;
  }

  // move de (x,z) para (nx,nz) respeitando a água funda
  mover(x, z, nx, nz, raio, pe = -Infinity) {
    [nx, nz] = this.resolver(nx, nz, raio, null, pe);
    if (this.alturaEm(nx, nz) < this.limiteAgua) {
      // desliza ao longo da costa
      if (this.alturaEm(nx, z) >= this.limiteAgua) nz = z;
      else if (this.alturaEm(x, nz) >= this.limiteAgua) nx = x;
      else { nx = x; nz = z; }
      // o deslize pode entrar numa rocha da costa: resolve de novo
      [nx, nz] = this.resolver(nx, nz, raio, null, pe);
      if (this.alturaEm(nx, nz) < this.limiteAgua) { nx = x; nz = z; }
    }
    return [nx, nz];
  }
}
