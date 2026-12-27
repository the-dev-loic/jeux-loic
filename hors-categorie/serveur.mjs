#!/usr/bin/env node
// Serveur de Hors Catégorie : sert le jeu et relie les cordées en ligne. Aucune dépendance (Node 18 ou plus).
//   node serveur.mjs            → le jeu construit, port 8080
//   node serveur.mjs 3000       → autre port
//   node serveur.mjs source     → la version source, sans construction (pour développer)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), dossier = args.find((a) => !/^\d+$/.test(a)) || '.', RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), dossier); let port = +(args.find((a) => /^\d+$/.test(a)) || process.env.PORT || 8080);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

/* ---------- fichiers ---------- */
const serveur = http.createServer((q, r) => {
  const non = (c, t) => { r.writeHead(c, { 'content-type': 'text/plain; charset=utf-8' }); r.end(t); }; let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { return non(400, 'Adresse invalide'); }
  if (q.method !== 'GET' && q.method !== 'HEAD') return non(405, 'Méthode refusée'); const f = path.join(RACINE, path.normalize(p === '/' ? '/index.html' : p)), type = TYPES[path.extname(f)]; if (!f.startsWith(RACINE + path.sep) || !type || /[\\/]\./.test(p)) return non(404, 'Introuvable');
  fs.readFile(f, (e, d) => { if (e) return non(404, 'Introuvable'); r.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); r.end(q.method === 'HEAD' ? undefined : d); });
});

/* ---------- cordées : chaque client publie son état, relayé à ceux qui portent le même code ---------- */
const CLIENTS = new Map(), MAX = 8192, CODE = /^[A-Z]{4}$/;
const trame = (txt, op = 1) => { const d = Buffer.from(txt), n = d.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]); return Buffer.concat([h, d]); };
const envoyer = (c, txt) => { if (!c.s.destroyed && c.s.writableLength < 262144) c.s.write(trame(txt)); };
const groupe = (c, code) => (code ? [...CLIENTS.values()].filter((o) => o !== c && o.code === code) : []);
function partir(c) { if (CLIENTS.get(c.id) === c) { CLIENTS.delete(c.id); for (const o of groupe(c, c.code)) envoyer(o, JSON.stringify({ adieu: c.id })); } c.s.destroy(); }
function recevoir(c, txt) {
  let o; try { o = JSON.parse(txt); } catch { return; } if (!o || typeof o !== 'object' || Array.isArray(o)) return; const code = typeof o.g === 'string' && CODE.test(o.g) ? o.g : null;
  if (code !== c.code) { for (const v of groupe(c, c.code)) envoyer(v, JSON.stringify({ adieu: c.id })); if (c.code) for (const v of groupe(c, c.code)) envoyer(c, JSON.stringify({ adieu: v.id })); c.code = code; for (const v of groupe(c, code)) envoyer(c, `{"de":"${v.id}","p":${v.etat}}`); }
  c.etat = JSON.stringify(o); for (const v of groupe(c, code)) envoyer(v, `{"de":"${c.id}","p":${c.etat}}`);
}
serveur.on('upgrade', (q, s) => {
  s.on('error', () => s.destroy()); let u, hote = null; try { u = new URL(q.url, 'http://x'); hote = q.headers.origin ? new URL(q.headers.origin).host : q.headers.host; } catch { return s.destroy(); }
  const id = u.searchParams.get('id') || '', cle = q.headers['sec-websocket-key']; if (u.pathname !== '/cordee' || !cle || !/^[a-z0-9]{6,24}$/.test(id) || hote !== q.headers.host || CLIENTS.size >= 400) return s.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(cle + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); s.setNoDelay(true);
  const c = { id, s, code: null, etat: '{}', vu: Date.now(), n: 0, t: Date.now() }, avant = CLIENTS.get(id); CLIENTS.set(id, c); if (avant) { c.code = avant.code; avant.s.destroy(); } let B = Buffer.alloc(0);   // même identifiant = la même page qui se reconnecte
  s.on('data', (d) => {
    c.vu = Date.now(); if (c.vu - c.t > 1000) { c.t = c.vu; c.n = 0; } B = Buffer.concat([B, d]);
    while (B.length >= 2) {
      const op = B[0] & 15, masque = B[1] & 128; let n = B[1] & 127, o = 2; if (n === 126) { if (B.length < 4) return; n = B.readUInt16BE(2); o = 4; } if (!masque || n === 127 || n > MAX || !(B[0] & 128)) return partir(c); if (B.length < o + 4 + n) return;
      const m = B.subarray(o, o + 4), x = Buffer.from(B.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) x[i] ^= m[i & 3]; B = B.subarray(o + 4 + n);
      if (op === 8) return partir(c); if (op === 9) s.write(trame(x, 10)); else if (op === 1 && ++c.n < 150) recevoir(c, x.toString());
    }
  });
  s.on('close', () => partir(c));
});
setInterval(() => { const t = Date.now(); for (const c of CLIENTS.values()) if (t - c.vu > 45000) partir(c); else if (!c.s.destroyed) c.s.write(trame('', 9)); }, 15000).unref();

/* ---------- départ ---------- */
const depart = port; serveur.on('error', (e) => { if (e.code === 'EADDRINUSE' && port < depart + 10) serveur.listen(++port); else { console.error(e.code === 'EADDRINUSE' ? 'Tous les ports essayés sont pris. Choisis-en un : node serveur.mjs 3000' : e.message); process.exit(1); } });
serveur.on('listening', () => {
  const L = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => `http://${i.address}:${port}`);
  console.log(`\n  Hors Catégorie est servi.\n\n  Sur cet appareil :        http://localhost:${port}\n${L.map((a) => `  Autre appareil (même wifi) : ${a}`).join('\n')}\n\n  Cordée en ligne : ouvrez tous les deux une de ces adresses, l'un crée le code, l'autre le tape.\n  Ctrl+C pour arrêter.\n`);
});
serveur.listen(port);
