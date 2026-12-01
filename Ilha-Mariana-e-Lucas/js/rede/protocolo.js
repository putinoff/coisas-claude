// Protocolo entre os dois jogadores: códigos de sala, validação de tudo o que chega e limites de taxa.
// Nada que vem da rede é usado sem passar por aqui: o outro lado pode estar desatualizado,
// com defeito ou ser alguém mal-intencionado que descobriu o código da sala.
import { OPCOES } from '../personagens/config.js';

export const VERSAO_PROTOCOLO = 1;
export const MAX_JOGADORES = 2;
export const PERSONAGENS = ['lucas', 'mariana'];

// ---------- códigos de sala ----------
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O, 1/I/L
export function novoCodigo() {
  const v = new Uint32Array(8);
  crypto.getRandomValues(v);
  return [...v].map((n) => ALFABETO[n % ALFABETO.length]).join('');
}
export function normalizarCodigo(txt) {
  // aceita o link inteiro (…#sala=ABCD-EFGH) ou só o código, com ou sem hífen/espaços
  const m = String(txt || '').match(/sala=([A-Za-z0-9-]+)/);
  const c = (m ? m[1] : String(txt || '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 8 || [...c].some((ch) => !ALFABETO.includes(ch))) return null;
  return c;
}
export const formatarCodigo = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;
export function novoId() {
  const v = new Uint8Array(9);
  crypto.getRandomValues(v);
  return [...v].map((n) => n.toString(36).padStart(2, '0')).join('').slice(0, 14);
}

// ---------- validadores ----------
const ok = (x) => x !== undefined;
export const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined);
export const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);
export const txt = (v, max, re) => (typeof v === 'string' && v.length <= max && (!re || re.test(v)) ? v : undefined);
export const um = (v, lista) => (lista.includes(v) ? v : undefined);
export const bool = (v) => (typeof v === 'boolean' ? v : undefined);
const ID = /^[a-z0-9]{6,20}$/;
const COR = /^#[0-9a-f]{6}$/i;
const vec3 = (v, lim = 400) => (Array.isArray(v) && v.length === 3 && v.every((c) => num(c, -lim, lim) !== undefined) ? v : undefined);

// estados de animação que o outro lado pode pedir (os mesmos geradores de poses.js)
export const ESTADOS = ['parado', 'sentado', 'acenar', 'comemorar', 'dancar', 'abracar', 'interagir', 'tocarBola', 'poseFoto', 'olharCeu', 'coreografia'];

// aparência: só campos que o Ateliê edita, com valores conhecidos
const ESTILOS = OPCOES.cabeloEstilo.map((x) => x[0]), ROSTOS = OPCOES.rosto.map((x) => x[0]), BARBAS = OPCOES.barba.map((x) => x[0]);
export const CAMPOS_APARENCIA = ['pele', 'cabeloEstilo', 'cabeloCor', 'olhos', 'rosto', 'barba', 'roupaCor', 'oculos', 'bone', 'gorro'];
export function validarAparencia(a) {
  if (!a || typeof a !== 'object') return null;
  const r = {};
  const cor = (k) => { const v = txt(a[k], 7, COR); if (ok(v)) r[k] = v.toLowerCase(); };
  cor('pele'); cor('cabeloCor'); cor('olhos'); cor('roupaCor');
  if (ok(um(a.cabeloEstilo, ESTILOS))) r.cabeloEstilo = a.cabeloEstilo;
  if (ok(um(a.rosto, ROSTOS))) r.rosto = a.rosto;
  if (ok(um(a.barba, BARBAS))) r.barba = a.barba;
  for (const k of ['oculos', 'bone', 'gorro']) if (ok(bool(a[k]))) r[k] = a[k];
  if (r.bone && r.gorro) r.gorro = false;
  return r;
}
export function extrairAparencia(cfg) {
  const r = {};
  for (const k of CAMPOS_APARENCIA) if (cfg[k] !== undefined) r[k] = cfg[k];
  return r;
}

// estado do personagem (snapshot)
export function validarRetrato(m) {
  if (!m || typeof m !== 'object') return null;
  const r = {
    i: int(m.i, 0, 2 ** 31), t: num(m.t, 0, 1e15), p: vec3(m.p), r: num(m.r, -1e4, 1e4), v: num(m.v, 0, 20),
    e: um(m.e, ESTADOS), ar: bool(m.ar) ?? false, tp: int(m.tp, 0, 1e6) ?? 0, oc: um(m.oc ?? null, [null, 'sentado', 'coreto', 'luneta', 'mirante', 'minigame']),
  };
  if (!ok(r.i) || !ok(r.t) || !r.p || !ok(r.r) || !ok(r.e)) return null;
  r.v = r.v ?? 0;
  // aux da animação (subconjunto conhecido)
  const a = m.a && typeof m.a === 'object' ? m.a : {};
  r.a = {
    par: bool(a.par) ?? false,
    tipoToque: um(a.tipoToque, ['pe', 'joelho', 'cabeca']) ?? 'pe',
    poseFoto: int(a.poseFoto, 0, 3) ?? 0,
    encostar: num(a.encostar, -1, 1) ?? 0,
    abracadoLado: num(a.abracadoLado, -1, 1) ?? 0,
    olhosFechados: bool(a.olhosFechados) ?? false,
    olharPara: Array.isArray(a.olharPara) && a.olharPara.length === 2 && a.olharPara.every((c) => ok(num(c, -2, 2))) ? a.olharPara : null,
  };
  return r;
}

// ---------- limites de taxa (balde de fichas por tipo de mensagem e por remetente) ----------
export const TAXAS = {
  //        fichas/s  rajada
  s:      [25, 40],    // retratos de movimento (o normal é 10/s)
  ping:   [6, 10],
  pong:   [6, 10],
  ola:    [2, 6],
  ap:     [2, 6],
  mus:    [6, 12],
  mapa:   [1, 3],
  mg:     [30, 45],
  convite: [2, 5],
  resposta: [3, 6],
  troca:  [2, 5],
  mundo:  [3, 6],
  caca:   [3, 8],
  arvore: [6, 12],
  tchau:  [1, 3],
};
export class Limitador {
  constructor() { this.baldes = new Map(); this.bloqueios = 0; }
  permitir(tipo, agora = performance.now()) {
    const taxa = TAXAS[tipo];
    if (!taxa) return false;
    let b = this.baldes.get(tipo);
    if (!b) { b = { f: taxa[1], t: agora }; this.baldes.set(tipo, b); }
    b.f = Math.min(taxa[1], b.f + ((agora - b.t) / 1000) * taxa[0]);
    b.t = agora;
    if (b.f < 1) { this.bloqueios++; return false; }
    b.f -= 1;
    return true;
  }
}

// tamanho máximo aceito por mensagem (o mapa de batidas é o maior: alguns KB)
export const TAMANHO_MAX = { mapa: 60000, arvore: 4000, padrao: 2000 };
export function tamanhoOk(tipo, payload) {
  try { return JSON.stringify(payload).length <= (TAMANHO_MAX[tipo] || TAMANHO_MAX.padrao); } catch { return false; }
}

export { ID as RE_ID };
