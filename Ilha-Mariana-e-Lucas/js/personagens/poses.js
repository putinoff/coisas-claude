// Animação procedural: cada estado gera uma pose-alvo e as juntas deslizam até ela.
// Convenções (personagem olhando para +z): rotação x negativa leva braço/perna para a frente;
// joelho positivo dobra para trás; cotovelo negativo dobra para a frente.

export const JUNTAS = ['quadril', 'tronco', 'pescoco', 'cabeca', 'ombroE', 'ombroD', 'cotoveloE', 'cotoveloD', 'coxaE', 'coxaD', 'joelhoE', 'joelhoD', 'peE', 'peD'];

export function poseVazia() {
  const p = { y: 0, x: 0 };
  for (const j of JUNTAS) p[j] = [0, 0, 0];
  return p;
}

const sin = Math.sin, cos = Math.cos, max = Math.max, PI = Math.PI;

// ---- geradores de pose ----
function parado(p, t, a) {
  const resp = sin(t * 1.7);
  p.tronco[0] = resp * 0.018 - 0.02;
  p.pescoco[0] = -resp * 0.01;
  // peso trocando de perna devagar
  const peso = sin(t * 0.35 + a.semente);
  p.quadril[2] = peso * 0.035;
  p.x = peso * 0.012;
  p.tronco[2] = -peso * 0.03;
  p.coxaE[2] = -peso * 0.03; p.coxaD[2] = -peso * 0.03;
  p.joelhoE[0] = max(0, peso) * 0.12; p.joelhoD[0] = max(0, -peso) * 0.12;
  p.coxaE[0] = -max(0, peso) * 0.06; p.coxaD[0] = -max(0, -peso) * 0.06;
  p.ombroE = [0.03, 0, 0.1 + resp * 0.012];
  p.ombroD = [0.03, 0, -0.1 - resp * 0.012];
  p.cotoveloE[0] = -0.16; p.cotoveloD[0] = -0.16;
  // olhar ao redor
  p.cabeca[1] = a.olharY; p.cabeca[0] = a.olharX;
}

function locomocao(p, t, a, correr) {
  const f = a.fase;
  const A = correr ? 0.78 : 0.48;
  p.coxaE[0] = -sin(f) * A;
  p.coxaD[0] = sin(f) * A;
  const B = correr ? 1.5 : 0.9;
  p.joelhoE[0] = 0.08 + B * Math.pow(max(0, cos(f)), 1.3);
  p.joelhoD[0] = 0.08 + B * Math.pow(max(0, -cos(f)), 1.3);
  p.peE[0] = -sin(f) * 0.25 + 0.1;
  p.peD[0] = sin(f) * 0.25 + 0.1;
  const Ab = correr ? 0.95 : 0.42;
  p.ombroE = [sin(f) * Ab, 0, 0.12];
  p.ombroD = [-sin(f) * Ab, 0, -0.12];
  p.cotoveloE[0] = correr ? -1.35 : -0.3 - max(0, -sin(f)) * 0.3;
  p.cotoveloD[0] = correr ? -1.35 : -0.3 - max(0, sin(f)) * 0.3;
  p.y = cos(2 * f) * (correr ? 0.035 : 0.02) - (correr ? 0.04 : 0.012);
  p.quadril[1] = sin(f) * (correr ? 0.14 : 0.1);
  p.quadril[2] = cos(f) * 0.03;
  p.tronco[1] = -sin(f) * (correr ? 0.2 : 0.14);
  p.tronco[0] = correr ? 0.2 : 0.04;
  p.cabeca[1] = sin(f) * 0.06;
  p.cabeca[0] = correr ? -0.12 : -0.02;
}

function sentado(p, t, a) {
  p.y = -0.25;
  p.coxaE = [-1.5, 0, 0.08]; p.coxaD = [-1.5, 0, -0.08];
  p.joelhoE[0] = 1.42 + sin(t * 0.9) * 0.05; p.joelhoD[0] = 1.5;
  p.peE[0] = 0.05; p.peD[0] = 0.05;
  p.tronco[0] = -0.05 + sin(t * 1.6) * 0.015;
  p.ombroE = [-0.45, 0, 0.14]; p.ombroD = [-0.45, 0, -0.14];
  p.cotoveloE[0] = -0.9; p.cotoveloD[0] = -0.9;
  p.cabeca[1] = a.olharY * 0.6; p.cabeca[0] = a.olharX;
  if (a.encostar) {
    // encosta no ombro de quem está ao lado
    p.tronco[2] = a.encostar * 0.12;
    p.cabeca[2] = a.encostar * 0.32;
    p.cabeca[1] = -a.encostar * 0.15;
  }
  if (a.abracadoLado) {
    // braço por trás das costas de quem está ao lado
    const s = a.abracadoLado; // 1: parceiro à esquerda
    const o = s > 0 ? 'ombroE' : 'ombroD', c = s > 0 ? 'cotoveloE' : 'cotoveloD';
    p[o] = [0.25, 0, 1.6 * s];
    p[c] = [-0.4, 0, 0];
  }
}

function acenar(p, t) {
  parado(p, t, { semente: 0, olharX: -0.08, olharY: 0 });
  p.ombroD = [-0.15, 0, -2.55 + sin(t * 11) * 0.22];
  p.cotoveloD = [-0.45, 0, 0];
  p.tronco[2] = 0.05;
  p.cabeca[2] = 0.08;
}

function comemorar(p, t) {
  const c = (t * 1.6) % 1;
  const pulo = max(0, sin(c * PI * 2)) ;
  p.y = pulo * 0.34 - (1 - pulo) * 0.05;
  const agacha = max(0, -sin(c * PI * 2));
  p.coxaE[0] = -agacha * 0.6 - pulo * 0.15; p.coxaD[0] = -agacha * 0.6 - pulo * 0.3;
  p.joelhoE[0] = agacha * 1.1 + pulo * 0.3; p.joelhoD[0] = agacha * 1.1 + pulo * 0.6;
  p.ombroE = [-0.2, 0, 2.7 + sin(t * 14) * 0.1];
  p.ombroD = [-0.2, 0, -2.7 - sin(t * 14) * 0.1];
  p.cotoveloE[0] = -0.3; p.cotoveloD[0] = -0.3;
  p.cabeca[0] = -0.25;
  p.tronco[0] = -0.08;
}

function dancar(p, t, a) {
  // gingado de bossa/samba: quadril de lado, passinhos, braços soltos
  const b = t * PI * 2 * 1.0;
  p.x = sin(b) * 0.05;
  p.quadril[2] = sin(b) * 0.14;
  p.quadril[1] = sin(b * 0.5) * 0.25;
  p.tronco[2] = -sin(b) * 0.12;
  p.tronco[1] = -sin(b * 0.5) * 0.2;
  p.y = -Math.abs(sin(b)) * 0.05;
  p.coxaE[0] = -max(0, sin(b)) * 0.4; p.coxaD[0] = -max(0, -sin(b)) * 0.4;
  p.joelhoE[0] = 0.15 + max(0, sin(b)) * 0.6; p.joelhoD[0] = 0.15 + max(0, -sin(b)) * 0.6;
  p.coxaE[2] = 0.06; p.coxaD[2] = -0.06;
  p.ombroE = [-0.5 + sin(b) * 0.4, 0, 0.5 + cos(b) * 0.2];
  p.ombroD = [-0.5 - sin(b) * 0.4, 0, -0.5 + cos(b) * 0.2];
  p.cotoveloE[0] = -1.3; p.cotoveloD[0] = -1.3;
  p.cabeca[2] = sin(b) * 0.1;
  p.cabeca[0] = -0.05 + sin(b * 2) * 0.04;
  if (a.par) {
    // dança a dois: uma mão dada, a outra na cintura
    p.ombroE = [-1.1, 0.2, 0.35 + sin(b) * 0.08];
    p.cotoveloE[0] = -0.4;
  }
}

function abracar(p, t) {
  p.ombroE = [-1.25, 0, -0.35]; p.ombroD = [-1.25, 0, 0.35];
  p.cotoveloE = [-0.9, 0, 0]; p.cotoveloD = [-0.9, 0, 0];
  p.tronco[0] = 0.12;
  p.cabeca = [0.1, 0.35, 0.15];
  p.y = sin(t * 2) * 0.005;
  p.coxaE[0] = -0.05;
  p.joelhoD[0] = 0.15 + max(0, sin(t * 1.5)) * 0.3; // pezinho levantado
  p.coxaD[0] = 0.15;
}

function interagir(p, t, a) {
  parado(p, t, a);
  const k = Math.min(1, a.tempoEstado * 4) * (a.tempoEstado < 0.7 ? 1 : Math.max(0, 1 - (a.tempoEstado - 0.7) * 4));
  p.ombroD = [-1.3 * k, 0, -0.1];
  p.cotoveloD[0] = -0.25;
  p.tronco[0] = 0.12 * k;
  p.cabeca[0] = 0.15 * k;
}

// toque na bola (altinha): pé, joelho ou cabeça
function tocarBola(p, t, a) {
  const k = Math.min(1, a.tempoEstado / 0.35);
  const ida = sin(k * PI);
  const tipo = a.tipoToque || 'pe';
  p.ombroE = [0.2, 0, 0.6]; p.ombroD = [0.2, 0, -0.6];
  if (tipo === 'pe') {
    p.coxaD[0] = -1.25 * ida;
    p.joelhoD[0] = 0.7 * (1 - ida) + 0.1;
    p.tronco[0] = -0.15 * ida;
    p.joelhoE[0] = 0.2;
  } else if (tipo === 'joelho') {
    p.coxaE[0] = -1.4 * ida;
    p.joelhoE[0] = 1.6 * ida;
    p.y = ida * 0.05;
  } else {
    p.y = ida * 0.22;
    p.tronco[0] = -0.25 + ida * 0.35;
    p.cabeca[0] = -0.5 * (1 - ida) + 0.2 * ida;
    p.joelhoE[0] = p.joelhoD[0] = 0.3 * (1 - ida);
  }
}

// poses de foto
function poseFoto(p, t, a) {
  parado(p, t, { ...a, olharX: -0.05, olharY: 0 });
  const tipo = a.poseFoto || 0;
  if (tipo === 0) { // "V" de vitória perto do rosto
    p.ombroD = [-0.6, 0, -2.1];
    p.cotoveloD = [-2.0, 0.3, 0];
    p.cabeca[2] = 0.12;
  } else if (tipo === 1) { // coração com os braços acima da cabeça
    p.ombroE = [-0.25, 0, 2.55]; p.ombroD = [-0.25, 0, -2.55];
    p.cotoveloE = [-0.1, 0, 1.3]; p.cotoveloD = [-0.1, 0, -1.3];
  } else if (tipo === 2) { // apontando para o céu
    p.ombroD = [-2.6, 0, -0.3];
    p.cotoveloD[0] = -0.05;
    p.cabeca[0] = -0.35;
    p.tronco[0] = -0.06;
  } else { // mãos na cintura, confiante
    p.ombroE = [0, 0, 0.6]; p.ombroD = [0, 0, -0.6];
    p.cotoveloE = [-1.6, 0, 0]; p.cotoveloD = [-1.6, 0, 0];
    p.quadril[2] = 0.08; p.tronco[2] = -0.06;
  }
}

function olharCeu(p, t, a) {
  sentado(p, t, a);
  p.cabeca[0] = -0.45;
  p.tronco[0] = -0.2;
}

// coreografia da aba de músicas: a pose vem de fora (função pura do tempo da música)
function coreografia(p, t, a) {
  if (a.coreografia) a.coreografia(p);
  else parado(p, t, a);
}

const GERADORES = { parado, sentado, acenar, comemorar, dancar, abracar, interagir, tocarBola, poseFoto, olharCeu, coreografia };

// ---- pés no chão (só para as coreografias) ----
// cinemática direta das pernas: altura mais baixa da sola em relação à pose neutra.
// Assim o quadril desce exatamente o quanto os joelhos dobram — sem afundar nem flutuar.
function girar(v, r) {
  // Euler XYZ do three.js: v' = Rx·Ry·Rz·v
  let [x, y, z] = v;
  let c = Math.cos(r[2]), s = Math.sin(r[2]);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(r[1]); s = Math.sin(r[1]);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(r[0]); s = Math.sin(r[0]);
  [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}
const SOLA = [[0, -0.05, -0.03], [0, -0.05, 0.12]]; // calcanhar e ponta, no espaço do pé
function soma(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function solaMaisBaixa(at, J) {
  let min = Infinity;
  for (const s of ['E', 'D']) {
    const coxa = J['coxa' + s].position, joelho = J['joelho' + s].position, pe = J['pe' + s].position;
    for (const ponto of SOLA) {
      let v = girar(ponto, at['pe' + s]);
      v = girar(soma([pe.x, pe.y, pe.z], v), at['joelho' + s]);
      v = girar(soma([joelho.x, joelho.y, joelho.z], v), at['coxa' + s]);
      v = girar(soma([coxa.x, coxa.y, coxa.z], v), at.quadril);
      if (v[1] < min) min = v[1];
    }
  }
  return min;
}

export class Animador {
  constructor(boneco) {
    this.b = boneco;
    this.estado = 'parado';
    this.tempoEstado = 0;
    this.t = Math.random() * 10;
    this.atual = poseVazia();
    this.alvo = poseVazia();
    this.aux = { fase: 0, semente: Math.random() * 6, olharX: 0, olharY: 0, tempoEstado: 0 };
    this.velocidade = 0; // m/s
    this.piscar = 2;
    this.olharTimer = 0;
    this.olharAlvo = [0, 0];
    this.balancoVel = 0;
    this.balancoAng = 0;
    this.expressao = 'sorriso';
    this.taxa = 12;
    this.passoAnterior = 0;
    this.aoPasso = null;
    this.pesoChao = 0;
    this.solaNeutra = null;
  }

  definir(estado, opcoes = {}) {
    if (estado !== this.estado) this.tempoEstado = 0;
    this.estado = estado;
    Object.assign(this.aux, opcoes);
  }

  atualizar(dt) {
    this.t += dt;
    this.tempoEstado += dt;
    const a = this.aux;
    a.tempoEstado = this.tempoEstado;
    const p = poseVazia();

    // olhar aleatório quando parado
    this.olharTimer -= dt;
    if (this.olharTimer <= 0) {
      this.olharTimer = 2 + Math.random() * 4;
      this.olharAlvo = Math.random() < 0.45 ? [0, 0] : [(Math.random() - 0.6) * 0.25, (Math.random() - 0.5) * 0.9];
    }
    if (a.olharPara !== undefined && a.olharPara !== null) this.olharAlvo = [a.olharPara[0], a.olharPara[1]];
    a.olharX += (this.olharAlvo[0] - a.olharX) * Math.min(1, dt * 3);
    a.olharY += (this.olharAlvo[1] - a.olharY) * Math.min(1, dt * 3);

    if (this.estado === 'parado' || this.estado === 'andar' || this.estado === 'correr') {
      // mistura contínua parado → andar → correr conforme a velocidade
      const v = this.velocidade;
      const passo = v < 4.5 ? 1.55 : 1.15; // metros por meio ciclo
      a.fase += (v / passo) * Math.PI * dt;
      // avisa os passos (som)
      const fasePasso = Math.floor(a.fase / Math.PI);
      if (fasePasso !== this.passoAnterior && v > 0.5 && this.aoPasso) this.aoPasso(v);
      this.passoAnterior = fasePasso;
      const pParado = poseVazia(); parado(pParado, this.t, a);
      const pAndar = poseVazia(); locomocao(pAndar, this.t, a, false);
      const pCorrer = poseVazia(); locomocao(pCorrer, this.t, a, true);
      const wAndar = Math.min(1, v / 1.5);
      const wCorrer = Math.max(0, Math.min(1, (v - 3.5) / 2.5));
      misturar(p, pParado, pAndar, wAndar);
      misturar(p, p, pCorrer, wCorrer);
      this.taxa = 14;
    } else {
      GERADORES[this.estado](p, this.t, a);
      this.taxa = this.estado === 'tocarBola' ? 26 : this.estado === 'comemorar' || this.estado === 'coreografia' ? 18 : 9;
    }
    // aterramento: ligado na coreografia; ao sair, desliga devagar enquanto as pernas se esticam
    if (this.estado === 'coreografia') this.pesoChao = 1;
    else if (this.pesoChao > 0) this.pesoChao = Math.max(0, this.pesoChao - dt * 2.5);
    if (a.noAr) { p.coxaE[0] = -0.5; p.joelhoE[0] = 0.9; p.coxaD[0] = 0.2; p.joelhoD[0] = 0.5; p.ombroE[2] = 0.8; p.ombroD[2] = -0.8; }

    // suaviza até o alvo
    const k = 1 - Math.exp(-this.taxa * dt);
    const at = this.atual;
    at.y += (p.y - at.y) * k;
    at.x += (p.x - at.x) * k;
    for (const j of JUNTAS) for (let i = 0; i < 3; i++) at[j][i] += (p[j][i] - at[j][i]) * k;
    this.aplicar();
    this.rosto(dt);
  }

  aplicar() {
    const J = this.b.j, at = this.atual;
    let ajuste = 0;
    if (this.pesoChao > 0) {
      if (!this.solaNeutra || this.solaNeutra.j !== J) this.solaNeutra = { j: J, y: solaMaisBaixa(poseVazia(), J) };
      ajuste = (this.solaNeutra.y - solaMaisBaixa(at, J)) * Math.min(1, this.pesoChao * 1.6);
    }
    J.quadril.position.y = 0.74 + at.y + ajuste;
    J.quadril.position.x = at.x;
    for (const j of JUNTAS) {
      const o = J[j];
      if (!o) continue;
      const base = j === 'ombroE' ? 0.08 : j === 'ombroD' ? -0.08 : 0;
      o.rotation.set(at[j][0], at[j][1], at[j][2] + base);
    }
    // saia acompanha as pernas
    if (J.saia) {
      const abre = Math.max(Math.abs(at.coxaE[0]), Math.abs(at.coxaD[0]));
      J.saia.rotation.x = (at.coxaE[0] + at.coxaD[0]) * 0.35 + this.balancoAng * 0.3;
      J.saia.scale.set(1 + abre * 0.18, 1 - abre * 0.06, 1 + abre * 0.3);
    }
  }

  rosto(dt) {
    const b = this.b;
    // piscar
    this.piscar -= dt;
    let fechado = 1;
    if (this.piscar < 0.12) fechado = Math.abs(this.piscar - 0.06) / 0.06;
    if (this.piscar <= 0) this.piscar = 2 + Math.random() * 3.5;
    if (this.estado === 'olharCeu' || this.aux.olhosFechados) fechado = this.aux.olhosFechados ? 0.12 : fechado;
    for (const o of b.rosto.olhos) o.scale.y = Math.max(0.08, fechado);
    const aberta = this.estado === 'comemorar' || this.expressao === 'aberta';
    b.rosto.aberta.visible = aberta;
    b.rosto.fenda.visible = !aberta;
    b.rosto.labioInf.position.y = b.rosto.labioInfY - (aberta ? 0.012 : 0);
    // sobrancelhas sobem ao comemorar
    for (const s of b.rosto.sobrancelhas) s.position.y = s.userData.y0 + (aberta ? 0.01 : 0);
    // mechas do cabelo: mola que reage ao movimento
    const alvo = -Math.min(0.5, this.velocidade * 0.06) + Math.sin(this.t * 2) * 0.02;
    const acel = (alvo - this.balancoAng) * 60 - this.balancoVel * 7;
    this.balancoVel += acel * dt;
    this.balancoAng += this.balancoVel * dt;
    if (b.balanco) b.balanco.rotation.x = -this.balancoAng * 0.6;
  }
}

function misturar(saida, a, b, w) {
  saida.y = a.y + (b.y - a.y) * w;
  saida.x = a.x + (b.x - a.x) * w;
  for (const j of JUNTAS) {
    const r = saida[j] === a[j] ? saida[j] : (saida[j] = [0, 0, 0]);
    for (let i = 0; i < 3; i++) r[i] = a[j][i] + (b[j][i] - a[j][i]) * w;
  }
}
