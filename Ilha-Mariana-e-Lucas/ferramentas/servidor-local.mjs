#!/usr/bin/env node
// Servidor local para testar o multiplayer sem o Supabase (Node 18+, sem dependências).
//  - serve os arquivos do jogo (como o "python -m http.server");
//  - em /realtime/v1/websocket imita o subconjunto do Supabase Realtime que o jogo usa
//    (protocolo Phoenix JSON 1.0.0: phx_join, broadcast, presence track/diff, heartbeat).
//
// Uso (na pasta Ilha-Mariana-e-Lucas):
//   node ferramentas/servidor-local.mjs [--porta 5510] [--latencia 0] [--variacao 0]
// Depois abra http://localhost:5510/?rede=local em dois navegadores (ou no celular, pelo IP do
// computador na mesma rede Wi-Fi: http://192.168.x.x:5510/?rede=local).
// --latencia/--variacao atrasam cada mensagem (ms) para simular redes lentas ou instáveis.
// Só para desenvolvimento: não tem autenticação nem limites, não exponha na internet.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]]] : acc), []));
const PORTA = Number(args.porta || 5510);
let LATENCIA = Number(args.latencia || 0), VARIACAO = Number(args.variacao || 0);
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };

// ---------------- WebSocket (RFC 6455, só o necessário) ----------------
function quadro(texto, opcode = 1) {
  const dados = Buffer.from(texto);
  const n = dados.length;
  const cab = n < 126 ? Buffer.from([0x80 | opcode, n]) : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | opcode; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
  return Buffer.concat([cab, dados]);
}

class Conexao {
  constructor(sock, ip) {
    this.sock = sock; this.ip = ip; this.buf = Buffer.alloc(0); this.partes = []; this.aberta = true;
    this.canais = new Map(); // topico -> { joinRef, chave, presenca }
    this.ultimaEntrega = 0;
    sock.on('data', (d) => { this.buf = Buffer.concat([this.buf, d]); this.ler(); });
    sock.on('close', () => this.fechou());
    sock.on('end', () => this.fechar());
    // como o servidor real: quem não manda nada (nem o batimento de 25 s) por 60 s é desligado
    this.ultimoSinal = Date.now();
    sock.on('error', () => this.fechou());
  }
  ler() {
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, mascara = b[1] & 0x80;
      let n = b[1] & 0x7f, i = 2;
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); i = 4; } else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); i = 10; }
      const m = mascara ? b.subarray(i, i + 4) : null;
      if (mascara) i += 4;
      if (b.length < i + n) return;
      const dados = Buffer.from(b.subarray(i, i + n));
      if (m) for (let k = 0; k < n; k++) dados[k] ^= m[k & 3];
      this.buf = b.subarray(i + n);
      if (op === 8) { this.fechar(); return; }
      if (op === 9) { this.sock.write(quadro(dados, 10)); continue; }
      if (op === 10) continue;
      this.partes.push(dados);
      if (fin) { const txt = Buffer.concat(this.partes).toString('utf8'); this.partes = []; this.mensagem(txt); }
    }
  }
  enviar(obj, atrasar = true) {
    if (!this.aberta) return;
    const txt = JSON.stringify(obj);
    if (!atrasar || (!LATENCIA && !VARIACAO)) { this.sock.write(quadro(txt)); return; }
    // atraso simulado, mantendo a ordem (como TCP)
    const quando = Math.max(this.ultimaEntrega, Date.now() + LATENCIA + Math.random() * VARIACAO);
    this.ultimaEntrega = quando;
    setTimeout(() => { if (this.aberta) this.sock.write(quadro(txt)); }, quando - Date.now());
  }
  fechar() { if (!this.aberta) return; try { this.sock.write(Buffer.from([0x88, 0])); } catch { /* ok */ } this.sock.end(); this.fechou(); }
  fechou() {
    if (!this.aberta) return;
    this.aberta = false;
    for (const t of [...this.canais.keys()]) sairCanal(this, t);
    conexoes.delete(this);
  }
  mensagem(txt) {
    this.ultimoSinal = Date.now();
    let m;
    try { m = JSON.parse(txt); } catch { return; }
    const { topic, event, payload, ref, join_ref } = m;
    const responder = (status, response = {}) => this.enviar({ topic, event: 'phx_reply', payload: { status, response }, ref, join_ref });
    if (topic === 'phoenix' && event === 'heartbeat') return responder('ok');
    if (event === 'phx_join') {
      const chave = payload?.config?.presence?.key || crypto.randomUUID();
      this.canais.set(topic, { joinRef: ref, chave, presenca: null });
      responder('ok', { postgres_changes: [] });
      const estado = {};
      for (const c of membrosDe(topic)) { const ch = c.canais.get(topic); if (ch.presenca) (estado[ch.chave] ||= { metas: [] }).metas.push(ch.presenca); }
      this.enviar({ topic, event: 'presence_state', payload: estado, ref: null });
      return;
    }
    const ch = this.canais.get(topic);
    if (!ch) return responder('error', { reason: 'unmatched topic' });
    if (event === 'phx_leave') { responder('ok'); sairCanal(this, topic); return; }
    if (event === 'broadcast') {
      for (const c of membrosDe(topic)) if (c !== this) c.enviar({ topic, event: 'broadcast', payload, ref: null });
      estatisticas.broadcasts++;
      return;
    }
    if (event === 'presence' && payload?.event === 'track') {
      const antigo = ch.presenca;
      ch.presenca = { ...(payload.payload || {}), phx_ref: crypto.randomBytes(6).toString('base64url') };
      const diff = { joins: { [ch.chave]: { metas: [ch.presenca] } }, leaves: antigo ? { [ch.chave]: { metas: [antigo] } } : {} };
      for (const c of membrosDe(topic)) c.enviar({ topic, event: 'presence_diff', payload: diff, ref: null });
      responder('ok');
      return;
    }
    if (event === 'access_token') return responder('ok');
    responder('ok');
  }
}

const conexoes = new Set();
setInterval(() => { for (const c of [...conexoes]) if (Date.now() - c.ultimoSinal > 60000) { c.sock.destroy(); c.fechou(); } }, 10000).unref();
const estatisticas = { broadcasts: 0 };
const membrosDe = (topico) => [...conexoes].filter((c) => c.aberta && c.canais.has(topico));
function sairCanal(con, topico) {
  const ch = con.canais.get(topico);
  con.canais.delete(topico);
  if (ch?.presenca) {
    const diff = { joins: {}, leaves: { [ch.chave]: { metas: [ch.presenca] } } };
    for (const c of membrosDe(topico)) c.enviar({ topic: topico, event: 'presence_diff', payload: diff, ref: null });
  }
}

// ---------------- HTTP ----------------
const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // controle para testes automáticos (só localhost)
  if (url.pathname.startsWith('/_relay/')) {
    if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress)) { res.writeHead(403); return res.end(); }
    if (url.pathname === '/_relay/estado') {
      const salas = {};
      for (const c of conexoes) for (const [t, ch] of c.canais) (salas[t] ||= []).push({ chave: ch.chave, presenca: ch.presenca });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ conexoes: conexoes.size, salas, ...estatisticas, latencia: LATENCIA, variacao: VARIACAO }));
    }
    if (url.pathname === '/_relay/derrubar') {
      // fecha à força as conexões de um jogador (simula queda de rede)
      const chave = url.searchParams.get('chave');
      let n = 0;
      for (const c of [...conexoes]) if ([...c.canais.values()].some((ch) => ch.chave === chave)) { c.sock.destroy(); c.fechou(); n++; }
      res.writeHead(200); return res.end(String(n));
    }
    if (url.pathname === '/_relay/rede') {
      LATENCIA = Number(url.searchParams.get('latencia') || 0); VARIACAO = Number(url.searchParams.get('variacao') || 0);
      res.writeHead(200); return res.end('ok');
    }
  }
  let caminho = decodeURIComponent(url.pathname);
  if (caminho.endsWith('/')) caminho += 'index.html';
  const arq = path.resolve(RAIZ, '.' + caminho);
  if (!arq.startsWith(RAIZ + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(arq, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end('não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(arq).pipe(res);
  });
});

servidor.on('upgrade', (req, sock) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname !== '/realtime/v1/websocket' || !req.headers['sec-websocket-key']) { sock.destroy(); return; }
  const aceite = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${aceite}\r\n\r\n`);
  sock.setNoDelay(true);
  conexoes.add(new Conexao(sock, req.socket.remoteAddress));
});

servidor.listen(PORTA, () => {
  console.log(`Ilha de Natal — servidor local em http://localhost:${PORTA}/?rede=local`);
  if (LATENCIA || VARIACAO) console.log(`atraso simulado: ${LATENCIA} ms + até ${VARIACAO} ms`);
});
