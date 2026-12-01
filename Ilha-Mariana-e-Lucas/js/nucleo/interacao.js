// Registro de coisas com que dá para interagir: o mais próximo aparece com uma dica discreta.
import * as THREE from 'three';

export class Interacoes {
  constructor() {
    this.itens = [];
    this.atual = null;
  }

  /**
   * @param {object} item { x, y, z, raio, rotulo, acao(jogador), condicao?(), alturaDica? }
   */
  adicionar(item) {
    item.raio = item.raio || 1.8;
    item.ativo = item.ativo ?? true;
    this.itens.push(item);
    return item;
  }

  remover(item) {
    const i = this.itens.indexOf(item);
    if (i >= 0) this.itens.splice(i, 1);
  }

  atualizar(jogador) {
    let melhor = null, md = Infinity;
    if (!jogador.ocupado) {
      const p = jogador.pos;
      const fx = Math.sin(jogador.rumo), fz = Math.cos(jogador.rumo);
      for (const it of this.itens) {
        if (!it.ativo || (it.condicao && !it.condicao())) continue;
        const dx = it.x - p.x, dz = it.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > it.raio) continue;
        if (Math.abs((it.y ?? p.y) - p.y) > 3) continue;
        // prefere o que está na frente
        const frente = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
        const custo = d - frente * 0.6;
        if (custo < md) { md = custo; melhor = it; }
      }
    } else if (jogador.ocupado.sair) {
      melhor = jogador.ocupado.sair;
    }
    this.atual = melhor;
    return melhor;
  }

  posicaoDica(it, alvo = new THREE.Vector3()) {
    return alvo.set(it.x, (it.y ?? 0) + (it.alturaDica ?? 1.6), it.z);
  }
}
