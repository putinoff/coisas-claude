// Decodifica um arquivo de áudio em 22 kHz (pouca memória) e analisa o ritmo num worker.
import { analisar } from './analise.js';

let worker = null, seq = 0;
const pendentes = new Map();
function obterWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('./analise-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const p = pendentes.get(e.data.id); if (!p) return; pendentes.delete(e.data.id); e.data.erro ? p.erro(new Error(e.data.erro)) : p.ok(e.data.mapa); };
    worker.onerror = () => { for (const p of pendentes.values()) p.reserva(); pendentes.clear(); worker = false; };
  } catch { worker = false; }
  return worker;
}

export async function decodificar(arrayBuffer) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(1, 1, 22050);
  return await new Promise((ok, erro) => {
    const p = ctx.decodeAudioData(arrayBuffer, ok, erro);
    if (p && p.then) p.then(ok, erro);
  });
}

export async function analisarAudio(arrayBuffer, opcoes) {
  const buf = await decodificar(arrayBuffer);
  const canais = [];
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) canais.push(new Float32Array(buf.getChannelData(c)));
  const sr = buf.sampleRate;
  const w = obterWorker();
  if (!w) return analisar(canais, sr, opcoes);
  return new Promise((ok, erro) => {
    const id = ++seq;
    // se o worker falhar (navegador sem worker de módulo), analisa aqui mesmo
    pendentes.set(id, { ok, erro, reserva: () => { try { ok(analisar(canais, sr, opcoes)); } catch (e) { erro(e); } } });
    w.postMessage({ id, canais, sr, opcoes });
  });
}
