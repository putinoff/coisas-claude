// Praça da Árvore das Fitas: chão de pedra portuguesa, coreto, bancos, lampiões,
// bandeirinhas saindo da árvore, presépio de barro e a capela com o relógio.
import * as THREE from 'three';
import { AREAS, IGREJA, CHAO, altura } from './mapa.js';
import { pedraPortuguesa, mostrador, letreiro } from './texturas.js';
import { material, lampada } from './materiais.js';
import { COR } from './paleta.js';
import { ArvoreDasFitas } from './arvore.js';
import { coreto, banco, capela, vaso } from './arquitetura.js';

function figuraBarro(k, x, y, z, cor, alt = 0.7, cabecaCor = 0x8a5a3b, chapeu = null) {
  // bonequinhos de barro estilizados (cone + cabeça), cores de terra
  k.geo(k.mats.liso, cor, new THREE.ConeGeometry(0.2, alt, 10), x, y + alt / 2, z);
  k.esfera(k.mats.liso, cabecaCor, 0.11, x, y + alt + 0.06, z, 1, 1.1, 1, 10);
  if (chapeu) k.geo(k.mats.liso, chapeu, new THREE.CylinderGeometry(0.06, 0.2, 0.1, 12), x, y + alt + 0.16, z);
}

export function construirPraca(ctx) {
  const { cena, k, col, luzes, veg, inter } = ctx;
  const R = AREAS.praca.r - 3;

  // chão de pedra portuguesa em ondas
  const tex = pedraPortuguesa().clone();
  tex.needsUpdate = true;
  tex.repeat.set(10, 10);
  const piso = new THREE.Mesh(new THREE.CircleGeometry(R, 72), material({ map: tex, roughness: 0.92, borda: 0.2 }));
  piso.rotation.x = -Math.PI / 2;
  piso.position.y = CHAO + 0.03;
  piso.receiveShadow = true;
  cena.add(piso);
  // meio-fio
  const meio = new THREE.Mesh(new THREE.TorusGeometry(R, 0.14, 6, 96), material({ color: 0xcfc6b4, roughness: 0.9 }));
  meio.rotation.x = Math.PI / 2;
  meio.position.y = CHAO + 0.03;
  meio.receiveShadow = true;
  cena.add(meio);

  // árvore
  const arvore = new ArvoreDasFitas(cena, col, 0, 0);
  ctx.arvore = arvore;

  // capela + relógio + sino
  const cap = capela(k, col, cena, IGREJA);
  const rel = new THREE.Group();
  rel.position.set(cap.relogio.x, cap.relogio.y, cap.relogio.z);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.MeshStandardMaterial({ map: mostrador(), roughness: 0.6, emissive: 0x332a18, emissiveIntensity: 0.4 }));
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.08, 8, 32), material({ color: COR.ouro, roughness: 0.4, metalness: 0.5 }));
  const mPonteiro = material({ color: 0x1d1b22, roughness: 0.5 });
  const pH = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.03), mPonteiro); pH.geometry.translate(0, 0.22, 0);
  const pM = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.78, 0.03), mPonteiro); pM.geometry.translate(0, 0.35, 0);
  pH.position.z = pM.position.z = 0.03;
  rel.add(face, aro, pH, pM);
  cena.add(rel);
  ctx.relogio = { pH, pM };
  const sino = new THREE.Group();
  sino.position.set(cap.sino.x, cap.sino.y, cap.sino.z);
  const corpoSino = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.6, 0.9, 16, 1, true), material({ color: 0xb08a3e, roughness: 0.35, metalness: 0.7, side: THREE.DoubleSide }));
  corpoSino.position.y = -0.5;
  const topoSino = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), corpoSino.material);
  topoSino.position.y = -0.05;
  sino.add(corpoSino, topoSino);
  cena.add(sino);
  ctx.sino = sino;
  // corda do sino
  const ty = altura(cap.corda.x, cap.corda.z);
  const corda = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 5), material({ color: 0xc9a46a }));
  corda.position.set(cap.corda.x, ty + 1.6, cap.corda.z - 0.5);
  cena.add(corda);
  inter.adicionar({
    x: cap.corda.x, y: ty, z: cap.corda.z, raio: 2.2, rotulo: 'Tocar o sino', alturaDica: 2.4,
    acao: (p) => ctx.jogo.tocarSino(p),
  });
  inter.adicionar({
    x: cap.porta.x, y: cap.porta.y, z: cap.porta.z, raio: 2.0, rotulo: 'Bater na porta da capela', alturaDica: 3.0,
    acao: (p) => ctx.jogo.baterPorta(p, ['Capela fechada', 'A porta está trancada. Um bilhete diz: "Abrimos na Missa do Galo. Enquanto isso, toquem o sino à direita."'], cap.porta),
  });

  // presépio de barro (inspirado nas figuras do Alto do Moura)
  const px = -5.5, pz = IGREJA.z + 9.8, py = altura(px, pz);
  k.em(px, py, pz, 0.35, () => {
    k.caixa(k.mats.madeira, COR.madeiraClara, 3.2, 0.2, 2.0, 0, 0, 0);
    for (const [lx, lz] of [[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]]) k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.06, 0.07, 1.9, lx, 0.2, lz, 6);
    k.piramide(k.mats.palha, 0xffffff, 2.4, 0.8, 0, 2.05, 0, 4);
    k.caixa(k.mats.palha, 0xe6c47a, 0.9, 0.3, 0.45, 0, 0.2, 0); // manjedoura
    k.esfera(k.mats.liso, 0xf3ead8, 0.14, 0, 0.55, 0, 1.4, 0.7, 1, 8);
    figuraBarro(k, -0.75, 0.2, -0.1, 0x2f5a8f, 0.75, 0x8a5a3b);
    figuraBarro(k, 0.75, 0.2, -0.1, 0x8a5a3b, 0.85, 0x6a4028, 0xc9a259);
    // boizinho e jumento
    k.esfera(k.mats.liso, 0xd8cfc0, 0.25, -1.0, 0.45, -0.6, 1.5, 0.8, 0.8, 8);
    k.esfera(k.mats.liso, 0xd8cfc0, 0.13, -0.6, 0.55, -0.6, 1, 1, 1, 8);
    k.esfera(k.mats.liso, 0x7a6a5a, 0.22, 1.0, 0.45, -0.6, 1.5, 0.8, 0.8, 8);
    k.esfera(k.mats.liso, 0x7a6a5a, 0.12, 0.62, 0.58, -0.6, 1, 1.1, 1, 8);
  });
  const estrelaPres = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), lampada(0xffe0a0, 4));
  estrelaPres.position.set(px, py + 3.1, pz);
  cena.add(estrelaPres);
  luzes.poca(px, pz + 0.6, 2.2);
  inter.adicionar({
    x: px, y: py, z: pz + 1.2, raio: 2.6, rotulo: 'Olhar o presépio', alturaDica: 2.2,
    acao: (p) => ctx.jogo.dialogo('Presépio de barro', 'Figurinhas modeladas à mão, do jeitinho das feiras de Caruaru. O boi e o jumento esquentam o menino; a estrela é de vidro reciclado de garrafa. Tem até um pequeno cajueiro de barro escondido atrás.', p),
  });

  // coreto
  const cx = -11, cz = -8;
  const cor = coreto(k, col, luzes, { x: cx, z: cz });
  inter.adicionar({
    x: cx, y: altura(cx, cz), z: cz + 4.9, raio: 2.4, rotulo: 'Dançar no coreto', alturaDica: 2.0,
    acao: () => ctx.jogo.dancarCoreto({ x: cx, z: cz, piso: cor.piso }),
  });

  // bancos virados para a árvore (evitando as saídas de caminho)
  ctx.bancos = [];
  const saidas = [0, Math.PI / 2, -Math.PI / 2, Math.atan2(-15, 13), Math.PI, Math.atan2(-14, -14), Math.atan2(cz, cx)];
  const longe = (a) => saidas.every((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) > 0.42);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    if (!longe(a)) continue;
    const r = 9.2;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
    const rot = Math.atan2(-bx, -bz); // frente para a árvore
    const especial = ctx.bancos.length === 1;
    const b = banco(k, col, bx, bz, rot, especial ? COR.vermelhoNatal : COR.madeira, especial ? 'azulejo' : 'madeira');
    b.especial = especial;
    ctx.bancos.push(b);
    inter.adicionar({
      x: bx + Math.sin(rot) * 0.8, y: b.y, z: bz + Math.cos(rot) * 0.8, raio: 1.8,
      rotulo: especial ? 'Sentar juntos no banco de vocês' : 'Sentar juntos', alturaDica: 1.3,
      acao: (p) => ctx.jogo.sentarJuntos(b, especial),
    });
    if (especial) {
      // coraçãozinho entalhado no encosto + plaquinha
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 16), material({ color: COR.ouro, metalness: 0.5, roughness: 0.3 }));
      c.position.set(bx - Math.sin(rot) * 0.27, b.y + 0.62, bz - Math.cos(rot) * 0.27);
      c.rotation.y = rot;
      cena.add(c);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.18), new THREE.MeshStandardMaterial({ map: letreiro('Lucas & Mariana', { largura: 512, altura: 128, fundo: '#7a2a24', tinta: '#f3ead8', borda: '#d9a441' }) }));
      pl.position.set(bx - Math.sin(rot) * 0.22, b.y + 0.32, bz - Math.cos(rot) * 0.22);
      pl.rotation.y = rot;
      cena.add(pl);
    }
  }

  // lampiões em volta + varais de luz e bandeirinhas saindo da árvore
  const postes = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    if (!longe(a) && i % 2) continue;
    const r = R - 1.2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - cx, z - cz) < 5) continue;
    luzes.poste(k, x, z);
    col.circulo(x, z, 0.2);
    postes.push(new THREE.Vector3(x, altura(x, z) + 3.6, z));
  }
  const topo = new THREE.Vector3(0, arvore.y0 + 10.5, 0);
  postes.forEach((p, i) => {
    const dir = p.clone().sub(topo).setY(0).normalize();
    const saida = topo.clone().addScaledVector(dir, 1.6);
    if (i % 2) luzes.bandeirinhas(saida, p, { queda: 1.4 });
    else luzes.varal(saida, p, { queda: 1.2, espaco: 0.45 });
    const prox = postes[(i + 1) % postes.length];
    luzes.varal(p, prox, { queda: 0.7, espaco: 0.5 });
  });

  // canteiros floridos e coqueiros na borda
  for (const a of [0.75, 2.4, 3.9, 5.5]) {
    const x = Math.cos(a) * 13.2, z = Math.sin(a) * 13.2;
    if (Math.hypot(x - cx, z - cz) < 6) continue;
    const y = altura(x, z);
    k.cilindro(k.mats.liso, COR.pedraClara, 1.5, 1.6, 0.4, x, y, z, 16);
    for (let i = 0; i < 6; i++) {
      const aa = (i / 6) * Math.PI * 2;
      veg.planta(i % 2 ? 'hibisco' : 'bromeliaV', x + Math.cos(aa) * 0.8, z + Math.sin(aa) * 0.8, 0.6, y + 0.4);
    }
    veg.planta('buganvilia', x, z, 0.8, y + 0.4);
    col.circulo(x, z, 1.6, { topo: y + 0.45 });
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.1;
    if (!longe(a)) continue;
    const r = AREAS.praca.r + 1.5;
    veg.coqueiro(Math.cos(a) * r, Math.sin(a) * r, col, 0.9 + (i % 3) * 0.08);
  }
  // vasos na escadaria da capela
  for (const l of [-1, 1]) vaso(k, l * 2.6, IGREJA.z + 8.6, altura(l * 2.6, IGREJA.z + 8.6));

  // placa da praça
  return { arvore, coreto: { x: cx, z: cz, piso: cor.piso } };
}
