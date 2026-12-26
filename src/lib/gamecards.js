// Grafiche dei minigiochi: il tavolo è la superficie di un pianeta sotto un cielo di
// stelle, con la puntata (o la vincita) in grande. In verticale come tutto il server.
// Se vinci tutto diventa verde; se perdi o pareggi resta del colore di sempre.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decorate } from './season.js';
import { drawPlanet, horizon, INK, rays, sky } from './space.js';
import { VW, VH } from './cards.js'; // registra anche i caratteri

const W = VW, H = VH;
const EMOJI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/emoji');
const WHITE = '#ffffff';
const dim = (a) => `rgba(255,255,255,${a})`;
export const GREEN = '#3ddc84', RED = '#ff4d6d', GOLD = '#ffcf4a', VIOLET = '#9b7bff', BLUE = '#5b8cff', PINK = '#ff5ea8';
const fmt = (n) => Number(n).toLocaleString('it-IT');

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function font(ctx, size, family) { ctx.font = `${Math.round(size)}px ${family}`; }
function shrink(ctx, text, max, size, min, family) {
  let s = size; font(ctx, s, family);
  while (s > min && ctx.measureText(text).width > max) { s -= 2; font(ctx, s, family); }
  return text;
}
function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}
// Canvas non ha le emoji: le togliamo dai nomi.
export const plainName = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/[・|]/g, ' ').replace(/\s+/g, ' ').trim() || 'Utente';

// JPEG invece di PNG: 10 volte più veloce da salvare e 5 volte più leggero da
// caricare su Discord (sul piano gratuito di Render è la parte più lenta).
// encode() lavora fuori dal filo principale, così il bot intanto risponde agli altri.
export const IMAGE_EXT = 'webp';
// WebP a qualità 100 = senza perdita: identica al PNG, ma più leggera e più veloce da creare.
// (Il JPEG era più veloce ma faceva blocchetti sugli sfondi scuri sfumati.)
const encode = (c) => decorate(c).encode('webp', 100);

// Immagini già caricate: le emoji per sempre, gli avatar per 10 minuti (massimo 300).
const cache = new Map();
const AVATAR_TTL = 600_000;
async function img(src) {
  if (!src) return null;
  const key = typeof src === 'string' ? src : null;
  const hit = key && cache.get(key);
  if (hit && (!hit.until || hit.until > Date.now())) return hit.img;
  try {
    let out;
    if (Buffer.isBuffer(src)) out = await loadImage(src);
    else if (/^https?:/.test(src)) {
      const r = await fetch(src, { signal: AbortSignal.timeout(2500) }); // un avatar lento non blocca la partita
      out = r.ok ? await loadImage(Buffer.from(await r.arrayBuffer())) : null;
    } else out = await loadImage(src);
    if (key && out) {
      if (cache.size > 300) cache.delete([...cache.keys()].find((k) => cache.get(k).until) ?? cache.keys().next().value);
      cache.set(key, { img: out, until: /^https?:/.test(key) ? Date.now() + AVATAR_TTL : null });
    }
    return out;
  } catch { return null; }
}
const emoji = (name) => img(path.join(EMOJI, `${name}.png`));

// ─── Sfondo, tavolo e pezzi comuni ────────────────────────────────────────

const LOOKS = {
  normal: { sky: ['#7c5cff', '#3b6cff', '#ff5ea8'], surface: ['#3a3080', '#221d4f', '#100e20'], rim: '#a78bff' },
  win: { sky: ['#22b56a', '#2fd5a0', '#3b8cff'], surface: ['#1f7a50', '#144631', '#0a1a14'], rim: '#4df09a' },
  gold: { sky: ['#e09a1f', '#ff8a4c', '#7c5cff'], surface: ['#7a5418', '#46300f', '#1a120a'], rim: '#ffd45c' },
};
const lookOf = (outcome) => (outcome === 'win' ? 'win' : 'normal');

// Lo sfondo di ogni tavolo si disegna una volta sola e poi si copia: è la parte più lenta.
const stages = new Map();
function stage(ctx, { look = 'normal', dome = 470, burst = null } = {}) {
  const key = `${look}:${dome}:${burst}`;
  if (!stages.has(key)) {
    const L = LOOKS[look], c = createCanvas(W, H), x = c.getContext('2d');
    sky(x, W, H, { colors: L.sky, seed: 11 });
    // due pianeti lontani ai lati, dove non ci sono scritte
    if (dome != null) { x.save(); x.globalAlpha = 0.9; drawPlanet(x, 'saturno', W - 118, 262, 50); drawPlanet(x, 'luna', 112, 352, 32); x.restore(); horizon(x, W, H, { y: dome, colors: L.surface, rim: L.rim }); }
    if (burst) { rays(x, W / 2, burst, 720, L.rim); const g = x.createRadialGradient(W / 2, burst, 20, W / 2, burst, 520); g.addColorStop(0, `${L.rim}55`); g.addColorStop(1, `${L.rim}00`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    // un po' più scuro in fondo: lì ci sono il saldo e la puntata
    const v = x.createLinearGradient(0, H - 330, 0, H); v.addColorStop(0, 'rgba(6,5,14,0)'); v.addColorStop(1, 'rgba(6,5,14,0.55)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
    stages.set(key, c);
  }
  ctx.drawImage(stages.get(key), 0, 0);
}

// Coriandoli e stelline ai lati quando si vince.
function cheer(ctx) {
  const colors = ['#4df09a', '#ffcf4a', '#ffffff', '#7fe0ff', '#ff9de2']; let seed = 21; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 74; k++) {
    const left = k % 2, x = left ? rnd() * W * 0.24 : W - rnd() * W * 0.24, y = 150 + rnd() * 960, w = 12 + rnd() * 16;
    ctx.save(); ctx.globalAlpha = 0.55 + rnd() * 0.45; ctx.translate(x, y); ctx.rotate(rnd() * 3.1); ctx.fillStyle = colors[k % colors.length];
    if (k % 4 === 0) star(ctx, 0, 0, w * 0.8); else { rr(ctx, -w / 2, -w / 5, w, w / 2.4, 3); ctx.fill(); }
    ctx.restore();
  }
}

// Stella dorata (le stelle sono la moneta di Endless).
function star(ctx, x, y, r, fill = GOLD) {
  ctx.save(); ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  if (fill === GOLD) { const g = ctx.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, '#ffe68a'); g.addColorStop(1, '#f0a51f'); ctx.fillStyle = g; } else ctx.fillStyle = fill;
  ctx.lineJoin = 'round'; ctx.fill(); ctx.restore();
}

// Barra in alto: nome del gioco a sinistra, il saldo a destra (come "Moon Poker … 2.23 ETH").
function topBar(ctx, game, balance) {
  ctx.fillStyle = dim(0.06); ctx.fillRect(0, 118, W, 2);
  ctx.save(); ctx.shadowColor = VIOLET; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.arc(78, 60, 16, 0, 7); ctx.fillStyle = VIOLET; ctx.fill(); ctx.restore();
  ctx.fillStyle = WHITE; font(ctx, 40, 'MontX'); ctx.fillText('Endless', 110, 74);
  const lw = ctx.measureText('Endless').width;
  ctx.fillStyle = dim(0.45); font(ctx, 34, 'InterM'); ctx.fillText(`· ${game}`, 110 + lw + 14, 73);
  if (balance != null) {
    ctx.textAlign = 'right'; ctx.fillStyle = WHITE; font(ctx, 38, 'InterS');
    const t = fmt(balance); ctx.fillText(t, W - 60, 74);
    star(ctx, W - 60 - ctx.measureText(t).width - 30, 61, 19);
    ctx.textAlign = 'left';
  }
}

// "Puntata" piccolo + il numero enorme al centro (come il "Pot 50").
function pot(ctx, label, value, y = 180, { color = WHITE } = {}) {
  ctx.textAlign = 'center';
  font(ctx, 36, 'InterS'); const lw = ctx.measureText(label).width;
  star(ctx, W / 2 - lw / 2 - 26, y - 12, 15, dim(0.7));
  ctx.fillStyle = dim(0.75); ctx.fillText(label, W / 2 + 14, y);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30;
  ctx.fillStyle = color; shrink(ctx, fmt(value), W - 420, 170, 90, 'MontX'); ctx.fillText(fmt(value), W / 2, y + 160);
  ctx.restore(); ctx.textAlign = 'left';
}
// A partita finita in alto c'è il risultato: quello che hai vinto, in verde, o perso.
function headline(ctx, { bet, outcome, delta }) {
  if (!outcome) return pot(ctx, 'Puntata', bet);
  const text = outcome === 'win' ? `+${fmt(delta)}` : outcome === 'lose' ? `−${fmt(Math.abs(delta))}` : fmt(bet);
  const label = { win: 'HAI VINTO', lose: 'HAI PERSO', push: 'PAREGGIO · PUNTATA RESA' }[outcome];
  ctx.textAlign = 'center'; ctx.fillStyle = outcome === 'win' ? '#7dffb8' : dim(0.72); font(ctx, 42, 'MontX'); ctx.fillText(label, W / 2, 186);
  shrink(ctx, text, W - 440, 158, 84, 'MontX'); const tw = ctx.measureText(text).width;
  ctx.save();
  if (outcome === 'win') { const g = ctx.createLinearGradient(0, 215, 0, 345); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#6dffae'); ctx.fillStyle = g; ctx.shadowColor = 'rgba(77,240,154,0.7)'; ctx.shadowBlur = 50; } else { ctx.fillStyle = outcome === 'lose' ? dim(0.86) : WHITE; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; }
  ctx.fillText(text, W / 2 - 34, 340); ctx.restore(); star(ctx, W / 2 - 34 + tw / 2 + 52, 288, 38); ctx.textAlign = 'left';
}

// Pillola scura con il testo colorato ("Called", "Folded").
function pill(ctx, text, cx, cy, { color = WHITE, size = 34, bg = 'rgba(0,0,0,0.55)', solid = null, padX = 30, h = null } = {}) {
  font(ctx, size, 'InterS'); const w = ctx.measureText(text).width + padX * 2, ph = h ?? size + 34;
  rr(ctx, cx - w / 2, cy - ph / 2, w, ph, ph / 2);
  if (solid) { const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, solid[0]); g.addColorStop(1, solid[1]); ctx.fillStyle = g; } else ctx.fillStyle = bg;
  ctx.fill();
  if (!solid) { ctx.strokeStyle = dim(0.08); ctx.lineWidth = 2; ctx.stroke(); }
  ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.fillText(text, cx, cy + size * 0.36); ctx.textAlign = 'left';
  return w;
}

// Avatar rotondo con lo sfondo colorato (come Tom e Joe).
async function avatar(ctx, src, name, cx, cy, r, ring = VIOLET) {
  ctx.save(); ctx.shadowColor = ring; ctx.shadowBlur = 40;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = ring; ctx.fill(); ctx.restore();
  const a = await img(src);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 6, 0, 7); ctx.clip();
  if (a) ctx.drawImage(a, cx - r + 6, cy - r + 6, (r - 6) * 2, (r - 6) * 2);
  else {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, '#2a2745'); g.addColorStop(1, '#17162a');
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = WHITE; ctx.textAlign = 'center'; font(ctx, r, 'MontX'); ctx.fillText(plainName(name).slice(0, 1).toUpperCase(), cx, cy + r * 0.36); ctx.textAlign = 'left';
  }
  ctx.restore();
}

// Fondo: a sinistra la puntata (o cosa fare adesso), a destra il saldo.
function bottom(ctx, { bet = null, status = null, balance = null }) {
  const y = H - 96;
  if (status) {
    font(ctx, 40, 'InterS'); const w = ctx.measureText(status).width + 120, h = 104, x = 60;
    rr(ctx, x, y - h / 2, w, h, h / 2); ctx.fillStyle = 'rgba(10,8,24,0.72)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,207,74,0.75)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 48, y, 12, 0, 7); ctx.fillStyle = GOLD; ctx.fill(); ctx.fillStyle = WHITE; ctx.fillText(status, x + 80, y + 14);
  } else if (bet != null) {
    ctx.fillStyle = dim(0.6); font(ctx, 32, 'InterS'); ctx.fillText('Puntata', 60, y - 32); ctx.fillStyle = WHITE; font(ctx, 72, 'MontX'); ctx.fillText(fmt(bet), 60, y + 46);
  }
  if (balance != null) {
    ctx.textAlign = 'right'; ctx.fillStyle = dim(0.6); font(ctx, 32, 'InterS'); ctx.fillText('Il tuo saldo', W - 60, y - 32);
    ctx.fillStyle = WHITE; font(ctx, 72, 'MontX'); ctx.fillText(fmt(balance), W - 60, y + 46); ctx.textAlign = 'left';
  }
}

// ─── Carte da gioco ───────────────────────────────────────────────────────

function suitPath(ctx, suit, x, y, s) {
  ctx.beginPath();
  if (suit === 'h') {
    ctx.moveTo(x, y + s * 0.42);
    ctx.bezierCurveTo(x - s * 0.62, y - s * 0.02, x - s * 0.42, y - s * 0.52, x, y - s * 0.2);
    ctx.bezierCurveTo(x + s * 0.42, y - s * 0.52, x + s * 0.62, y - s * 0.02, x, y + s * 0.42);
  } else if (suit === 'd') {
    ctx.moveTo(x, y - s * 0.5);
    ctx.quadraticCurveTo(x + s * 0.18, y - s * 0.18, x + s * 0.38, y);
    ctx.quadraticCurveTo(x + s * 0.18, y + s * 0.18, x, y + s * 0.5);
    ctx.quadraticCurveTo(x - s * 0.18, y + s * 0.18, x - s * 0.38, y);
    ctx.quadraticCurveTo(x - s * 0.18, y - s * 0.18, x, y - s * 0.5);
  } else if (suit === 's') {
    ctx.moveTo(x, y - s * 0.48);
    ctx.bezierCurveTo(x + s * 0.62, y - s * 0.02, x + s * 0.42, y + s * 0.42, x, y + s * 0.14);
    ctx.bezierCurveTo(x - s * 0.42, y + s * 0.42, x - s * 0.62, y - s * 0.02, x, y - s * 0.48);
    ctx.moveTo(x, y + s * 0.05); ctx.lineTo(x + s * 0.16, y + s * 0.48); ctx.lineTo(x - s * 0.16, y + s * 0.48); ctx.closePath();
  } else {
    const r = s * 0.2;
    ctx.arc(x, y - s * 0.22, r, 0, 7); ctx.moveTo(x - s * 0.2 + r, y + s * 0.06); ctx.arc(x - s * 0.2, y + s * 0.06, r, 0, 7);
    ctx.moveTo(x + s * 0.2 + r, y + s * 0.06); ctx.arc(x + s * 0.2, y + s * 0.06, r, 0, 7);
    ctx.moveTo(x, y - s * 0.05); ctx.lineTo(x + s * 0.14, y + s * 0.48); ctx.lineTo(x - s * 0.14, y + s * 0.48); ctx.closePath();
  }
}
const suitColor = (suit) => (suit === 'h' || suit === 'd' ? '#e8304f' : '#14141c');

// card = { r: 'A'|'2'..'10'|'J'|'Q'|'K', s: 'h'|'d'|'s'|'c' } oppure null = coperta
export function drawCard(ctx, card, x, y, w, { rot = 0, back = false } = {}) {
  const h = w * 1.4, r = w * 0.13;
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot); ctx.translate(-w / 2, -h / 2);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = w * 0.25; ctx.shadowOffsetY = w * 0.08;
  rr(ctx, 0, 0, w, h, r);
  if (back || !card) {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#8b6cff'); g.addColorStop(1, '#4c2fd6'); ctx.fillStyle = g;
  } else { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e9e9f1'); ctx.fillStyle = g; }
  ctx.fill(); ctx.restore();
  if (back || !card) {
    // retro: due anelli come il logo, e una cornice
    rr(ctx, w * 0.08, w * 0.08, w * 0.84, h - w * 0.16, r * 0.7); ctx.strokeStyle = dim(0.35); ctx.lineWidth = Math.max(2, w * 0.02); ctx.stroke();
    ctx.lineWidth = w * 0.06; ctx.strokeStyle = dim(0.85);
    ctx.beginPath(); ctx.arc(w * 0.4, h / 2, w * 0.14, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(w * 0.6, h / 2, w * 0.14, 0, 7); ctx.stroke();
  } else {
    const col = suitColor(card.s);
    ctx.fillStyle = col; font(ctx, w * 0.42, 'InterS');
    ctx.fillText(card.r, w * 0.1, w * 0.46);
    const rw = ctx.measureText(card.r).width;
    suitPath(ctx, card.s, w * 0.1 + rw + w * 0.1, w * 0.2, w * 0.16); ctx.fill();
    suitPath(ctx, card.s, w * 0.64, h - w * 0.4, w * 0.44); ctx.fill();
  }
  ctx.restore();
}

// Posto vuoto tratteggiato (le carte che mancano sul tavolo).
function ghost(ctx, x, y, w) {
  const h = w * 1.4; ctx.save(); ctx.setLineDash([10, 10]); rr(ctx, x, y, w, h, w * 0.13); ctx.strokeStyle = dim(0.16); ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
}

// Una mano di carte a ventaglio, centrata in cx.
function hand(ctx, cards, cx, y, w, { hideSecond = false, spread = 0.62, tilt = 0.06 } = {}) {
  const n = Math.max(cards.length, 1), step = w * spread, total = w + step * (n - 1);
  cards.forEach((c, i) => {
    const rot = (i - (n - 1) / 2) * tilt;
    drawCard(ctx, c, cx - total / 2 + i * step, y + Math.abs(i - (n - 1) / 2) * w * 0.05, w, { rot, back: hideSecond && i === 1 });
  });
}

// ─── Dadi, moneta, simboli ────────────────────────────────────────────────

function die(ctx, value, cx, cy, s, { rot = 0, color = WHITE, pip = '#14141c' } = {}) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = s * 0.3; ctx.shadowOffsetY = s * 0.08;
  rr(ctx, -s / 2, -s / 2, s, s, s * 0.2);
  const g = ctx.createLinearGradient(0, -s / 2, 0, s / 2); g.addColorStop(0, color); g.addColorStop(1, color === WHITE ? '#dcdce6' : color);
  ctx.fillStyle = g; ctx.fill(); ctx.restore();
  const p = s * 0.26, r = s * 0.085;
  const spots = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[value] ?? [];
  ctx.fillStyle = pip;
  for (const [a, b] of spots) { ctx.beginPath(); ctx.arc(a * p, b * p, value === 1 ? r * 1.5 : r, 0, 7); ctx.fill(); }
  ctx.restore();
}

// La moneta: testa = il casco dell'astronauta, croce = il simbolo di Endless.
const LOGO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/logo-bianco.png');
let engraved = null;
async function logoStamp() {
  if (engraved) return engraved;
  const im = await img(LOGO); if (!im) return null;
  const c = createCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#a85f08'; x.fillRect(0, 0, c.width, c.height);
  engraved = c; return c;
}
async function coin(ctx, side, cx, cy, r) {
  ctx.save(); ctx.shadowColor = 'rgba(255,190,60,0.55)'; ctx.shadowBlur = 90;
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.09, r * 1.03, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.08, r * 0.99, 0, 7); ctx.fillStyle = '#b8720f'; ctx.fill(); // spessore
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = INK; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.965, 0, 7);
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#fff1b0'); g.addColorStop(0.55, '#ffc93d'); g.addColorStop(1, '#e8971a'); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = r * 0.025;
  for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86); ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, 7); ctx.fillStyle = 'rgba(214,128,14,0.35)'; ctx.fill(); ctx.strokeStyle = 'rgba(150,84,0,0.6)'; ctx.lineWidth = r * 0.04; ctx.stroke();
  if (side === 'testa') {
    // casco: calotta, cuffie e visiera
    const b = '#a85f08', lt = '#ffe08a';
    for (const d of [-1, 1]) { rr(ctx, cx + d * r * 0.46 - r * 0.09, cy - r * 0.16, r * 0.18, r * 0.34, r * 0.08); ctx.fillStyle = b; ctx.fill(); }
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, 7); ctx.fillStyle = b; ctx.fill(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.44, 0, 7); ctx.fillStyle = lt; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.05, r * 0.38, r * 0.32, 0, 0, 7); ctx.fillStyle = b; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx - r * 0.16, cy - r * 0.07, r * 0.13, r * 0.08, -0.6, 0, 7); ctx.fillStyle = 'rgba(255,240,190,0.75)'; ctx.fill(); ctx.beginPath(); ctx.arc(cx + r * 0.18, cy + r * 0.16, r * 0.045, 0, 7); ctx.fill();
  } else {
    const l = await logoStamp(); if (l) { const k = (r * 0.98) / l.height; ctx.drawImage(l, cx - (l.width * k) / 2, cy - (l.height * k) / 2, l.width * k, l.height * k); }
  }
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.96, 0, 7); ctx.clip(); ctx.beginPath(); ctx.moveTo(cx - r, cy - r * 0.2); ctx.lineTo(cx - r * 0.1, cy - r); ctx.lineTo(cx + r * 0.18, cy - r); ctx.lineTo(cx - r, cy + r * 0.12); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill(); ctx.restore();
}

// Simboli della slot: le emoji di Endless + il 7 disegnato.
export const SLOT_SYMBOLS = ['seven', 'Gemma', 'Corona', 'Trofeo', 'Moneta', 'Stella', 'Fulmine'];
// Ogni simbolo con la sua ombra si disegna una volta sola e poi si riusa:
// le ombre sfocate sono la parte più lenta del disegno.
const sprites = new Map();
async function symbolSprite(sym, s) {
  const key = `${sym}:${s}`;
  if (sprites.has(key)) return sprites.get(key);
  const pad = 60, c = createCanvas(s + pad * 2, s + pad * 2), ctx = c.getContext('2d');
  const cx = c.width / 2, cy = c.height / 2;
  if (sym === 'seven') {
    ctx.textAlign = 'center'; font(ctx, s * 1.05, 'MontX');
    const g = ctx.createLinearGradient(0, cy - s / 2, 0, cy + s / 2); g.addColorStop(0, '#ff8aa0'); g.addColorStop(1, '#e0244a');
    ctx.fillStyle = g; ctx.shadowColor = 'rgba(224,36,74,0.6)'; ctx.shadowBlur = 30; ctx.fillText('7', cx, cy + s * 0.38);
  } else {
    const im = await emoji(sym);
    if (!im) return null; // riproviamo la prossima volta
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 20; ctx.drawImage(im, cx - s / 2, cy - s / 2, s, s);
  }
  sprites.set(key, c);
  return c;
}
async function slotSymbol(ctx, sym, cx, cy, s, alpha = 1) {
  const sp = await symbolSprite(sym, s);
  if (!sp) return;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.drawImage(sp, cx - sp.width / 2, cy - sp.height / 2);
  ctx.restore();
}

// Sasso, carta, forbici disegnati a mano (bianchi su un cerchio colorato).
function rpsIcon(ctx, kind, cx, cy, s) {
  ctx.save(); ctx.fillStyle = WHITE; ctx.strokeStyle = WHITE; ctx.lineWidth = s * 0.07; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (kind === 'sasso') {
    ctx.beginPath();
    const pts = [[-0.42, 0.1], [-0.3, -0.25], [0.02, -0.38], [0.34, -0.24], [0.44, 0.08], [0.28, 0.34], [-0.12, 0.38], [-0.36, 0.3]];
    pts.forEach(([a, b], i) => (i ? ctx.lineTo(cx + a * s, cy + b * s) : ctx.moveTo(cx + a * s, cy + b * s)));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); ctx.moveTo(cx - 0.1 * s, cy - 0.2 * s); ctx.lineTo(cx + 0.08 * s, cy - 0.02 * s); ctx.lineTo(cx + 0.02 * s, cy + 0.2 * s); ctx.stroke();
  } else if (kind === 'carta') {
    ctx.beginPath(); ctx.moveTo(cx - 0.3 * s, cy - 0.42 * s); ctx.lineTo(cx + 0.14 * s, cy - 0.42 * s); ctx.lineTo(cx + 0.32 * s, cy - 0.24 * s); ctx.lineTo(cx + 0.32 * s, cy + 0.42 * s); ctx.lineTo(cx - 0.3 * s, cy + 0.42 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = s * 0.04;
    for (const t of [-0.12, 0.04, 0.2]) { ctx.beginPath(); ctx.moveTo(cx - 0.18 * s, cy + t * s); ctx.lineTo(cx + 0.2 * s, cy + t * s); ctx.stroke(); }
  } else {
    ctx.lineWidth = s * 0.08;
    ctx.beginPath(); ctx.arc(cx - 0.2 * s, cy + 0.26 * s, 0.13 * s, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 0.2 * s, cy + 0.26 * s, 0.13 * s, 0, 7); ctx.stroke();
    ctx.lineWidth = s * 0.09;
    ctx.beginPath(); ctx.moveTo(cx - 0.12 * s, cy + 0.15 * s); ctx.lineTo(cx + 0.24 * s, cy - 0.42 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 0.12 * s, cy + 0.15 * s); ctx.lineTo(cx - 0.24 * s, cy - 0.42 * s); ctx.stroke();
  }
  ctx.restore();
}
const RPS_COLORS = { sasso: ['#8a90b8', '#4a4f72'], carta: ['#6f7bff', '#4752e0'], forbici: ['#ff6b8a', '#d9346a'] };
const RPS_LABEL = { sasso: 'Sasso', carta: 'Carta', forbici: 'Forbici' };

function badge(ctx, cx, cy, r, [c1, c2], glow = true) {
  ctx.save(); if (glow) { ctx.shadowColor = c2; ctx.shadowBlur = r * 0.6; }
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
}

// ─── Le schermate ─────────────────────────────────────────────────────────

// Pillola con la spunta o la croce: la tua scelta, giusta o sbagliata.
function choicePill(ctx, text, good, cy) {
  font(ctx, 42, 'InterS'); const w = ctx.measureText(text).width + 130, h = 92, x = W / 2 - w / 2;
  rr(ctx, x, cy - h / 2, w, h, h / 2);
  if (good) { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#3ddc84'); g.addColorStop(1, '#1fa863'); ctx.fillStyle = g; } else ctx.fillStyle = 'rgba(10,8,24,0.66)';
  ctx.fill(); if (!good) { ctx.strokeStyle = dim(0.18); ctx.lineWidth = 3; ctx.stroke(); }
  ctx.strokeStyle = WHITE; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  if (good) { ctx.moveTo(x + 36, cy + 1); ctx.lineTo(x + 50, cy + 15); ctx.lineTo(x + 74, cy - 14); } else { ctx.moveTo(x + 40, cy - 13); ctx.lineTo(x + 66, cy + 13); ctx.moveTo(x + 66, cy - 13); ctx.lineTo(x + 40, cy + 13); }
  ctx.stroke(); ctx.fillStyle = WHITE; ctx.fillText(text, x + 94, cy + 15);
}

// Testa o croce: la moneta enorme e quello che avevi scelto.
export async function coinCard({ bet, choice, side, outcome, delta, balance }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), win = outcome === 'win', name = (s) => (s === 'testa' ? 'Testa' : 'Croce');
  stage(ctx, { look: lookOf(outcome), burst: win ? 740 : null });
  topBar(ctx, 'Testa o croce', null); headline(ctx, { bet, outcome, delta });
  if (win) cheer(ctx);
  await coin(ctx, side, W / 2, 740, 238);
  ctx.textAlign = 'center'; ctx.fillStyle = WHITE; font(ctx, 92, 'MontX'); ctx.fillText(`${name(side)}!`, W / 2, 1096); ctx.textAlign = 'left';
  choicePill(ctx, `Hai scelto ${name(choice).toLowerCase()}`, win, 1178);
  bottom(ctx, { bet, balance });
  return encode(c);
}

// Dadi: tu contro il banco, due dadi a testa, vince il totale più alto.
export async function diceCard({ you, bank, bet, mine, theirs, outcome, delta, balance }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), win = outcome === 'win';
  stage(ctx, { look: lookOf(outcome) });
  topBar(ctx, 'Dadi', null); headline(ctx, { bet, outcome, delta });
  if (win) cheer(ctx);
  const side = async (p, dice, x, state, top) => {
    ctx.save(); if (state === 'lose') ctx.globalAlpha = 0.72;
    await avatar(ctx, p.avatar, p.name, x, 640, 104, state === 'win' ? '#ffcf4a' : '#5c5490');
    if (state === 'win') { const cr = await emoji('Corona'); if (cr) ctx.drawImage(cr, x - 54, 470, 108, 108); }
    ctx.textAlign = 'center'; ctx.fillStyle = WHITE; shrink(ctx, plainName(p.name), 420, 50, 30, 'InterS'); ctx.fillText(fit(ctx, plainName(p.name), 420), x, 812);
    die(ctx, dice[0], x - 88, 930, 150, { rot: -0.12 }); die(ctx, dice[1], x + 88, 940, 150, { rot: 0.1 });
    ctx.fillStyle = state === 'win' ? '#ffdf7a' : WHITE; font(ctx, 132, 'MontX'); ctx.fillText(String(top), x, 1168); ctx.textAlign = 'left'; ctx.restore();
  };
  const flip = { win: 'lose', lose: 'win', push: 'push' };
  await side(you, mine, W / 2 - 250, outcome, mine[0] + mine[1]);
  await side(bank, theirs, W / 2 + 250, flip[outcome], theirs[0] + theirs[1]);
  ctx.textAlign = 'center'; ctx.fillStyle = dim(0.5); font(ctx, 56, 'MontX'); ctx.fillText('VS', W / 2, 660); ctx.textAlign = 'left';
  bottom(ctx, { bet, balance });
  return encode(c);
}

// Slot: tre rulli, la riga centrale è quella che paga.
export async function slotCard({ bet, reels, outcome, delta, balance, combo = null }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), win = outcome === 'win', lit = win ? '#4df09a' : '#a78bff';
  stage(ctx, { look: lookOf(outcome) });
  topBar(ctx, 'Slot', null); headline(ctx, { bet, outcome, delta });
  if (win) cheer(ctx);
  const mx = 76, my = 452, mw = W - 152, mh = 660;
  // la macchina: cornice con le lampadine
  ctx.save(); ctx.shadowColor = `${lit}99`; ctx.shadowBlur = 80; rr(ctx, mx, my, mw, mh, 68); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
  const fr = ctx.createLinearGradient(0, my, 0, my + mh); fr.addColorStop(0, win ? '#2fbf78' : '#7a5cff'); fr.addColorStop(1, win ? '#12633f' : '#3f2c9e');
  rr(ctx, mx + 10, my + 10, mw - 20, mh - 20, 60); ctx.fillStyle = fr; ctx.fill();
  rr(ctx, mx + 52, my + 52, mw - 104, mh - 104, 40); ctx.fillStyle = INK; ctx.fill();
  const bulb = (x, y, on) => { ctx.save(); if (on) { ctx.shadowColor = '#ffdf7a'; ctx.shadowBlur = 22; } ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fillStyle = on ? '#fff3c4' : 'rgba(255,255,255,0.28)'; ctx.fill(); ctx.restore(); };
  let k = 0; const nx = 12, ny = 8;
  for (let i = 0; i < nx; i++) for (const y of [my + 31, my + mh - 31]) bulb(mx + 66 + (i * (mw - 132)) / (nx - 1), y, win || k++ % 2 === 0);
  for (let i = 1; i < ny - 1; i++) for (const x of [mx + 31, mx + mw - 31]) bulb(x, my + 40 + (i * (mh - 80)) / (ny - 1), win || k++ % 2 === 0);
  const ix = mx + 66, iy = my + 66, iw = mw - 132, ih = mh - 132, rw = (iw - 28) / 3;
  for (let i = 0; i < 3; i++) {
    const x = ix + i * (rw + 14);
    rr(ctx, x, iy, rw, ih, 26); const g = ctx.createLinearGradient(0, iy, 0, iy + ih); g.addColorStop(0, '#cfc8ea'); g.addColorStop(0.3, '#ffffff'); g.addColorStop(0.7, '#ffffff'); g.addColorStop(1, '#cfc8ea'); ctx.fillStyle = g; ctx.fill();
    const [top, mid, bot] = reels[i];
    ctx.save(); rr(ctx, x, iy, rw, ih, 26); ctx.clip();
    await slotSymbol(ctx, top, x + rw / 2, iy + ih * 0.12, 130, 0.42); await slotSymbol(ctx, bot, x + rw / 2, iy + ih * 0.88, 130, 0.42);
    const sh = ctx.createLinearGradient(0, iy, 0, iy + ih); sh.addColorStop(0, 'rgba(55,26,70,0.6)'); sh.addColorStop(0.26, 'rgba(55,26,70,0)'); sh.addColorStop(0.74, 'rgba(55,26,70,0)'); sh.addColorStop(1, 'rgba(55,26,70,0.6)'); ctx.fillStyle = sh; ctx.fillRect(x, iy, rw, ih);
    ctx.restore();
    await slotSymbol(ctx, mid, x + rw / 2, iy + ih / 2, 196, 1);
  }
  // la linea che paga
  const ly = iy + ih / 2, lc = win ? '#2fd57e' : '#8a6bff';
  ctx.save(); ctx.shadowColor = lc; ctx.shadowBlur = 26; ctx.strokeStyle = lc; ctx.lineWidth = 9; rr(ctx, ix - 6, ly - 124, iw + 12, 248, 34); ctx.stroke(); ctx.restore();
  for (const d of [-1, 1]) { const x = d < 0 ? ix - 34 : ix + iw + 34; ctx.beginPath(); ctx.moveTo(x, ly - 24); ctx.lineTo(x - d * 34, ly); ctx.lineTo(x, ly + 24); ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.stroke(); ctx.fillStyle = '#ffcf4a'; ctx.fill(); }
  if (combo) { ctx.textAlign = 'center'; ctx.fillStyle = win ? '#8dffc2' : dim(0.7); shrink(ctx, combo, W - 160, 48, 30, 'MontX'); ctx.fillText(combo, W / 2, my + mh + 76); ctx.textAlign = 'left'; }
  bottom(ctx, { bet, balance });
  return encode(c);
}

// Blackjack: il banco in alto, le tue carte grandi in basso.
export async function blackjackCard({ bet, dealer, player, hideDealer, dealerTotal, playerTotal, outcome, delta, balance, note = null }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), win = outcome === 'win';
  stage(ctx, { look: lookOf(outcome) });
  topBar(ctx, 'Blackjack', null); headline(ctx, { bet, outcome, delta });
  if (win) cheer(ctx);
  pill(ctx, hideDealer ? 'Banco' : `Banco · ${dealerTotal}`, W / 2, 512, { color: '#cdbcff', size: 34, bg: 'rgba(10,8,24,0.66)' });
  hand(ctx, dealer, W / 2, 562, 150, { hideSecond: hideDealer, spread: 0.7, tilt: 0.04 });
  pill(ctx, `Tu · ${playerTotal}`, W / 2, 850, { color: WHITE, size: 38, bg: 'rgba(10,8,24,0.8)', ...(win ? { solid: ['#3ddc84', '#1fa863'] } : {}) });
  hand(ctx, player, W / 2, 908, 222, { spread: 0.5, tilt: 0.1 });
  bottom(ctx, outcome ? { bet, balance } : { status: note ?? 'Tocca a te', balance });
  return encode(c);
}

// Sasso, carta, forbici: due giocatori uno contro l'altro.
// a/b = { name, avatar, choice?, ready }; phase: 'invite' | 'choose' | 'done'
// phase 'setup': la sfida si sta preparando (b = { name: '?' }), headline e note dicono cosa fare.
export async function duelCard({ a, b, bet, phase, winner = null, title = 'Sasso, carta, forbici', hands = true, headline = null, note = null }) {
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  stage(ctx);
  topBar(ctx, title, null);
  pot(ctx, bet ? 'In palio' : 'Sfida', bet ? bet * 2 : 0, 180, { color: bet ? WHITE : 'rgba(0,0,0,0)' });
  if (!bet) { ctx.textAlign = 'center'; const t = headline ?? 'Amichevole'; ctx.fillStyle = WHITE; shrink(ctx, t, W - 420, 100, 44, 'MontX'); ctx.fillText(t, W / 2, 334); ctx.textAlign = 'left'; }
  const status = (p, other) => {
    if (phase === 'setup') return p === a ? { text: 'Sfida', color: VIOLET, ring: '#7344e0' } : { text: 'Chi sfidi?', color: GOLD, ring: '#b8720f' };
    if (phase === 'invite') return p === a ? { text: 'Sfida', color: VIOLET, ring: '#7344e0' } : { text: 'Deve accettare', color: GOLD, ring: '#b8720f' };
    if (phase === 'expired') return { text: 'Scaduta', color: dim(0.6), ring: '#4a4f72' };
    if (phase === 'declined') return p === a ? { text: 'Sfida', color: dim(0.6), ring: '#4a4f72' } : { text: 'Ha rifiutato', color: RED, ring: '#d9346a' };
    if (phase === 'choose') return p.ready ? { text: 'Ha scelto', color: GREEN, ring: '#1fa863' } : { text: 'Sta scegliendo', color: GOLD, ring: '#b8720f' };
    if (!winner) return { text: 'Pari', color: dim(0.8), ring: '#4a4f72' };
    return winner === p.id ? { text: 'Vince', color: GREEN, ring: '#1fa863' } : { text: 'Perde', color: dim(0.75), ring: '#5c5490' };
  };
  const side = async (p, x) => {
    const s = status(p), won = phase === 'done' && winner === p.id;
    ctx.save(); if (phase === 'done' && winner && !won) ctx.globalAlpha = 0.7; // chi ha perso resta in secondo piano
    if (won) { const g = ctx.createRadialGradient(x, 760, 30, x, 760, 420); g.addColorStop(0, 'rgba(77,240,154,0.34)'); g.addColorStop(1, 'rgba(77,240,154,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const cr = await emoji('Corona'); if (cr) ctx.drawImage(cr, x + 40, 560, 104, 104); }
    pill(ctx, s.text, x, 542, { color: s.color, size: 36, bg: 'rgba(10,8,24,0.66)', ...(won ? { solid: ['#3ddc84', '#1fa863'], color: WHITE } : {}) });
    await avatar(ctx, p.avatar, p.name, x, 720, 110, s.ring);
    ctx.textAlign = 'center'; ctx.fillStyle = WHITE; shrink(ctx, plainName(p.name), 420, 52, 30, 'InterS'); ctx.fillText(fit(ctx, plainName(p.name), 420), x, 900); ctx.textAlign = 'left';
    if (!hands) { ctx.restore(); return; }
    // la mano: coperta finché non hanno scelto tutti e due
    if (phase === 'done' && p.choice) {
      badge(ctx, x, 1080, 120, RPS_COLORS[p.choice]); rpsIcon(ctx, p.choice, x, 1080, 150);
      ctx.textAlign = 'center'; ctx.fillStyle = dim(0.8); font(ctx, 36, 'InterS'); ctx.fillText(RPS_LABEL[p.choice], x, 1250); ctx.textAlign = 'left';
    } else {
      ctx.save(); ctx.setLineDash([12, 12]); ctx.beginPath(); ctx.arc(x, 1080, 118, 0, 7); ctx.strokeStyle = dim(0.2); ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
      ctx.textAlign = 'center'; ctx.fillStyle = dim(0.3); font(ctx, 110, 'MontX'); ctx.fillText('?', x, 1118); ctx.textAlign = 'left';
    }
    ctx.restore();
  };
  await side(a, W / 2 - 250);
  await side(b, W / 2 + 250);
  ctx.textAlign = 'center'; ctx.fillStyle = dim(0.3); font(ctx, 54, 'MontX'); ctx.fillText('VS', W / 2, hands ? 1100 : 740);
  if (!hands) {
    ctx.fillStyle = dim(0.6); font(ctx, 40, 'InterM');
    ctx.fillText(note ?? (phase === 'invite' ? 'Chi vince prende tutto il piatto' : phase === 'declined' ? 'Sfida rifiutata' : 'Nessuno ha accettato in tempo'), W / 2, 1100);
  }
  ctx.textAlign = 'left';
  return encode(c);
}

// Tris: i due giocatori in alto, la griglia grande sotto.
// board = array di 9: 'x' | 'o' | null; turn = 'x' | 'o'; line = [i,j,k] vincente
export async function trisCard({ x, o, board, turn, winner = null, line = null, bet = 0, draw = false }) {
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  stage(ctx, { dome: null });
  topBar(ctx, 'Tris', null);
  // in palio
  ctx.textAlign = 'center'; ctx.fillStyle = dim(0.6); font(ctx, 34, 'InterM');
  ctx.fillText(bet ? `In palio ${fmt(bet * 2)} stelle` : 'Partita amichevole', W / 2, 180); ctx.textAlign = 'left';
  const player = async (p, mark, cx) => {
    const done = winner || draw;
    const s = done ? (draw ? { text: 'Pari', color: dim(0.8) } : winner === mark ? { text: 'Vince', color: GREEN } : { text: 'Perde', color: dim(0.6) })
      : turn === mark ? { text: 'Tocca a lui/lei', color: GOLD } : { text: 'Aspetta', color: dim(0.5) };
    await avatar(ctx, p.avatar, p.name, cx - 150, 300, 70, mark === 'x' ? BLUE : PINK);
    ctx.fillStyle = WHITE; shrink(ctx, plainName(p.name), 250, 44, 26, 'InterS'); ctx.fillText(fit(ctx, plainName(p.name), 250), cx - 60, 290);
    ctx.fillStyle = s.color; font(ctx, 32, 'InterS'); ctx.fillText(s.text, cx - 60, 340);
  };
  await player(x, 'x', W / 2 - 220);
  await player(o, 'o', W / 2 + 330);
  // griglia
  const size = 860, gx = (W - size) / 2, gy = 450, cell = size / 3;
  ctx.save(); ctx.shadowColor = 'rgba(124,92,255,0.4)'; ctx.shadowBlur = 80; rr(ctx, gx, gy, size, size, 60); ctx.fillStyle = '#14132a'; ctx.fill(); ctx.restore();
  for (let i = 0; i < 9; i++) {
    const cx = gx + (i % 3) * cell, cy = gy + Math.floor(i / 3) * cell;
    rr(ctx, cx + 14, cy + 14, cell - 28, cell - 28, 36); ctx.fillStyle = line?.includes(i) ? 'rgba(61,220,132,0.14)' : 'rgba(255,255,255,0.04)'; ctx.fill();
    const mx = cx + cell / 2, my = cy + cell / 2, r = cell * 0.27;
    if (board[i] === 'x') {
      ctx.save(); ctx.shadowColor = BLUE; ctx.shadowBlur = 30; ctx.strokeStyle = BLUE; ctx.lineWidth = 30; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx - r, my - r); ctx.lineTo(mx + r, my + r); ctx.moveTo(mx + r, my - r); ctx.lineTo(mx - r, my + r); ctx.stroke(); ctx.restore();
    } else if (board[i] === 'o') {
      ctx.save(); ctx.shadowColor = PINK; ctx.shadowBlur = 30; ctx.strokeStyle = PINK; ctx.lineWidth = 30;
      ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.stroke(); ctx.restore();
    } else {
      ctx.textAlign = 'center'; ctx.fillStyle = dim(0.12); font(ctx, 60, 'MontX'); ctx.fillText(String(i + 1), mx, my + 22); ctx.textAlign = 'left';
    }
  }
  return encode(c);
}

// Forziere in chat: chiuso con il premio scritto, poi aperto con chi l'ha preso.
function chest(ctx, cx, cy, s, open) {
  const w = s, h = s * 0.62, x = cx - w / 2, y = cy - h / 2 + s * 0.08;
  if (open) {
    const g = ctx.createRadialGradient(cx, y, 10, cx, y, s * 0.9);
    g.addColorStop(0, 'rgba(255,220,110,0.75)'); g.addColorStop(1, 'rgba(255,220,110,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - s, y - s, s * 2, s * 1.6);
  }
  const gold = (y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#ffd66b'); g.addColorStop(1, '#e08f1a'); return g; };
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
  rr(ctx, x, y, w, h, s * 0.08); ctx.fillStyle = gold(y, y + h); ctx.fill(); ctx.restore();
  // coperchio
  if (open) {
    // coperchio aperto all'indietro (più scuro, attaccato al baule) e le stelle che escono
    ctx.beginPath(); ctx.moveTo(x + s * 0.02, y + 2); ctx.lineTo(x + s * 0.1, y - s * 0.32); ctx.lineTo(x + w - s * 0.1, y - s * 0.32); ctx.lineTo(x + w - s * 0.02, y + 2); ctx.closePath();
    ctx.fillStyle = '#a8620c'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + s * 0.08, y - s * 0.02); ctx.lineTo(x + s * 0.14, y - s * 0.26); ctx.lineTo(x + w - s * 0.14, y - s * 0.26); ctx.lineTo(x + w - s * 0.08, y - s * 0.02); ctx.closePath();
    ctx.fillStyle = '#5a2e00'; ctx.fill();
    const glow = ctx.createLinearGradient(0, y - s * 0.26, 0, y); glow.addColorStop(0, 'rgba(255,230,140,0)'); glow.addColorStop(1, 'rgba(255,230,140,0.9)');
    ctx.fillStyle = glow; ctx.fill();
    [[-0.42, -0.36, 0.05], [-0.22, -0.44, 0.07], [0.02, -0.47, 0.06], [0.24, -0.43, 0.07], [0.44, -0.35, 0.05]].forEach(([a, b, r]) => star(ctx, cx + a * s, y + b * s, r * s));
  }
  else { rr(ctx, x - s * 0.02, y - s * 0.3, w + s * 0.04, s * 0.36, [s * 0.18, s * 0.18, s * 0.04, s * 0.04]); ctx.fillStyle = gold(y - s * 0.3, y + s * 0.06); ctx.fill(); }
  // fasce scure e serratura
  ctx.fillStyle = 'rgba(120,60,0,0.45)';
  ctx.fillRect(x + w * 0.18, y - (open ? 0 : s * 0.3), w * 0.07, h + (open ? 0 : s * 0.3));
  ctx.fillRect(x + w * 0.75, y - (open ? 0 : s * 0.3), w * 0.07, h + (open ? 0 : s * 0.3));
  ctx.fillRect(x, y + h * 0.18, w, s * 0.035);
  rr(ctx, cx - s * 0.09, y - s * 0.02, s * 0.18, s * 0.2, s * 0.04); ctx.fillStyle = '#7a3f00'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, y + s * 0.07, s * 0.03, 0, 7); ctx.fillStyle = '#ffd66b'; ctx.fill();
}

export async function chestCard({ amount, winner = null, expired = false }) {
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  stage(ctx, { look: 'gold', dome: 560, burst: winner ? 860 : null });
  topBar(ctx, 'Forziere', null);
  ctx.textAlign = 'center';
  ctx.fillStyle = dim(0.6); font(ctx, 38, 'InterM'); ctx.fillText(winner ? 'Il forziere è stato aperto' : expired ? 'Nessuno l\'ha aperto in tempo' : 'È comparso un forziere!', W / 2, 220);
  ctx.fillStyle = GOLD; font(ctx, 170, 'InterS'); ctx.fillText(`+${fmt(amount)}`, W / 2, 400);
  ctx.fillStyle = dim(0.7); font(ctx, 40, 'InterM'); ctx.fillText('stelle', W / 2, 460);
  ctx.textAlign = 'left';
  chest(ctx, W / 2, 880, 520, !!winner);
  if (winner) {
    await avatar(ctx, winner.avatar, winner.name, W / 2 - 200, 1210, 60, GREEN);
    ctx.fillStyle = WHITE; shrink(ctx, plainName(winner.name), 400, 50, 28, 'InterS'); ctx.fillText(fit(ctx, plainName(winner.name), 400), W / 2 - 120, 1200);
    ctx.fillStyle = GREEN; font(ctx, 34, 'InterS'); ctx.fillText('l\'ha aperto per primo/a', W / 2 - 120, 1248);
  } else if (!expired) {
    pill(ctx, 'Il primo che lo apre vince', W / 2, 1220, { color: WHITE, size: 40, solid: ['#ffb547', '#e2821b'], padX: 50 });
  }
  return encode(c);
}
