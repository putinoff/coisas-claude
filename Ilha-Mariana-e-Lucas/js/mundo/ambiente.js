// Céu, sol, lua, estrelas, nuvens e o ciclo das horas.
// A iluminação é a alma da direção de arte: cada hora tem sua própria paleta.
import * as THREE from 'three';
import { UNI, atualizarLampadas } from './materiais.js';
import { criarAleatorio, clamp } from '../nucleo/util.js';
import { fundirFilhos } from '../nucleo/fundir.js';

const C = (h) => new THREE.Color(h);
// paleta por hora: zênite, horizonte, luz, intensidade, céu/chão do hemisfério, intensidade hemi, noite(0..1), contorno
const CHAVES = [
  { h: 0.0,  zen: '#0a1230', hor: '#27375f', luz: '#9fb4e6', li: 0.55, hc: '#41558a', hg: '#1c1a28', hi: 0.55, noite: 1.0, borda: '#7f9cff' },
  { h: 4.8,  zen: '#131c3e', hor: '#4a4a74', luz: '#9fb4e6', li: 0.45, hc: '#44507a', hg: '#201c2a', hi: 0.5,  noite: 0.95, borda: '#8f9cff' },
  { h: 6.0,  zen: '#47639e', hor: '#f0b090', luz: '#ffc090', li: 1.2,  hc: '#aab4d0', hg: '#6a5848', hi: 0.85, noite: 0.35, borda: '#ffb090' },
  { h: 7.5,  zen: '#4f8ccc', hor: '#d6e6ee', luz: '#ffefd8', li: 2.6,  hc: '#cfe2f4', hg: '#9a8460', hi: 1.25, noite: 0.0, borda: '#fff0d0' },
  { h: 12.0, zen: '#3d82d0', hor: '#d8eaf2', luz: '#fff5e6', li: 2.9,  hc: '#d2e6f6', hg: '#9a8460', hi: 1.3,  noite: 0.0, borda: '#fff4e0' },
  { h: 15.5, zen: '#4a84c6', hor: '#ecdcbc', luz: '#ffe6b8', li: 2.7,  hc: '#d0dcea', hg: '#9a7c54', hi: 1.2,  noite: 0.0, borda: '#ffe6b8' },
  { h: 17.2, zen: '#5a76ac', hor: '#ffc88c', luz: '#ffc07a', li: 2.4,  hc: '#cfc4d0', hg: '#8a6a4c', hi: 1.0,  noite: 0.0, borda: '#ffb878' },
  { h: 18.2, zen: '#3e4e8a', hor: '#f79a72', luz: '#ff9a68', li: 1.5,  hc: '#a898b8', hg: '#5e4a48', hi: 0.85, noite: 0.2, borda: '#ff9a70' },
  { h: 19.0, zen: '#1f2b5c', hor: '#a26a86', luz: '#c58aa6', li: 0.6,  hc: '#6e6c9c', hg: '#3a2a34', hi: 0.6,  noite: 0.7, borda: '#d99ac0' },
  { h: 20.3, zen: '#0c1636', hor: '#2c3c69', luz: '#9fb4e6', li: 0.55, hc: '#41558a', hg: '#1c1a28', hi: 0.55, noite: 1.0, borda: '#7f9cff' },
  { h: 24.0, zen: '#0a1230', hor: '#27375f', luz: '#9fb4e6', li: 0.55, hc: '#41558a', hg: '#1c1a28', hi: 0.55, noite: 1.0, borda: '#7f9cff' },
].map((k) => ({ ...k, zen: C(k.zen), hor: C(k.hor), luz: C(k.luz), hc: C(k.hc), hg: C(k.hg), borda: C(k.borda) }));

function amostrar(hora) {
  let a = CHAVES[0], b = CHAVES[CHAVES.length - 1];
  for (let i = 0; i < CHAVES.length - 1; i++) {
    if (hora >= CHAVES[i].h && hora <= CHAVES[i + 1].h) { a = CHAVES[i]; b = CHAVES[i + 1]; break; }
  }
  const t = (hora - a.h) / Math.max(0.0001, b.h - a.h);
  const s = t * t * (3 - 2 * t);
  const mix = (x, y) => x + (y - x) * s;
  return {
    zen: a.zen.clone().lerp(b.zen, s), hor: a.hor.clone().lerp(b.hor, s), luz: a.luz.clone().lerp(b.luz, s),
    hc: a.hc.clone().lerp(b.hc, s), hg: a.hg.clone().lerp(b.hg, s), borda: a.borda.clone().lerp(b.borda, s),
    li: mix(a.li, b.li), hi: mix(a.hi, b.hi), noite: mix(a.noite, b.noite),
  };
}

export function direcaoSol(hora) {
  const a = ((hora - 6) / 12) * Math.PI;
  const x = Math.cos(a);
  const z = Math.sin(a) * 0.3 + (1 - Math.cos(a)) * 0.27;
  const y = Math.sin(a) * 0.95;
  return new THREE.Vector3(x, y, z).normalize();
}
const DIR_LUA = new THREE.Vector3(0.55, 0.62, 0.62).normalize();

const ceuVert = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * p;
    gl_Position.z = gl_Position.w; // sempre no fundo
  }`;
const ceuFrag = /* glsl */`
  uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSolDir; uniform vec3 uSolCor;
  uniform vec3 uLuaDir; uniform float uNoite; uniform float uTempo;
  varying vec3 vDir;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    float t = pow(clamp(y, 0.0, 1.0), 0.55);
    vec3 cor = mix(uHor, uZen, t);
    // faixa quente perto do horizonte do lado do sol
    float lado = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSolDir.x, 0.0, uSolDir.z))), 0.0);
    cor += uSolCor * pow(lado, 4.0) * pow(1.0 - clamp(y, 0.0, 1.0), 6.0) * 0.35 * (1.0 - uNoite);
    // abaixo do horizonte: névoa do mar
    cor = mix(cor, uHor * 0.92, smoothstep(0.0, -0.08, y));
    // sol
    float s = max(dot(d, uSolDir), 0.0);
    cor += uSolCor * (pow(s, 900.0) * 6.0 + pow(s, 30.0) * 0.25) * (1.0 - uNoite * 0.9);
    // estrelas
    if (uNoite > 0.01 && y > 0.0) {
      vec3 c = floor(d * 220.0);
      float h = hash(c);
      float pisca = 0.6 + 0.4 * sin(uTempo * (1.5 + h * 4.0) + h * 40.0);
      float est = step(0.9965, h) * pisca;
      vec3 f = fract(d * 220.0) - 0.5;
      est *= smoothstep(0.5, 0.0, length(f));
      // via láctea discreta
      float faixa = exp(-pow(dot(d, normalize(vec3(0.4, 0.2, -0.9))) * 4.0, 2.0));
      float poeira = hash(floor(d * 90.0)) * faixa;
      cor += (vec3(1.0, 0.95, 0.85) * est * 1.6 + vec3(0.55, 0.6, 0.9) * poeira * 0.08) * uNoite * smoothstep(0.0, 0.15, y);
    }
    // lua
    float l = dot(d, uLuaDir);
    float disco = smoothstep(0.99955, 0.99975, l);
    cor = mix(cor, vec3(1.0, 0.97, 0.88) * 1.6, disco * uNoite);
    cor += vec3(0.6, 0.7, 1.0) * pow(max(l, 0.0), 60.0) * 0.18 * uNoite;
    gl_FragColor = vec4(cor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Ambiente {
  constructor(cena) {
    this.cena = cena;
    this.hora = 17.0;
    this.velocidade = 1 / 40; // horas por segundo real
    this.pausado = false;
    this.noite = 0;
    this.amostra = amostrar(this.hora);

    const uni = {
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
      uSolDir: { value: new THREE.Vector3() }, uSolCor: { value: new THREE.Color() },
      uLuaDir: { value: DIR_LUA }, uNoite: { value: 0 }, uTempo: UNI.uTempo,
    };
    this.uCeu = uni;
    this.ceu = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 24),
      new THREE.ShaderMaterial({ uniforms: uni, vertexShader: ceuVert, fragmentShader: ceuFrag, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    this.ceu.renderOrder = -10;
    this.ceu.frustumCulled = false;
    cena.add(this.ceu);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    cena.add(this.hemi);
    this.sol = new THREE.DirectionalLight(0xffffff, 2);
    this.sol.castShadow = true;
    const sc = this.sol.shadow.camera;
    sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 220;
    this.sol.shadow.mapSize.set(2048, 2048);
    this.sol.shadow.bias = -0.0004;
    this.sol.shadow.normalBias = 0.04;
    this.sol.shadow.radius = 3; // borda da sombra mais suave com PCFShadowMap
    cena.add(this.sol, this.sol.target);

    cena.fog = new THREE.Fog(0xffffff, 90, 480);
    this.criarNuvens();
  }

  criarNuvens() {
    const r = criarAleatorio(91);
    this.nuvens = new THREE.Group();
    this.matNuvem = new THREE.MeshLambertMaterial({ color: 0xffffff, fog: false, emissive: 0x000000 });
    const geo = new THREE.IcosahedronGeometry(1, 2);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const n = 4 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(geo, this.matNuvem);
        const s = 7 + r() * 9;
        m.scale.set(s * 1.4, s * 0.62, s);
        m.position.set((k - n / 2) * 9 + r() * 4, r() * 4, r() * 8 - 4);
        g.add(m);
      }
      const ang = r() * Math.PI * 2, raio = 260 + r() * 220;
      g.position.set(Math.cos(ang) * raio, 70 + r() * 60, Math.sin(ang) * raio);
      g.userData.vel = 1.2 + r() * 1.5;
      g.lookAt(0, g.position.y, 0);
      fundirFilhos(g);
      g.traverse((o) => { o.castShadow = false; });
      this.nuvens.add(g);
    }
    this.cena.add(this.nuvens);
  }

  definirHora(h) { this.hora = ((h % 24) + 24) % 24; }

  atualizar(dt, alvo, camera) {
    if (!this.pausado) {
      // virada de meia-noite só quando o relógio realmente cruza as 24h andando para a frente
      const nova = this.hora + Math.max(0, dt) * this.velocidade;
      this.hora = nova % 24;
      if (nova >= 24 && this.aoMeiaNoite) this.aoMeiaNoite();
    }
    const a = (this.amostra = amostrar(this.hora));
    this.noite = a.noite;
    const solDir = direcaoSol(this.hora);
    const solAlto = clamp((solDir.y + 0.02) / 0.12, 0, 1);

    this.uCeu.uZen.value.copy(a.zen);
    this.uCeu.uHor.value.copy(a.hor);
    this.uCeu.uSolDir.value.copy(solDir);
    this.uCeu.uSolCor.value.copy(a.luz);
    this.uCeu.uNoite.value = a.noite;
    this.ceu.position.copy(camera.position);

    this.cena.fog.color.copy(a.hor).lerp(a.zen, 0.15);
    this.hemi.color.copy(a.hc);
    this.hemi.groundColor.copy(a.hg);
    this.hemi.intensity = a.hi;
    this.sol.color.copy(a.luz);
    // sol de dia, lua de noite (troca quando o sol está abaixo do horizonte)
    const dir = solAlto > 0.001 ? solDir : DIR_LUA;
    this.sol.intensity = solAlto > 0.001 ? a.li * solAlto : a.li * (1 - solAlto);
    this.sol.position.copy(alvo).addScaledVector(dir, 120);
    this.sol.target.position.copy(alvo);

    UNI.uBordaCor.value.copy(a.borda);
    UNI.uBordaForca.value = 0.25 + a.noite * 0.25 + (1 - Math.abs(this.hora - 17.8) / 3 > 0 ? (1 - Math.abs(this.hora - 17.8) / 3) * 0.3 : 0);

    // nuvens: tingidas pela luz e pelo horizonte
    this.matNuvem.color.copy(a.luz).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(0.35 + a.li * 0.25);
    this.matNuvem.emissive.copy(a.hor).multiplyScalar(0.45);
    for (const n of this.nuvens.children) {
      const ang = Math.atan2(n.position.z, n.position.x) + dt * n.userData.vel * 0.002;
      const raio = Math.hypot(n.position.x, n.position.z);
      n.position.x = Math.cos(ang) * raio;
      n.position.z = Math.sin(ang) * raio;
    }
    atualizarLampadas(a.noite);
  }

  // horário legível
  get relogio() {
    const h = Math.floor(this.hora), m = Math.floor((this.hora - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  get periodo() {
    const h = this.hora;
    if (h >= 5 && h < 12) return 'manhã';
    if (h >= 12 && h < 17) return 'tarde';
    if (h >= 17 && h < 19.2) return 'pôr do sol';
    return 'noite';
  }
}
