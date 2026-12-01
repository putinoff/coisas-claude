// Materiais compartilhados com dois toques de shader:
//  - luz de contorno (rim) que muda com a hora do dia, como em filmes de animação;
//  - balanço de vento para folhagens e tecidos.
import * as THREE from 'three';

export const UNI = {
  uTempo: { value: 0 },
  uBordaCor: { value: new THREE.Color(0xffc890) },
  uBordaForca: { value: 0.35 },
  uVento: { value: 1 },
};

function injetarBorda(shader, forcaLocal) {
  shader.uniforms.uBordaCor = UNI.uBordaCor;
  shader.uniforms.uBordaForca = UNI.uBordaForca;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uBordaCor;\nuniform float uBordaForca;')
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float fr = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uBordaCor * pow(fr, 3.0) * uBordaForca * ${forcaLocal.toFixed(2)};
      }`
    );
}

function injetarVento(shader, forca, alturaRef) {
  shader.uniforms.uTempo = UNI.uTempo;
  shader.uniforms.uVento = UNI.uVento;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTempo;\nuniform float uVento;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 base = vec3(0.0);
        #ifdef USE_INSTANCING
          base = instanceMatrix[3].xyz;
        #endif
        base += modelMatrix[3].xyz;
        float fase = base.x * 0.37 + base.z * 0.29;
        float k = clamp(transformed.y / ${alturaRef.toFixed(2)}, 0.0, 1.5);
        k = k * k;
        float b = sin(uTempo * 1.7 + fase) * 0.6 + sin(uTempo * 3.1 + fase * 1.7) * 0.25;
        transformed.x += b * k * ${forca.toFixed(3)} * uVento;
        transformed.z += cos(uTempo * 1.3 + fase) * k * ${(forca * 0.6).toFixed(3)} * uVento;
      }`
    );
}

/**
 * Cria um MeshStandardMaterial com luz de contorno e (opcional) vento.
 */
export function material(opcoes = {}) {
  const { borda = 1, vento = 0, alturaVento = 3, ...resto } = opcoes;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...resto });
  const chave = `b${borda}v${vento}a${alturaVento}`;
  m.onBeforeCompile = (shader) => {
    if (borda > 0) injetarBorda(shader, borda);
    if (vento > 0) injetarVento(shader, vento, alturaVento);
  };
  m.customProgramCacheKey = () => chave;
  return m;
}

const cache = new Map();
// material simples por cor, reutilizado
export function cor(hex, extra = {}) {
  const k = hex + JSON.stringify(extra);
  if (!cache.has(k)) cache.set(k, material({ color: hex, ...extra }));
  return cache.get(k);
}

// lâmpadas: MeshBasic com cor que passa de 1 (para o bloom) quando é noite
export const lampadas = [];
export function lampada(hex, intensidadeNoite = 3.2) {
  const m = new THREE.MeshBasicMaterial({ color: hex, toneMapped: true });
  m.userData.base = new THREE.Color(hex);
  m.userData.noite = intensidadeNoite;
  lampadas.push(m);
  return m;
}
// material de lâmpada para InstancedMesh com cores por instância
export function lampadaInstancias(intensidadeNoite = 3.0) {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.userData.base = new THREE.Color(0xffffff);
  m.userData.noite = intensidadeNoite;
  m.userData.dia = 0.75;
  lampadas.push(m);
  return m;
}

export function atualizarLampadas(noite) {
  for (const m of lampadas) {
    const dia = m.userData.dia ?? 0.8;
    const k = dia + (m.userData.noite - dia) * noite;
    m.color.copy(m.userData.base).multiplyScalar(k);
  }
}
