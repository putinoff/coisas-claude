// Mar e lagoa: shader próprio com profundidade lida do terreno (espuma na beira,
// areia aparecendo no raso, brilho do sol/lua nas ondas).
import * as THREE from 'three';
import { GRADE, altura, LAGOA } from './mapa.js';
import { UNI } from './materiais.js';

let texAltura = null;
function texturaAlturas() {
  if (texAltura) return texAltura;
  const n = 256;
  const dados = new Uint8Array(n * n * 4);
  const tam = GRADE.max - GRADE.min;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = GRADE.min + (i / (n - 1)) * tam, z = GRADE.min + (j / (n - 1)) * tam;
    const h = altura(x, z);
    const v = Math.max(0, Math.min(255, Math.round(((h + 6) / 22) * 255)));
    const k = (j * n + i) * 4;
    dados[k] = v; dados[k + 1] = v; dados[k + 2] = v; dados[k + 3] = 255;
  }
  texAltura = new THREE.DataTexture(dados, n, n, THREE.RGBAFormat);
  texAltura.magFilter = THREE.LinearFilter;
  texAltura.minFilter = THREE.LinearFilter;
  texAltura.needsUpdate = true;
  return texAltura;
}

const vert = /* glsl */`
  uniform float uTempo; uniform float uOnda;
  varying vec3 vMundo; varying vec3 vNormal2;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    vec4 w = modelMatrix * vec4(p, 1.0);
    float o1 = sin(w.x * 0.18 + uTempo * 1.1) * 0.5 + sin(w.z * 0.23 - uTempo * 0.9) * 0.5;
    float o2 = sin((w.x + w.z) * 0.41 + uTempo * 1.7);
    w.y += (o1 * 0.10 + o2 * 0.04) * uOnda;
    vMundo = w.xyz;
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const frag = /* glsl */`
  uniform float uTempo; uniform float uNivel; uniform float uOnda;
  uniform sampler2D uAlturas; uniform vec2 uGrade;
  uniform vec3 uRaso; uniform vec3 uFundo; uniform vec3 uCeuZen; uniform vec3 uCeuHor;
  uniform vec3 uSolDir; uniform vec3 uSolCor; uniform float uNoite; uniform float uEspuma;
  varying vec3 vMundo;
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec2 uv = (vMundo.xz - uGrade.x) / (uGrade.y - uGrade.x);
    float h = texture2D(uAlturas, uv).r * 22.0 - 6.0;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) h = -12.0;
    float prof = uNivel - h;
    if (prof < -0.05) discard;

    // normal das ondas (derivadas de senos)
    vec2 p = vMundo.xz;
    float t = uTempo;
    vec2 g = vec2(0.0);
    g += vec2(cos(p.x * 0.18 + t * 1.1) * 0.18, 0.0) * 0.5;
    g += vec2(0.0, cos(p.y * 0.23 - t * 0.9) * 0.23) * 0.5;
    g += vec2(cos((p.x + p.y) * 0.41 + t * 1.7) * 0.41) * 0.4;
    g += (vec2(ruido(p * 0.9 + t * 0.6), ruido(p * 0.9 - t * 0.5 + 9.0)) - 0.5) * 0.9;
    vec3 n = normalize(vec3(-g.x * 0.12 * uOnda, 1.0, -g.y * 0.12 * uOnda));

    vec3 v = normalize(cameraPosition - vMundo);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
    float k = smoothstep(0.0, 5.5, prof);
    vec3 agua = mix(uRaso, uFundo, k);
    // escurece à noite, mas mantém um azul de lua
    agua *= mix(1.0, 0.28, uNoite);
    vec3 refl = mix(uCeuHor, uCeuZen, 0.35);
    vec3 cor = mix(agua, refl, clamp(fres * 0.85 + 0.08, 0.0, 0.9));
    // brilho do sol / lua
    vec3 hv = normalize(uSolDir + v);
    float esp = pow(max(dot(n, hv), 0.0), 220.0);
    cor += uSolCor * esp * mix(2.2, 0.9, uNoite);
    // cintilância no raso
    float caust = ruido(p * 1.6 + vec2(t * 0.4, -t * 0.3)) * ruido(p * 2.3 - vec2(t * 0.35, t * 0.2));
    cor += vec3(1.0, 0.98, 0.9) * smoothstep(0.35, 0.6, caust) * (1.0 - k) * 0.18 * (1.0 - uNoite * 0.7);
    // espuma na beira, em faixas que avançam
    float faixa = sin(prof * 9.0 - t * 1.6 + ruido(p * 0.7) * 3.0);
    float espuma = smoothstep(0.55, 0.0, prof) * (0.55 + 0.45 * smoothstep(0.2, 0.9, faixa));
    espuma += smoothstep(1.4, 1.0, prof) * smoothstep(0.92, 0.99, faixa) * 0.6;
    espuma *= smoothstep(0.25, 0.6, ruido(p * 2.5 + t * 0.3)) * 0.5 + 0.5;
    cor = mix(cor, vec3(0.97, 0.98, 0.96) * mix(1.0, 0.45, uNoite), clamp(espuma * uEspuma, 0.0, 1.0));
    float alfa = mix(0.55, 0.96, smoothstep(0.0, 1.8, prof));
    alfa = max(alfa, espuma * uEspuma);
    alfa *= smoothstep(-0.05, 0.06, prof);
    gl_FragColor = vec4(cor, alfa);
    #include <fog_fragment>
  }`;

function criarMaterial({ nivel, raso, fundo, onda = 1, espuma = 1 }) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uNivel: { value: nivel }, uOnda: { value: onda }, uEspuma: { value: espuma },
        uAlturas: { value: null }, uGrade: { value: new THREE.Vector2(GRADE.min, GRADE.max) },
        uRaso: { value: new THREE.Color(raso) }, uFundo: { value: new THREE.Color(fundo) },
        uCeuZen: { value: new THREE.Color() }, uCeuHor: { value: new THREE.Color() },
        uSolDir: { value: new THREE.Vector3(0, 1, 0) }, uSolCor: { value: new THREE.Color() }, uNoite: { value: 0 },
      },
    ]),
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
}

export class Agua {
  constructor(cena) {
    const tex = texturaAlturas();
    this.mar = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 220, 220).rotateX(-Math.PI / 2), criarMaterial({ nivel: 0, raso: '#5cc9bb', fundo: '#1d5f86' }));
    this.mar.material.uniforms.uAlturas.value = tex;
    this.mar.material.uniforms.uTempo = UNI.uTempo;
    this.mar.renderOrder = 2;
    cena.add(this.mar);

    const lag = new THREE.Mesh(new THREE.CircleGeometry(LAGOA.r + 4, 48).rotateX(-Math.PI / 2), criarMaterial({ nivel: LAGOA.nivel, raso: '#7cbf9a', fundo: '#245c55', onda: 0.25, espuma: 0.35 }));
    lag.position.set(LAGOA.x, LAGOA.nivel, LAGOA.z);
    lag.material.uniforms.uAlturas.value = tex;
    lag.material.uniforms.uTempo = UNI.uTempo;
    lag.renderOrder = 2;
    cena.add(lag);
    this.lagoa = lag;
    this.mats = [this.mar.material, lag.material];
  }

  atualizar(amb, solDir) {
    for (const m of this.mats) {
      const u = m.uniforms;
      u.uCeuZen.value.copy(amb.amostra.zen);
      u.uCeuHor.value.copy(amb.amostra.hor);
      u.uSolCor.value.copy(amb.sol.color).multiplyScalar(Math.min(1.4, amb.sol.intensity * 0.6 + 0.2));
      u.uSolDir.value.copy(solDir);
      u.uNoite.value = amb.noite;
    }
  }
}
