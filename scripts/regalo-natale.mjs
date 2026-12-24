// Disegna le grafiche del regalo di Natale e le salva in assets/natale/.
// Sono file già pronti: quando tutti aprono il pacco insieme il bot deve solo
// mandarli, senza disegnare niente (sul piano gratuito la potenza è poca).
// Uso: DISCORD_TOKEN=x CLIENT_ID=1 GUILD_ID=g node scripts/regalo-natale.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { topicIcon, verticalInfo, VH, VW } from '../src/lib/cards.js';
import { decorate } from '../src/lib/season.js';
import { PRIZES } from '../src/lib/gift.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets/natale');
fs.mkdirSync(OUT, { recursive: true });
const fmt = (n) => Number(n).toLocaleString('it-IT', { useGrouping: 'always' });

// Gli stessi colori della mascotte: contorno viola scuro, rosso, verde e bianco.
const INK = '#371a46', WHITE = '#fafcfa', SHADE = '#c3bacb';
const RED = ['#ff252a', '#ca2436'], GREEN = ['#31c636', '#1f8f3a'], GOLD = ['#ffd45c', '#e39a1c'], VIOLET = ['#a77bff', '#6a3ff0'];

const webp = (c, name, opts) => { fs.writeFileSync(path.join(OUT, name), decorate(c, opts).encodeSync('webp', 92)); console.log('✓', name); };

// ─── La mascotte con il cappello ──────────────────────────────────────────

async function mascot() {
  const m = await loadImage(path.join(ROOT, 'assets/mascotte/regalo.png'));
  const up = 255;
  const c = createCanvas(800, m.height + up), x = c.getContext('2d');
  x.translate(0, up); x.lineJoin = 'round'; x.lineCap = 'round';
  x.drawImage(m, 0, 0);
  const cx = 470, cy = 222, r = 234, from = -2.42, to = -0.8; // il casco è un cerchio: il cappello lo segue
  const cone = () => {
    x.beginPath(); x.moveTo(322, 52);
    x.bezierCurveTo(330, -78, 420, -205, 556, -206); x.bezierCurveTo(664, -206, 728, -140, 722, -50);
    x.bezierCurveTo(700, -104, 656, -128, 604, -112); x.bezierCurveTo(622, -70, 626, -10, 618, 40);
    x.arc(cx, cy, r, to, from, true); x.closePath();
  };
  cone(); x.strokeStyle = INK; x.lineWidth = 24; x.stroke();
  cone(); x.fillStyle = RED[0]; x.fill();
  x.save(); cone(); x.clip();
  x.beginPath(); x.moveTo(722, -50); x.bezierCurveTo(700, -104, 656, -128, 604, -112); x.bezierCurveTo(622, -70, 626, -10, 618, 60);
  x.lineTo(500, 60); x.bezierCurveTo(560, 0, 560, -90, 520, -150); x.bezierCurveTo(600, -170, 680, -150, 722, -50); x.closePath();
  x.fillStyle = RED[1]; x.fill();
  x.globalAlpha = 0.85; x.beginPath(); x.moveTo(372, -60); x.bezierCurveTo(396, -120, 440, -160, 496, -174);
  x.strokeStyle = '#ff8f92'; x.lineWidth = 15; x.stroke(); x.restore();
  x.beginPath(); x.moveTo(604, -112); x.bezierCurveTo(588, -106, 572, -98, 560, -84); x.strokeStyle = INK; x.lineWidth = 9; x.stroke();
  // bordo di pelo
  const band = (radius, color, width) => { x.beginPath(); x.arc(cx, cy, radius, from, to); x.strokeStyle = color; x.lineWidth = width; x.stroke(); };
  band(r, INK, 88); band(r, WHITE, 64); band(r - 22, SHADE, 16);
  // pompon
  x.beginPath(); x.arc(724, -30, 50, 0, 7); x.fillStyle = INK; x.fill();
  x.beginPath(); x.arc(724, -30, 38, 0, 7); x.fillStyle = SHADE; x.fill();
  x.save(); x.beginPath(); x.arc(724, -30, 38, 0, 7); x.clip(); x.beginPath(); x.arc(715, -40, 38, 0, 7); x.fillStyle = WHITE; x.fill(); x.restore();
  fs.writeFileSync(path.join(ROOT, 'assets/mascotte/natale.png'), c.toBuffer('image/png'));
  return loadImage(c.toBuffer('image/png'));
}

// ─── Pezzi in comune ──────────────────────────────────────────────────────

const glow = (x, cx, cy, r, rgb, a) => { const g = x.createRadialGradient(cx, cy, 10, cx, cy, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, VW, VH); };
const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)).join();
function sheet(main, second) {
  const c = createCanvas(VW, VH), x = c.getContext('2d');
  x.fillStyle = '#07070b'; x.fillRect(0, 0, VW, VH);
  // la stessa griglia leggera delle altre grafiche
  x.strokeStyle = 'rgba(255,255,255,0.028)'; x.lineWidth = 1;
  for (let k = 60; k < VW; k += 60) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, VH); x.stroke(); }
  for (let k = 60; k < VH; k += 60) { x.beginPath(); x.moveTo(0, k); x.lineTo(VW, k); x.stroke(); }
  glow(x, VW / 2, 620, 760, rgb(main), 0.42); glow(x, VW, VH, 720, rgb(second), 0.3); glow(x, 0, VH, 560, rgb(second), 0.18);
  x.textAlign = 'center'; x.lineJoin = 'round'; x.lineCap = 'round';
  return [c, x];
}
function text(x, value, y, size, family, fill, max = VW - 140) {
  let s = size;
  for (; s > 26; s -= 2) { x.font = `${s}px ${family}`; if (x.measureText(value).width <= max) break; }
  x.fillStyle = fill; x.fillText(value, VW / 2, y);
}
const vertical = (x, [a, b], y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

// Stella in stile adesivo, con il contorno della mascotte.
function star(x, cx, cy, r, turn = 0, colors = GOLD) {
  x.save(); x.translate(cx, cy); x.rotate(turn);
  const path_ = (k) => { x.beginPath(); for (let i = 0; i < 10; i++) { const q = (i % 2 ? 0.5 : 1) * r * k, a = -Math.PI / 2 + (i * Math.PI) / 5; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); };
  path_(1); x.strokeStyle = INK; x.lineWidth = Math.max(8, r * 0.34); x.stroke();
  x.fillStyle = vertical(x, colors, -r, r); x.fill();
  x.strokeStyle = colors[0]; x.lineWidth = Math.max(3, r * 0.1); x.stroke();
  x.beginPath(); x.arc(-r * 0.2, -r * 0.24, r * 0.12, 0, 7); x.fillStyle = 'rgba(255,255,255,0.75)'; x.fill();
  x.restore();
}

// Il pacco aperto: scatola, coperchio che vola via con il fiocco e stelle che escono.
function openBox(x, cx, base, w, box, ribbon, stars) {
  const h = w * 0.72, left = cx - w / 2, top = base - h, line = w * 0.034;
  const outline = (draw, fill) => { x.beginPath(); draw(); x.strokeStyle = INK; x.lineWidth = line * 2; x.stroke(); x.fillStyle = fill; x.fill(); };
  // luce che esce dalla scatola
  const beam = x.createLinearGradient(0, top - w * 1.05, 0, top + 20); beam.addColorStop(0, 'rgba(255,222,120,0)'); beam.addColorStop(1, 'rgba(255,222,120,0.55)');
  x.beginPath(); x.moveTo(left + 30, top + 10); x.lineTo(left - w * 0.28, top - w * 1.05); x.lineTo(left + w * 1.28, top - w * 1.05); x.lineTo(left + w - 30, top + 10); x.closePath(); x.fillStyle = beam; x.fill();
  const halo = x.createRadialGradient(cx, top, 10, cx, top, w * 0.8); halo.addColorStop(0, 'rgba(255,230,140,0.8)'); halo.addColorStop(1, 'rgba(255,230,140,0)');
  x.fillStyle = halo; x.fillRect(cx - w, top - w, w * 2, w * 1.5);
  // ombra a terra
  x.save(); x.globalAlpha = 0.45; x.fillStyle = '#000'; x.beginPath(); x.ellipse(cx, base + 14, w * 0.62, w * 0.07, 0, 0, 7); x.fill(); x.restore();
  // interno
  outline(() => { x.moveTo(left + 6, top + 18); x.lineTo(left + w * 0.08, top - w * 0.1); x.lineTo(left + w * 0.92, top - w * 0.1); x.lineTo(left + w - 6, top + 18); x.closePath(); }, '#4a1424');
  const inner = x.createLinearGradient(0, top - w * 0.1, 0, top + 18); inner.addColorStop(0, 'rgba(255,214,107,0.15)'); inner.addColorStop(1, 'rgba(255,230,140,0.95)'); x.fillStyle = inner; x.fill();
  // stelle dietro il bordo
  for (const [dx, dy, r, t] of stars.filter((q) => q[4])) star(x, cx + dx * w, top + dy * w, r * w, t);
  // scatola
  outline(() => x.roundRect(left, top, w, h, w * 0.035), vertical(x, box, top, base));
  x.save(); x.beginPath(); x.roundRect(left, top, w, h, w * 0.035); x.clip();
  x.fillStyle = box[1]; x.fillRect(left, base - h * 0.2, w, h * 0.2);
  x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(left, top, w, h * 0.07);
  x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.roundRect(left + w * 0.06, top + h * 0.15, w * 0.05, h * 0.36, w * 0.025); x.fill();
  // nastro
  const rw = w * 0.2; x.fillStyle = ribbon[0]; x.fillRect(cx - rw / 2, top, rw, h); x.fillStyle = ribbon[1]; x.fillRect(cx - rw / 2, base - h * 0.2, rw, h * 0.2);
  x.strokeStyle = INK; x.lineWidth = line * 0.8; x.beginPath(); x.moveTo(cx - rw / 2, top); x.lineTo(cx - rw / 2, base); x.moveTo(cx + rw / 2, top); x.lineTo(cx + rw / 2, base); x.stroke();
  x.restore();
  // coperchio in volo
  x.save(); x.translate(cx + w * 0.47, top - w * 0.45); x.rotate(0.42);
  const lw = w * 1.02, lh = w * 0.22;
  const bow = (s) => outline(() => { x.moveTo(0, -lh / 2); x.bezierCurveTo(s * w * 0.06, -lh * 1.7, s * w * 0.34, -lh * 1.75, s * w * 0.31, -lh * 0.95); x.bezierCurveTo(s * w * 0.29, -lh * 0.55, s * w * 0.12, -lh * 0.5, 0, -lh / 2); }, ribbon[0]);
  bow(-1); bow(1);
  outline(() => x.roundRect(-lw / 2, -lh / 2, lw, lh, w * 0.035), box[0]);
  x.save(); x.beginPath(); x.roundRect(-lw / 2, -lh / 2, lw, lh, w * 0.035); x.clip(); x.fillStyle = box[1]; x.fillRect(-lw / 2, lh * 0.18, lw, lh);
  x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.ellipse(lw * 0.3, -lh * 0.2, lw * 0.09, lh * 0.12, 0, 0, 7); x.fill();
  x.fillStyle = ribbon[0]; x.fillRect(-w * 0.1, -lh / 2, w * 0.2, lh); x.strokeStyle = INK; x.lineWidth = line * 0.8; x.strokeRect(-w * 0.1, -lh, w * 0.2, lh * 2); x.restore();
  outline(() => x.arc(0, -lh * 0.62, w * 0.045, 0, 7), ribbon[1]);
  x.restore();
  for (const [dx, dy, r, t] of stars.filter((q) => !q[4])) star(x, cx + dx * w, top + dy * w, r * w, t);
}

// ─── Le grafiche ──────────────────────────────────────────────────────────

async function cover(m) {
  const [c, x] = sheet('#ff3045', '#1f8f3a');
  const logo = await loadImage(path.join(ROOT, 'assets/logo-bianco.png'));
  const lh = 92, lw = (logo.width * lh) / logo.height; x.drawImage(logo, VW / 2 - lw / 2, 92, lw, lh);
  const h = 800, w = (m.width * h) / m.height, mx = VW / 2 - w * 0.54, my = 205;
  // stelle attorno alla mascotte
  for (const [sx, sy, r, t] of [[150, 420, 34, -0.3], [215, 610, 22, 0.4], [118, 770, 28, 0.2], [945, 470, 30, 0.3], [885, 655, 24, -0.4], [965, 830, 34, 0.1], [240, 300, 18, 0.2], [860, 300, 18, -0.2]]) star(x, sx, sy, r, t);
  x.save(); x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 60; x.shadowOffsetY = 18; x.drawImage(m, mx, my, w, h); x.restore();
  text(x, 'Buon Natale', 1130, 150, 'MontX', '#ffffff');
  text(x, 'C\'è un pacco per te', 1222, 70, 'MontX', '#ff7b86');
  text(x, 'Aprilo qui sotto: dentro ci sono le stelle', 1300, 42, 'InterM', 'rgba(255,255,255,0.68)');
  webp(c, 'annuncio-1.webp');
}

async function info() {
  const png = await verticalInfo({
    colors: ['#ff7b86', '#d91f3c'], heading: 'IL TUO REGALO',
    rows: [
      { icon: 'gift', colors: ['#ff6b7d', '#d91f3c'], title: 'Apri il regalo', text: `Uno a testa: da ${fmt(PRIZES[0].stars)} a ${fmt(PRIZES.at(-1).stars)} stelle.` },
      { icon: 'chat', colors: ['#5ef0b0', '#1fae74'], title: 'Auguri in general', text: 'Passa a salutare: il pulsante ti porta lì.' },
      { icon: 'bell', colors: ['#6f7bff', '#4752e0'], title: 'Avvisami in privato', text: 'Il bot ti scrive solo quando c\'è un evento importante. Lo spegni quando vuoi.' },
    ],
    factsHeading: 'DA SAPERE',
    facts: [
      { icon: 'clock', colors: ['#ffe08a', '#e09a1f'], text: 'Si apre fino a tutto il 26 dicembre' },
      { icon: 'sparkle', colors: ['#d38bff', '#8a3fe0'], text: `1 pacco su 100 è il super pacco da ${fmt(PRIZES.at(-1).stars)} stelle` },
    ],
    footer: 'Buone feste da tutto lo staff di Endless',
  });
  const img = await loadImage(png), c = createCanvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0);
  fs.writeFileSync(path.join(OUT, 'annuncio-2.webp'), c.encodeSync('webp', 92)); console.log('✓ annuncio-2.webp'); // verticalInfo l'ha già decorata
}

// Stelle attorno al pacco: [x, y, raggio, rotazione, dietro il bordo?], in proporzione alla scatola.
const FEW = [[-0.3, -0.12, 0.085, -0.3, true], [0.02, -0.2, 0.11, 0.2, true], [0.3, -0.1, 0.08, 0.4, true], [-0.5, -0.4, 0.07, 0.3], [-0.2, -0.54, 0.085, -0.2]];
const MORE = [...FEW, [-0.74, -0.2, 0.055, 0.5], [-0.62, -0.68, 0.06, -0.4], [0.02, -0.72, 0.05, 0.3]];
const MANY = [...MORE, [-0.92, -0.5, 0.07, -0.2], [0.88, 0.02, 0.07, 0.3], [-0.84, 0.16, 0.05, 0.2], [0.8, 0.36, 0.055, -0.3], [-0.34, -0.76, 0.045, 0.6]];
const LOOKS = {
  regalo: { name: 'PACCO REGALO', box: RED, ribbon: GREEN, glow: ['#ff3045', '#1f8f3a'], pill: ['#ff6b7d', '#d91f3c'], stars: FEW },
  grande: { name: 'PACCO GRANDE', box: GREEN, ribbon: RED, glow: ['#2fbf5a', '#d91f3c'], pill: ['#5ef0b0', '#1fae74'], stars: MORE },
  oro: { name: 'PACCO D\'ORO', box: GOLD, ribbon: RED, glow: ['#ffb52e', '#d91f3c'], pill: ['#ffe08a', '#e09a1f'], dark: true, stars: MORE },
  leggendario: { name: 'PACCO LEGGENDARIO', box: VIOLET, ribbon: GOLD, glow: ['#8a5cff', '#e09a1f'], pill: ['#c9a7ff', '#7b4dff'], stars: MANY },
  super: { name: 'SUPER PACCO', box: GOLD, ribbon: VIOLET, glow: ['#ffc83d', '#8a3fe0'], pill: ['#ff8ad8', '#8a3fe0'], stars: MANY, note: 'Esce 1 volta su 100: che fortuna!' },
};

function opened({ stars: amount, look }) {
  const L = LOOKS[look];
  const [c, x] = sheet(L.glow[0], L.glow[1]);
  text(x, 'BUON NATALE!', 170, 62, 'MontX', '#ffffff');
  // quante stelle
  const label = `+${fmt(amount)}`, size = 180;
  x.font = `${size}px MontX`; const tw = x.measureText(label).width, ss = size * 0.74, left = VW / 2 - (tw + 26 + ss) / 2;
  x.save(); x.shadowColor = 'rgba(255,190,60,0.5)'; x.shadowBlur = 44; x.textAlign = 'left'; x.fillStyle = vertical(x, GOLD, 210, 370); x.fillText(label, left, 365); x.restore();
  topicIcon(x, 'star', left + tw + 26 + ss / 2, 365 - size * 0.36, ss, GOLD[0]);
  // che pacco è
  x.font = '38px MontB'; const pw = x.measureText(L.name).width + 84;
  const g = x.createLinearGradient(VW / 2 - pw / 2, 0, VW / 2 + pw / 2, 0); g.addColorStop(0, L.pill[0]); g.addColorStop(1, L.pill[1]);
  x.beginPath(); x.roundRect(VW / 2 - pw / 2, 420, pw, 76, 38); x.fillStyle = g; x.fill();
  x.fillStyle = L.dark ? '#33210a' : '#ffffff'; x.fillText(L.name, VW / 2, 471);
  openBox(x, VW / 2 - 10, 1212, 430, L.box, L.ribbon, L.stars);
  text(x, L.note ?? 'Le stelle sono già nel tuo saldo', 1312, 42, 'InterM', 'rgba(255,255,255,0.72)');
  webp(c, `pacco-${amount}.webp`);
}

const m = await mascot();
await cover(m);
await info();
for (const p of PRIZES) opened(p);
process.exit(0);
