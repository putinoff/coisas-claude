// Funde as malhas-filhas de cada grupo que usam o mesmo material (menos chamadas de desenho).
// Peças marcadas com userData.manter (animadas ou referenciadas no código) ficam separadas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function preparar(g, comCor) {
  let n = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
  if (!n.attributes.normal) n.computeVertexNormals();
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  if (comCor && !n.attributes.color) {
    const c = new Float32Array(n.attributes.position.count * 3).fill(1);
    n.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  if (!comCor && n.attributes.color) n.deleteAttribute('color');
  n.morphAttributes = {};
  return n;
}

export function fundirFilhos(raiz) {
  raiz.updateMatrixWorld(true);
  const visitar = (obj) => {
    for (const f of [...obj.children]) if (f.children.length) visitar(f);
    const grupos = new Map();
    for (const f of obj.children) {
      if (!f.isMesh || f.isInstancedMesh || f.children.length || f.userData.manter || !f.visible) continue;
      if (Array.isArray(f.material)) continue;
      const k = f.material.uuid + (f.castShadow ? 's' : 'n');
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(f);
    }
    for (const lista of grupos.values()) {
      if (lista.length < 2) continue;
      const mat = lista[0].material;
      const comCor = !!mat.vertexColors;
      const geos = lista.map((m) => {
        m.updateMatrix();
        const g = preparar(m.geometry, comCor);
        g.applyMatrix4(m.matrix);
        return g;
      });
      const geo = mergeGeometries(geos);
      if (!geo) continue;
      const nova = new THREE.Mesh(geo, mat);
      nova.castShadow = lista[0].castShadow;
      nova.receiveShadow = lista[0].receiveShadow;
      for (const m of lista) obj.remove(m);
      obj.add(nova);
    }
  };
  visitar(raiz);
}
