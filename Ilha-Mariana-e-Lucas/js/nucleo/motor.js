// Renderizador, câmera e pós-processamento (bloom suave + vinheta e grão de filme).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const Acabamento = {
  uniforms: { tDiffuse: { value: null }, uTempo: { value: 0 }, uVinheta: { value: 0.32 }, uQuente: { value: 0.0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTempo; uniform float uVinheta; uniform float uQuente;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTempo) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // leve curva de cor: sombras puxando para o anil, altas para o âmbar
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb += mix(vec3(-0.012,0.0,0.03), vec3(0.03,0.012,-0.02), smoothstep(0.2,0.8,l)) * (1.0 + uQuente);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.0, 0.85)));
      c.rgb *= mix(1.0 - uVinheta, 1.0, v);
      c.rgb += (hash(vUv * 1000.0) - 0.5) * 0.025;
      gl_FragColor = c;
    }`,
};

export class Motor {
  constructor(canvas) {
    this.canvas = canvas;
    const movel = matchMedia('(pointer: coarse)').matches;
    let salvo = null;
    try { salvo = localStorage.getItem('ilha-qualidade'); } catch { /* sem armazenamento */ }
    this.qualidade = salvo || (movel ? 'media' : 'alta');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap foi removido no r18x

    this.cena = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);

    // alvo com MSAA: sem isso o antialias do renderer não vale, porque a cena é desenhada no composer
    this.alvoMSAA = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, this.alvoMSAA);
    this.composer.addPass(new RenderPass(this.cena, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.4, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.acabamento = new ShaderPass(Acabamento);
    this.composer.addPass(this.acabamento);

    this.aplicarQualidade();
    addEventListener('resize', () => this.redimensionar());
    this.redimensionar();
  }

  aplicarQualidade(q = this.qualidade) {
    this.qualidade = q;
    try { localStorage.setItem('ilha-qualidade', q); } catch { /* ignora */ }
    const pr = { alta: Math.min(devicePixelRatio, 2), media: Math.min(devicePixelRatio, 1.5), baixa: 1 }[q];
    this.renderer.setPixelRatio(pr);
    this.bloom.enabled = q !== 'baixa';
    this.sombraTam = { alta: 2048, media: 1024, baixa: 512 }[q];
    // antialias: 4 amostras na alta, 2 na média, nenhuma na leve
    const amostras = { alta: 4, media: 2, baixa: 0 }[q];
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== amostras) { rt.samples = amostras; rt.dispose(); }
    }
    this.redimensionar();
    this.aoQualidade && this.aoQualidade(this);
  }

  redimensionar() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 62 : 50;
    this.camera.updateProjectionMatrix();
  }

  renderizar(t, noite) {
    this.bloom.strength = 0.1 + noite * 0.2;
    this.bloom.threshold = 0.98 - noite * 0.05;
    this.acabamento.uniforms.uTempo.value = t % 10;
    this.composer.render();
  }
}
