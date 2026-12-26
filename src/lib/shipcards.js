// Le grafiche del gioco delle astronavi: plancia, mappa dei pianeti, stazione e
// classifica. Stesso spazio e stesse navi di space.js, in verticale come tutto il server.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { topicIcon, VH, VW } from './cards.js'; // registra anche i caratteri
import { decorate } from './season.js';
import { backdrop, drawPlanet, drawShip, horizon, INK, PLANETS, rays, rgba, sky, sparkle } from './space.js';
import { costOf, fmt, MAX, MODULES, PAINT_NAMES, PAINT_TIER, PER_STAR, PLANET_BONUS, RANKS, ROUTE } from './ships.js';

const W = VW, H = VH, WHITE = '#ffffff', GOLD = ['#ffe68a', '#f0a51f'], ICE = ['#c9fbff', '#35c7f0'];
const dim = (a) => `rgba(255,255,255,${a})`;
const encode = (c) => decorate(c).encode('webp', 100); // qualità piena: con meno si vedono i quadretti sul cielo scuro
const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets');
const images = new Map(); // logo e mascotte: si caricano una volta sola
const asset = async (file) => { if (!images.has(file)) images.set(file, await loadImage(path.join(ASSETS, file)).catch(() => null)); return images.get(file); };
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const grad = (ctx, x0, y0, x1, y1, [a, b]) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
function text(ctx, value, x, y, size, family, fill, max = Infinity, min = 20) {
  let s = size; ctx.font = `${s}px ${family}`;
  while (s > min && ctx.measureText(value).width > max) ctx.font = `${--s}px ${family}`;
  let t = String(value); while (t.length > 2 && ctx.measureText(t).width > max) t = `${t.slice(0, -2)}…`;
  ctx.fillStyle = fill; ctx.fillText(t, x, y); return ctx.measureText(t).width;
}
const plain = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim() || 'Pilota';
const box = (ctx, x, y, w, h, r = 40, fill = 'rgba(12,10,28,0.78)', edge = 0.12) => { rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); rr(ctx, x + 1, y + 1, w - 2, h - 2, r); ctx.strokeStyle = dim(edge); ctx.lineWidth = 2; ctx.stroke(); };
function bar(ctx, x, y, w, h, frac, colors) {
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = dim(0.1); ctx.fill(); if (frac <= 0) return;
  const fw = Math.max(h, w * Math.min(1, frac)); rr(ctx, x, y, fw, h, h / 2); ctx.fillStyle = grad(ctx, x, 0, x + fw, 0, colors); ctx.fill(); rr(ctx, x + 3, y + 3, Math.max(0, fw - 6), h * 0.36, h / 4); ctx.fillStyle = dim(0.28); ctx.fill();
}
// Il cristallo: la risorsa che estrae la nave.
export function crystal(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.lineJoin = 'round';
  const shape = () => { ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(30, -18); ctx.lineTo(22, 34); ctx.lineTo(0, 50); ctx.lineTo(-22, 34); ctx.lineTo(-30, -18); ctx.closePath(); };
  shape(); ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.stroke(); shape(); ctx.fillStyle = grad(ctx, -30, -48, 30, 50, ICE); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(10, -12); ctx.lineTo(0, 50); ctx.lineTo(-22, 34); ctx.lineTo(-30, -18); ctx.closePath(); ctx.fillStyle = dim(0.35); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-30, -18); ctx.lineTo(10, -12); ctx.lineTo(30, -18); ctx.strokeStyle = 'rgba(20,90,140,0.45)'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
}
const icon = (ctx, kind, colors, x, y, s) => { ctx.beginPath(); ctx.arc(x, y, s / 2 + 5, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, s / 2, 0, 7); ctx.fillStyle = grad(ctx, x - s / 2, y - s / 2, x + s / 2, y + s / 2, colors); ctx.fill(); topicIcon(ctx, kind, x, y, s * 0.56); };
const banner = (ctx, label, y, colors = ['#4df09a', '#1fa863']) => { ctx.font = '40px MontX'; const w = Math.min(W - 120, ctx.measureText(label).width + 90); ctx.save(); ctx.shadowColor = colors[1]; ctx.shadowBlur = 40; rr(ctx, W / 2 - w / 2, y - 38, w, 76, 38); ctx.fillStyle = grad(ctx, W / 2 - w / 2, 0, W / 2 + w / 2, 0, colors); ctx.fill(); ctx.restore(); ctx.textAlign = 'center'; text(ctx, label, W / 2, y + 14, 40, 'MontX', WHITE, w - 50); ctx.textAlign = 'left'; };
export const span = (ms) => { const m = Math.max(1, Math.round(ms / 60_000)), h = Math.floor(m / 60); return h ? `${h} h${m % 60 && h < 10 ? ` ${m % 60} min` : ''}` : `${m} min`; };
const lead = (planet) => [...RANKS].reverse().find((r) => planet >= r.planet)?.name.replace(/^\S+・/, '').replace(/^[^\p{L}]+/u, '') ?? 'Cadetto';

// ─── La plancia ───────────────────────────────────────────────────────────

// d: { owner, ship, pending: {amount, capacity, rate, fullAt, full}, now, stars, note, costs }
export async function shipCard(d) {
  const { ship, pending, now } = d, c = createCanvas(W, H), ctx = c.getContext('2d'), here = ROUTE[ship.planet], P = PLANETS[here.key], trip = ship.trip_to != null, dest = trip ? ROUTE[ship.trip_to] : null;
  backdrop(ctx, `nave:${ship.planet}:${ship.trip_to}`, W, H, (x) => {
    sky(x, W, H, { colors: trip ? PLANETS[dest.key].sky : P.sky, seed: 20 + ship.planet });
    if (trip) {
      // in viaggio: la nave corre verso il pianeta
      drawPlanet(x, dest.key, W - 176, 440, 112);
      x.save(); x.strokeStyle = dim(0.16); x.lineWidth = 5; x.lineCap = 'round'; for (let k = 0; k < 16; k++) { const px = (k * 197) % W, py = 290 + ((k * 131) % 460), l = 50 + (k % 4) * 34; x.beginPath(); x.moveTo(px, py); x.lineTo(px - l, py + l * 0.72); x.stroke(); } x.restore();
    } else {
      drawPlanet(x, (ROUTE[ship.planet + 1] ?? ROUTE[5]).key, W - 130, 330, 46);
      horizon(x, W, H, { y: 650, colors: P.surface, rim: P.rim, seed: 5 + ship.planet });
      x.save(); x.globalAlpha = 0.4; x.fillStyle = '#000'; x.beginPath(); x.ellipse(W / 2, 726, 170, 24, 0, 0, 7); x.fill(); x.restore();
    }
  });
  if (trip) drawShip(ctx, 400, 520, 320, { ...ship, thrust: 1.15, angle: 0.92 }); else drawShip(ctx, W / 2, 492, 362, { ...ship, thrust: 0 });
  // nome della nave e comandante
  ctx.textAlign = 'center'; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 24;
  text(ctx, ship.name ?? `La nave di ${plain(d.owner)}`, W / 2, 128, 76, 'MontX', WHITE, W - 130, 40); ctx.restore();
  text(ctx, `${lead(ship.planet)} ${plain(d.owner)} · livello ${d.level}`, W / 2, 180, 34, 'InterS', dim(0.75), W - 160);
  const place = trip ? `In viaggio per ${dest.name}` : here.key === 'terra' ? 'Pronta a partire dalla Terra' : `Atterrata ${here.on}`;
  ctx.font = '34px InterS'; const pw = ctx.measureText(place).width + 96; rr(ctx, W / 2 - pw / 2, 206, pw, 62, 31); ctx.fillStyle = 'rgba(12,10,28,0.72)'; ctx.fill(); ctx.strokeStyle = rgba(trip ? '#ffb547' : P.rim, 0.75); ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2 - pw / 2 + 36, 237, 9, 0, 7); ctx.fillStyle = trip ? '#ffb547' : P.rim; ctx.fill(); text(ctx, place, W / 2 + 14, 249, 34, 'InterS', WHITE); ctx.textAlign = 'left';
  if (d.note) banner(ctx, d.note, 716);
  // in alto quello che hai (cristalli e stelle), sotto la stiva che si riempie o il viaggio
  const y = 772; box(ctx, 50, y, W - 100, 212, 48);
  crystal(ctx, 112, y + 60, 74); text(ctx, fmt(ship.crystals), 168, y + 84, 70, 'MontX', WHITE, 360, 40);
  ctx.textAlign = 'right'; const sw = text(ctx, fmt(d.stars), W - 90, y + 84, 70, 'MontX', GOLD[0], 350, 36); ctx.textAlign = 'left'; topicIcon(ctx, 'star', W - 90 - sw - 46, y + 60, 62, GOLD[0]);
  const hold = `${fmt(pending.amount)}/${fmt(pending.capacity)}`, rw = text(ctx, `+${fmt(Math.round(pending.rate))} l'ora`, 90, y + 142, 34, 'MontB', '#8df0ff');
  text(ctx, trip ? ` · in stiva ${hold}` : pending.full ? ' · stiva piena: raccogli!' : ` · piena tra ${span(pending.fullAt - now)}`, 90 + rw, y + 142, 32, 'InterS', pending.full ? '#ffcf4a' : dim(0.7));
  ctx.textAlign = 'right'; text(ctx, trip ? `arrivo tra ${span(ship.trip_until - now)}` : hold, W - 90, y + 142, 34, 'MontB', trip ? '#ffcf4a' : dim(0.9)); ctx.textAlign = 'left';
  if (trip) bar(ctx, 90, y + 164, W - 180, 26, (now - ship.trip_from) / (ship.trip_until - ship.trip_from), ['#ffd45c', '#ff7a3d']); else bar(ctx, 90, y + 164, W - 180, 26, pending.amount / Math.max(1, pending.capacity), ICE);
  // i quattro pezzi
  const tw = (W - 100 - 22) / 2, th = 168; Object.entries(MODULES).forEach(([k, m], i) => {
    const x = 50 + (i % 2) * (tw + 22), ty = 1004 + Math.floor(i / 2) * (th + 20), cost = costOf(k, ship[k]);
    box(ctx, x, ty, tw, th, 40); icon(ctx, m.icon, m.colors, x + 72, ty + 62, 84);
    text(ctx, m.name, x + 134, ty + 56, 40, 'MontX', WHITE, 210); text(ctx, ship[k] >= MAX ? 'al massimo' : `livello ${ship[k]}`, x + 134, ty + 96, 30, 'InterS', dim(0.65));
    ctx.textAlign = 'right'; if (cost) { const cw = text(ctx, fmt(cost), x + tw - 30, ty + 58, 36, 'MontB', d.stars >= cost ? GOLD[0] : dim(0.45)); topicIcon(ctx, 'star', x + tw - 30 - cw - 26, ty + 46, 32, d.stars >= cost ? GOLD[0] : dim(0.45)); } else topicIcon(ctx, 'check', x + tw - 58, ty + 48, 46, '#4df09a'); ctx.textAlign = 'left';
    for (let n = 0; n < MAX; n++) { const s = (tw - 60 - 9 * 7) / MAX; rr(ctx, x + 30 + n * (s + 7), ty + 126, s, 18, 7); ctx.fillStyle = n < ship[k] ? grad(ctx, x, 0, x + tw, 0, m.colors) : dim(0.12); ctx.fill(); }
  });
  return encode(c);
}

// ─── La mappa ─────────────────────────────────────────────────────────────

// have: i cristalli che ha (stiva compresa) · time: quanto dura il viaggio, o quanto manca se è già partito
export async function mapCard({ ship, next, have, time }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), trip = ship.trip_to != null;
  backdrop(ctx, `mappa:${next?.key ?? 'endless'}`, W, H, (x) => sky(x, W, H, { colors: PLANETS[next?.key ?? 'endless'].sky, seed: 42 }));
  ctx.textAlign = 'center'; text(ctx, 'LA ROTTA', W / 2, 118, 64, 'MontX', '#cdbcff'); text(ctx, `Ogni pianeta raggiunto: +${PLANET_BONUS}% di cristalli per sempre`, W / 2, 168, 32, 'InterS', dim(0.65)); ctx.textAlign = 'left';
  // il percorso a serpentina: 4, 4 e 3 pianeti
  const spots = ROUTE.map((_, k) => { const row = Math.floor(k / 4), col = row % 2 ? 3 - (k % 4) : k % 4; return [150 + col * 260, 300 + row * 232]; });
  ctx.lineCap = 'round'; for (let k = 1; k < spots.length; k++) { ctx.beginPath(); ctx.moveTo(...spots[k - 1]); ctx.lineTo(...spots[k]); ctx.setLineDash(k <= ship.planet ? [] : [6, 22]); ctx.strokeStyle = k <= ship.planet ? '#4df09a' : dim(0.35); ctx.lineWidth = k <= ship.planet ? 10 : 7; ctx.stroke(); } ctx.setLineDash([]);
  ROUTE.forEach((p, k) => {
    const [x, y] = spots[k], done = k <= ship.planet, isNext = k === ship.planet + 1;
    if (isNext) { ctx.save(); ctx.shadowColor = '#ffcf4a'; ctx.shadowBlur = 40; ctx.beginPath(); ctx.arc(x, y, 84, 0, 7); ctx.strokeStyle = '#ffcf4a'; ctx.lineWidth = 7; ctx.stroke(); ctx.restore(); }
    ctx.save(); if (!done && !isNext) ctx.globalAlpha = 0.42; drawPlanet(ctx, p.key, x, y, 54, { glow: done || isNext }); ctx.restore();
    if (k === ship.planet) drawShip(ctx, x + 48, y - 58, 92, { color: ship.color, drill: ship.drill, engine: 1, cargo: 1, radar: 1, thrust: 0, angle: 0.3 });
    ctx.textAlign = 'center'; text(ctx, p.name, x, y + 116, 32, 'MontB', done ? WHITE : isNext ? '#ffdf7a' : dim(0.5), 236); ctx.textAlign = 'left';
  });
  // la prossima tappa
  const y = 960; box(ctx, 50, y, W - 100, 384, 52);
  if (!next) { ctx.textAlign = 'center'; text(ctx, 'Hai raggiunto tutti i pianeti!', W / 2, y + 150, 62, 'MontX', '#ffdf7a'); text(ctx, 'Ora la Stazione Endless ha bisogno dei tuoi cristalli', W / 2, y + 220, 36, 'InterM', dim(0.75), W - 180); ctx.textAlign = 'left'; return encode(c); }
  drawPlanet(ctx, next.key, 182, y + 132, 78); text(ctx, trip ? 'IN VIAGGIO PER' : 'PROSSIMA TAPPA', 322, y + 82, 30, 'MontX', '#ffcf4a'); text(ctx, next.name, 322, y + 154, 66, 'MontX', WHITE, 440, 40);
  ctx.textAlign = 'right'; text(ctx, `+${fmt(next.stars)}`, W - 150, y + 146, 56, 'MontX', GOLD[0]); topicIcon(ctx, 'star', W - 112, y + 126, 48, GOLD[0]); ctx.textAlign = 'left';
  const engineOk = trip || ship.engine >= next.engine, fuelOk = trip || have >= next.fuel;
  const cells = [['flame', MODULES.engine.colors, `Motore ${next.engine}`, engineOk ? 'ce l\'hai' : `il tuo è al ${ship.engine}`, engineOk], [null, ICE, fmt(next.fuel), trip ? 'già a bordo' : fuelOk ? 'bastano' : `ne hai ${fmt(have)}`, fuelOk], ['clock', ['#c9a7ff', '#7b4dff'], time, trip ? 'all\'arrivo' : 'di viaggio', true]];
  cells.forEach(([ic, col, a, b, good], k) => { const x = 90 + k * 312; if (ic) icon(ctx, ic, col, x + 38, y + 288, 72); else crystal(ctx, x + 38, y + 288, 80); text(ctx, a, x + 92, y + 282, 38, 'MontX', WHITE, 206, 24); text(ctx, b, x + 92, y + 322, 29, 'InterS', good ? '#7dffb8' : '#ffb07a', 206); });
  return encode(c);
}

// ─── La Stazione Endless ──────────────────────────────────────────────────

// Cresce con il livello: pannelli, anelli, moduli e luci.
async function drawStation(ctx, x, y, s, level) {
  const logo = await asset('logo-bianco.png');
  const part = (path_, fill, line = 8) => { path_(); ctx.strokeStyle = INK; ctx.lineWidth = line * 2; ctx.lineJoin = 'round'; ctx.stroke(); path_(); ctx.fillStyle = fill; ctx.fill(); };
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 400, s / 400);
  const ring = (rx, ry, w, front, colors) => { ctx.save(); ctx.beginPath(); ctx.rect(-600, front ? 0 : -400, 1200, 400); ctx.clip(); for (const [lw, col] of [[w + 16, INK], [w, colors[1]], [w * 0.45, colors[0]]]) { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
    if (level >= 5) { const n = 16; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, py = Math.sin(a) * ry; if ((py >= 0) !== front) continue; ctx.beginPath(); ctx.arc(Math.cos(a) * rx, py, 6, 0, 7); ctx.fillStyle = k % 2 ? '#ffdf7a' : '#7fe0ff'; ctx.fill(); } } ctx.restore(); };
  const rings = [...(level >= 3 ? [[250, 66, 30, ['#e8ecfb', '#8d93b3']]] : []), ...(level >= 7 ? [[330, 92, 26, ['#d9ccff', '#7a5cff']]] : [])];
  for (const r of rings) ring(...r.slice(0, 3), false, r[3]);
  // bracci e pannelli solari
  const wings = level >= 6 ? 3 : level >= 2 ? 2 : 1;
  for (const d of [-1, 1]) { part(() => rr(ctx, d > 0 ? 40 : -40 - 60 - wings * 96, -9, 60 + wings * 96, 18, 6), '#b9bfd8', 6); for (let k = 0; k < wings; k++) { const px = d * (150 + k * 96); part(() => rr(ctx, px - 40, -62, 80, 124, 8), grad(ctx, 0, -62, 0, 62, ['#5fb7ff', '#2456c9']), 7); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 4; for (const q of [-20, 20]) { ctx.beginPath(); ctx.moveTo(px - 36, q); ctx.lineTo(px + 36, q); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(px, -58); ctx.lineTo(px, 58); ctx.stroke(); } }
  // corpo centrale: torre sopra e sotto
  if (level >= 1) part(() => rr(ctx, -26, -190, 52, 90, 14), '#e8ecfb'); if (level >= 4) part(() => rr(ctx, -34, 96, 68, 96, 16), '#cfd5ea');
  if (level >= 8) for (const d of [-1, 1]) part(() => rr(ctx, d * 70 - 26, 78, 52, 80, 20), grad(ctx, 0, 78, 0, 158, ['#ffc24d', '#e08a1a']));
  part(() => { ctx.beginPath(); ctx.arc(0, 0, 112, 0, 7); }, grad(ctx, -90, -100, 90, 110, ['#ffffff', '#b9b0d6']), 10);
  part(() => { ctx.beginPath(); ctx.arc(0, 0, 74, 0, 7); }, grad(ctx, -60, -70, 60, 70, ['#8a6bff', '#4a3fd6']), 7);
  if (logo) { const h = 92, w = (logo.width * h) / logo.height; ctx.drawImage(logo, -w / 2, -h / 2, w, h); }
  if (level >= 1) { ctx.beginPath(); ctx.moveTo(0, -196); ctx.lineTo(0, -248); ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.stroke(); ctx.save(); ctx.shadowColor = '#ff5ea8'; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(0, -254, 13, 0, 7); ctx.fillStyle = '#ff5ea8'; ctx.fill(); ctx.restore(); }
  for (const r of rings) ring(...r.slice(0, 3), true, r[3]);
  if (level >= 10) for (const [px, py] of [[-210, -170], [220, -150], [-250, 130], [240, 150]]) sparkle(ctx, px, py, 26, '#ffdf7a');
  ctx.restore();
}

// d: { level, crystals, goal, bonus, prize, donors: [{name, donated}], note, celebrate }
export async function stationCard(d) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  backdrop(ctx, 'stazione', W, H, (x) => { sky(x, W, H, { colors: ['#8a6bff', '#36c9ff', '#ff5ea8'], seed: 77 }); drawPlanet(x, 'terra', 150, 690, 76); });
  if (d.celebrate) rays(ctx, W / 2, 470, 760, '#ffdf7a');
  await drawStation(ctx, W / 2, 470, 330, d.level);
  ctx.textAlign = 'center'; text(ctx, 'STAZIONE ENDLESS', W / 2, 122, 66, 'MontX', WHITE, W - 120); text(ctx, d.goal ? `Livello ${d.level} di 10` : 'Completa!', W / 2, 176, 38, 'InterS', '#cdbcff'); ctx.textAlign = 'left';
  if (d.note) banner(ctx, d.note, 236, d.celebrate ? ['#ffcf4a', '#e8841a'] : undefined);
  // avanzamento
  box(ctx, 50, 760, W - 100, 190, 48); crystal(ctx, 116, d.goal ? 824 : 855, 70);
  if (d.goal) { text(ctx, fmt(d.crystals), 170, 846, 60, 'MontX', WHITE, 420); ctx.textAlign = 'right'; text(ctx, `su ${fmt(d.goal)}`, W - 90, 846, 42, 'MontB', dim(0.7), 380); ctx.textAlign = 'left'; bar(ctx, 90, 884, W - 180, 34, d.crystals / d.goal, ['#c9a7ff', '#6a4dff']); } else text(ctx, 'L\'avete costruita tutti insieme', 176, 871, 48, 'MontX', '#ffdf7a', W - 280);
  // cosa dà
  const half = (W - 122) / 2; box(ctx, 50, 972, half, 150, 40); icon(ctx, 'bars', ['#5ef0b0', '#1fae74'], 120, 1047, 80); text(ctx, `+${d.bonus}% a tutti`, 180, 1040, 42, 'MontX', WHITE, half - 150); text(ctx, 'XP e giornaliero', 180, 1084, 28, 'InterM', dim(0.65), half - 150);
  box(ctx, 72 + half, 972, half, 150, 40); icon(ctx, 'gift', GOLD, 142 + half, 1047, 80); text(ctx, d.goal ? `${fmt(d.prize)} stelle` : 'Grazie!', 202 + half, 1040, 42, 'MontX', WHITE, half - 150); text(ctx, d.goal ? 'divise tra chi dona' : 'a chi ha donato', 202 + half, 1084, 28, 'InterM', dim(0.65), half - 150);
  // chi ha donato di più
  box(ctx, 50, 1144, W - 100, 204, 44); if (d.donors.length) d.donors.slice(0, 3).forEach((p, k) => { const yy = 1200 + k * 56; text(ctx, `${k + 1}`, 96, yy, 40, 'MontX', ['#ffdf7a', '#dfe3f2', '#f2b48a'][k]); text(ctx, plain(p.name), 146, yy, 38, 'InterS', WHITE, 520); ctx.textAlign = 'right'; const w = text(ctx, fmt(p.donated), W - 90, yy, 36, 'MontB', '#8df0ff'); crystal(ctx, W - 90 - w - 28, yy - 13, 36); ctx.textAlign = 'left'; });
  else { ctx.textAlign = 'center'; text(ctx, 'Nessuno ha ancora donato: comincia tu!', W / 2, 1262, 38, 'InterS', dim(0.8), W - 180); ctx.textAlign = 'left'; }
  return encode(c);
}

// ─── Classifica ───────────────────────────────────────────────────────────

// rows: [{ name, ship, level }] · me: { place } o null
export async function rankingCard({ rows, me }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'); backdrop(ctx, 'classifica', W, H, (x) => sky(x, W, H, { colors: ['#ffb547', '#7c5cff', '#3b6cff'], seed: 91 }));
  ctx.textAlign = 'center'; text(ctx, 'LE NAVI PIÙ LONTANE', W / 2, 122, 64, 'MontX', '#ffdf7a', W - 120); ctx.textAlign = 'left';
  const n = Math.max(1, rows.length), h = Math.min(188, (H - 320) / n - 16), y0 = 186;
  if (!rows.length) { ctx.textAlign = 'center'; text(ctx, 'Nessuno è ancora partito: comincia tu!', W / 2, 400, 44, 'InterS', WHITE, W - 160); ctx.textAlign = 'left'; }
  // finché le navi sono poche, sotto si vede dove si arriva
  if (n < 5) { const py = (y0 + n * (h + 16) + H - 130) / 2; drawPlanet(ctx, 'endless', W / 2, py - 26, Math.min(150, (H - 130 - y0 - n * (h + 16)) / 3.4)); ctx.textAlign = 'center'; text(ctx, 'Il traguardo: Pianeta Endless', W / 2, H - 136, 40, 'MontX', '#cdbcff'); ctx.textAlign = 'left'; }
  rows.forEach((r, k) => {
    const y = y0 + k * (h + 16), medal = [['#ffe68a', '#f0a51f'], ['#eef1f7', '#9aa3b5'], ['#f2b48a', '#b0643a']][k];
    box(ctx, 50, y, W - 100, h, 34, k < 3 ? 'rgba(34,26,66,0.86)' : undefined, k < 3 ? 0.22 : 0.1);
    ctx.textAlign = 'center'; if (medal) { ctx.beginPath(); ctx.arc(108, y + h / 2, h * 0.27, 0, 7); ctx.fillStyle = grad(ctx, 80, y, 136, y + h, medal); ctx.fill(); } text(ctx, `${k + 1}`, 108, y + h / 2 + h * 0.12, h * 0.34, 'MontX', medal ? INK : dim(0.7)); ctx.textAlign = 'left';
    drawShip(ctx, 212, y + h * 0.53, h * 0.72, { ...r.ship, thrust: 0.35 });
    text(ctx, r.ship.name ?? plain(r.name), 290, y + h * 0.46, h * 0.32, 'MontX', WHITE, 560, 30); text(ctx, `${lead(r.ship.planet)}${r.ship.name ? ` ${plain(r.name)}` : ''} · livello ${r.level}`, 290, y + h * 0.78, Math.max(30, h * 0.2), 'InterM', dim(0.65), 560, 28);
    const p = ROUTE[r.ship.planet]; drawPlanet(ctx, p.key, W - 142, y + h * 0.4, h * 0.22, { glow: false }); ctx.textAlign = 'center'; text(ctx, p.name.replace('Pianeta ', ''), W - 142, y + h * 0.88, Math.max(28, h * 0.17), 'MontB', '#cdbcff', 164, 26); ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center'; text(ctx, me?.place ? `La tua nave: ${me.place}ª su ${me.total}` : 'Apri la tua nave con /astronave', W / 2, H - 70, 36, 'InterS', dim(0.7)); ctx.textAlign = 'left';
  return encode(c);
}

// ─── Il mercato ───────────────────────────────────────────────────────────

// have: cristalli (stiva compresa) · can: stelle che può ancora fare oggi · sold/limit: stelle fatte oggi e massimo del giorno · next: il massimo con il radar dopo
export async function marketCard({ ship, have, can, sold, limit, next, note = null }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), P = PLANETS[ROUTE[ship.planet].key], man = await asset('mascotte/soldi.png');
  backdrop(ctx, `mercato:${ship.planet}`, W, H, (x) => { sky(x, W, H, { colors: P.sky, seed: 60 + ship.planet }); horizon(x, W, H, { y: 640, colors: P.surface, rim: P.rim, seed: 9 + ship.planet }); });
  ctx.textAlign = 'center'; text(ctx, 'IL MERCATO', W / 2, 122, 66, 'MontX', '#ffdf7a'); text(ctx, `${PER_STAR} cristalli valgono 1 stella`, W / 2, 176, 38, 'InterS', dim(0.75)); ctx.textAlign = 'left';
  // cristalli → stelle, con l'astronauta in mezzo
  if (man) { const h = 500, w = (man.width * h) / man.height; ctx.save(); ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.ellipse(W / 2, 726, 150, 22, 0, 0, 7); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); ctx.drawImage(man, W / 2 - w / 2, 230, w, h); }
  const glow = (x, y, col) => { const g = ctx.createRadialGradient(x, y, 10, x, y, 150); g.addColorStop(0, rgba(col, 0.45)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(x - 150, y - 150, 300, 300); };
  glow(176, 430, '#35c7f0'); crystal(ctx, 176, 430, 170); glow(W - 176, 430, '#ffcf4a'); topicIcon(ctx, 'star', W - 176, 430, 170, GOLD[0]);
  ctx.strokeStyle = dim(0.7); ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const x of [292, W - 312]) { ctx.beginPath(); ctx.moveTo(x, 404); ctx.lineTo(x + 24, 430); ctx.lineTo(x, 456); ctx.stroke(); }
  if (note) banner(ctx, note, 716, ['#ffcf4a', '#e8841a']);
  box(ctx, 50, 790, W - 100, 164, 48); crystal(ctx, 118, 872, 84); text(ctx, fmt(have), 178, 868, 60, 'MontX', WHITE, 320, 36); text(ctx, 'cristalli che hai', 178, 916, 30, 'InterM', dim(0.65));
  topicIcon(ctx, 'star', 608, 870, 72, GOLD[0]); text(ctx, fmt(can), 664, 868, 60, 'MontX', GOLD[0], 320, 36); text(ctx, 'stelle che puoi fare oggi', 664, 916, 30, 'InterM', dim(0.65), 350);
  box(ctx, 50, 976, W - 100, 170, 48); text(ctx, 'Venduto oggi', 92, 1046, 44, 'MontX', WHITE); ctx.textAlign = 'right'; text(ctx, `${fmt(sold)} di ${fmt(limit)} stelle`, W - 92, 1046, 40, 'MontB', sold >= limit ? '#ffb07a' : GOLD[0]); ctx.textAlign = 'left'; bar(ctx, 92, 1078, W - 184, 32, sold / limit, GOLD);
  box(ctx, 50, 1168, W - 100, 170, 48); icon(ctx, 'radar', MODULES.radar.colors, 128, 1253, 92); text(ctx, `Radar livello ${ship.radar}: ${fmt(limit)} stelle al giorno`, 200, 1244, 40, 'MontX', WHITE, W - 290); text(ctx, next ? `Al livello ${ship.radar + 1} ne vendi ${fmt(next)}` : 'È già al massimo', 200, 1290, 32, 'InterM', dim(0.7), W - 290);
  return encode(c);
}

// ─── Nome e colore ────────────────────────────────────────────────────────

// open: i colori che può usare
export async function styleCard({ ship, owner, open, note = null }) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  backdrop(ctx, 'colori', W, H, (x) => sky(x, W, H, { colors: ['#ff5ea8', '#7c5cff', '#36c9ff'], seed: 33 }));
  ctx.textAlign = 'center'; text(ctx, ship.name ?? `La nave di ${plain(owner)}`, W / 2, 128, 72, 'MontX', WHITE, W - 130, 40); text(ctx, note ?? 'Scegli il colore qui sotto', W / 2, 184, 38, 'InterS', note ? '#7dffb8' : dim(0.7), W - 160);
  Object.keys(PAINT_NAMES).forEach((key, k) => {
    const x = 162 + (k % 4) * 252, y = 236 + Math.floor(k / 4) * 566, w = 236, h = 548, mine = ship.color === key, can = open.includes(key), tier = PAINT_TIER[key];
    box(ctx, x - w / 2, y, w, h, 40, mine ? 'rgba(77,240,154,0.16)' : 'rgba(12,10,28,0.62)'); if (mine) { rr(ctx, x - w / 2 + 3, y + 3, w - 6, h - 6, 38); ctx.strokeStyle = '#4df09a'; ctx.lineWidth = 6; ctx.stroke(); }
    ctx.save(); if (!can) ctx.globalAlpha = 0.5; drawShip(ctx, x, y + 214, 232, { ...ship, radar: Math.min(ship.radar, 3), color: key, thrust: 0.5 }); ctx.restore();
    text(ctx, PAINT_NAMES[key], x, y + h - 92, 42, 'MontX', can ? WHITE : dim(0.55));
    if (tier) { const gold = tier === 'titanium'; ctx.font = '26px MontX'; const label = tier.toUpperCase(), lw = ctx.measureText(label).width + 40; rr(ctx, x - lw / 2, y + h - 70, lw, 44, 22); ctx.fillStyle = grad(ctx, x - lw / 2, 0, x + lw / 2, 0, gold ? ['#ffe08a', '#e09a1f'] : ['#d38bff', '#8a3fe0']); ctx.fill(); text(ctx, label, x, y + h - 39, 26, 'MontX', gold ? INK : WHITE); }
    else text(ctx, mine ? 'in uso' : 'per tutti', x, y + h - 42, 30, 'InterM', mine ? '#7dffb8' : dim(0.55));
  });
  ctx.textAlign = 'left';
  return encode(c);
}

// ─── Come si gioca ────────────────────────────────────────────────────────

export const HOW = [
  { title: 'Scava cristalli', text: 'La nave lavora da sola, anche quando non ci sei. Tu passi a raccoglierli.' },
  { title: 'Falla crescere', text: 'Spendi le tue stelle per trivella, stiva, motore e radar: ogni pezzo si vede.' },
  { title: 'Viaggia', text: 'Dieci pianeti, dalla Luna al Pianeta Endless. A ogni arrivo un premio.' },
  { title: 'Vendi', text: 'Dieci cristalli valgono una stella, fino a un massimo al giorno.' },
  { title: 'Costruite la Stazione', text: 'È l\'obiettivo di tutti: ogni livello dà a tutto il server più XP e più stelle.' },
];
const lines = (ctx, value, max) => { const out = ['']; for (const w of value.split(' ')) { const t = `${out.at(-1)} ${w}`.trim(); if (ctx.measureText(t).width <= max || !out.at(-1)) out[out.length - 1] = t; else out.push(w); } return out; };
export async function howCard() {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), h = 212, y0 = 160;
  sky(ctx, W, H, { colors: ['#8a6bff', '#3b6cff', '#ff5ea8'], seed: 15 });
  ctx.textAlign = 'center'; text(ctx, 'COME SI GIOCA', W / 2, 122, 66, 'MontX', '#cdbcff'); ctx.textAlign = 'left';
  box(ctx, 50, y0, W - 100, h * HOW.length, 52);
  const art = [(x, y) => crystal(ctx, x, y, 128), (x, y) => drawShip(ctx, x, y - 6, 136, { color: 'viola', drill: 5, cargo: 4, engine: 4, radar: 2, thrust: 0.4 }),
    (x, y) => drawPlanet(ctx, 'saturno', x, y, 48), (x, y) => topicIcon(ctx, 'star', x, y, 118, GOLD[0]), (x, y) => drawStation(ctx, x, y, 128, 5)];
  for (const [k, s] of HOW.entries()) {
    const y = y0 + k * h; if (k) { ctx.fillStyle = dim(0.1); ctx.fillRect(290, y, W - 380, 2); }
    await art[k](168, y + h / 2);
    ctx.font = '35px InterM'; const list = lines(ctx, s.text, W - 290 - 84), top = y + h / 2 - (list.length * 44 + 14) / 2 + 12;
    text(ctx, s.title, 290, top, 48, 'MontX', WHITE, W - 370); list.forEach((l, n) => text(ctx, l, 290, top + 52 + n * 44, 35, 'InterM', dim(0.74)));
  }
  ctx.textAlign = 'center'; text(ctx, 'Chi scrive e sta in vocale guadagna cristalli in più', W / 2, H - 116, 37, 'InterS', '#8df0ff', W - 120); ctx.textAlign = 'left';
  return encode(c);
}

// ─── La copertina del canale ──────────────────────────────────────────────

export async function shipsCover() {
  const c = createCanvas(W, H), ctx = c.getContext('2d'), logo = await asset('logo-bianco.png');
  sky(ctx, W, H, { colors: ['#8a6bff', '#3b6cff', '#ff5ea8'], seed: 5 }); drawPlanet(ctx, 'endless', W - 210, 330, 124); drawPlanet(ctx, 'marte', 150, 260, 46); drawPlanet(ctx, 'urano', 130, 700, 40);
  horizon(ctx, W, H, { y: 1010, colors: ['#3a3080', '#221d4f', '#100e20'], rim: '#a78bff' });
  drawShip(ctx, 830, 690, 190, { color: 'blu', drill: 4, cargo: 4, engine: 5, radar: 2, thrust: 0.9, angle: 0.5 }); drawShip(ctx, 210, 520, 150, { color: 'rosa', drill: 2, cargo: 1, engine: 2, radar: 1, thrust: 0.8, angle: -0.35 });
  drawShip(ctx, W / 2 - 20, 560, 430, { color: 'viola', drill: 10, cargo: 8, engine: 10, radar: 7, thrust: 1, angle: 0.14 });
  if (logo) { const h = 84; ctx.drawImage(logo, W / 2 - (logo.width * h) / logo.height / 2, 74, (logo.width * h) / logo.height, h); }
  ctx.textAlign = 'center'; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 40; text(ctx, 'Endless', W / 2, 1134, 140, 'MontX', WHITE); text(ctx, '#Astronavi', W / 2, 1222, 74, 'MontX', '#cdbcff'); ctx.restore();
  text(ctx, 'Costruisci la tua nave con le stelle', W / 2, 1296, 42, 'InterM', dim(0.75)); text(ctx, 'e arrivate tutti al Pianeta Endless', W / 2, 1350, 42, 'InterM', dim(0.75)); ctx.textAlign = 'left';
  return encode(c);
}
