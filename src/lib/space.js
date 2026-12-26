// Lo spazio di Endless: sfondo stellato, pianeti e astronave, nello stile adesivo
// della mascotte (contorno viola scuro, colori pieni). Lo usano i giochi e il
// gioco delle astronavi. Qui si disegna e basta: nessuna regola del gioco.
import { createCanvas } from '@napi-rs/canvas';

export const INK = '#371a46';
const HULL = '#fafcfa', HULL_SHADE = '#c9c1d6', METAL = ['#dfe3f2', '#8d93b3'];
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const lin = (ctx, x0, y0, x1, y1, ...stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, k) => g.addColorStop(stops.length > 1 ? k / (stops.length - 1) : 0, c)); return g; };
export const rgba = (hex, a) => `rgba(${[1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)).join()},${a})`;
// Numeri casuali ma sempre uguali: stessa immagine, stesso cielo.
const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; }; };

export function sparkle(ctx, x, y, r, color = '#ffffff', a = 1) {
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y - r);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) ctx.quadraticCurveTo(x + (dx || dy) * 0, y, x + dx * r, y + dy * r);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

// Gli sfondi si disegnano una volta sola e poi si copiano: sono la parte più lenta.
// Ognuno occupa circa 6 MB, quindi in memoria ne restano al massimo 5 (gli ultimi usati).
const KEEP = 5, ready = new Map();
export function backdrop(ctx, key, W, H, draw) {
  const old = ready.get(key), c = old ?? createCanvas(W, H);
  if (old) ready.delete(key); // si rimette in fondo alla fila: è l'ultimo usato
  else { draw(c.getContext('2d')); if (ready.size >= KEEP) ready.delete(ready.keys().next().value); }
  ready.set(key, c);
  ctx.drawImage(c, 0, 0);
}

// Cielo: nebulose nei colori scelti e stelle.
export function sky(ctx, W, H, { colors = ['#7c5cff', '#3b6cff', '#ff5ea8'], seed = 7, base = ['#0b0a1f', '#14112e', '#0b0a16'] } = {}) {
  const rnd = rng(seed * 7919 + W);
  ctx.save(); ctx.fillStyle = lin(ctx, 0, 0, 0, H, ...base); ctx.fillRect(0, 0, W, H);
  [[0.2, 0.16, 0.62, 0.34], [0.9, 0.34, 0.6, 0.26], [0.5, 0.62, 0.7, 0.16], [0.05, 0.9, 0.55, 0.2], [0.95, 0.95, 0.5, 0.18]].forEach(([px, py, r, a], k) => {
    const g = ctx.createRadialGradient(px * W, py * H, 10, px * W, py * H, r * W), col = colors[k % colors.length];
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.5, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  for (let k = 0; k < Math.round((W * H) / 6500); k++) { ctx.globalAlpha = 0.15 + rnd() * 0.65; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.9, 0, 7); ctx.fill(); }
  ctx.restore();
  for (let k = 0; k < 9; k++) sparkle(ctx, rnd() * W, rnd() * H * 0.8, 9 + rnd() * 12, '#ffffff', 0.35 + rnd() * 0.45);
}

// La superficie di un pianeta vista da vicino: un arco enorme con i crateri e il
// bordo luminoso dell'atmosfera. y = dove tocca il punto più alto.
export function horizon(ctx, W, H, { y, colors, rim, craters = true, seed = 3 }) {
  const R = W * 1.35, cy = y + R;
  ctx.save(); ctx.shadowColor = rgba(rim, 0.75); ctx.shadowBlur = 80; ctx.beginPath(); ctx.arc(W / 2, cy, R, 0, 7);
  ctx.fillStyle = lin(ctx, 0, y, 0, y + Math.min(900, H - y), ...colors); ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, cy, R, 0, 7); ctx.clip();
  if (craters) {
    const rnd = rng(seed);
    for (let k = 0; k < 15; k++) {
      const px = rnd() * W, py = y + 90 + rnd() * (H - y), r = 24 + rnd() * 62;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.42, 0, 0, 7); ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(px, py + r * 0.1, r * 0.82, r * 0.31, 0, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.028)'; ctx.fill();
    }
  }
  ctx.restore();
  // atmosfera: luce che si spegne scendendo
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, cy, R - 3, 0, 7); ctx.strokeStyle = lin(ctx, 0, y, 0, y + 280, rgba(rim, 0.95), rgba(rim, 0)); ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, cy, R - 26, 0, 7); ctx.strokeStyle = lin(ctx, 0, y, 0, y + 240, rgba(rim, 0.22), rgba(rim, 0)); ctx.lineWidth = 40; ctx.stroke(); ctx.restore();
}

// Raggi di luce dietro a chi ha vinto.
export function rays(ctx, x, y, r, color, n = 16) {
  ctx.save(); ctx.translate(x, y);
  for (let k = 0; k < n; k++) {
    ctx.rotate((Math.PI * 2) / n); const g = ctx.createLinearGradient(0, 0, 0, -r); g.addColorStop(0, rgba(color, 0.34)); g.addColorStop(1, rgba(color, 0));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r * 0.09, -r); ctx.lineTo(r * 0.09, -r); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  }
  ctx.restore();
}

// ─── Pianeti ──────────────────────────────────────────────────────────────

// surface: i colori della superficie quando ci sei sopra; sky: le nebulose attorno
export const PLANETS = {
  terra: { colors: ['#5fc8ff', '#2467d6'], spots: '#3fc46a', surface: ['#2f9d5b', '#17603a', '#0e2f22'], rim: '#7fe0ff', sky: ['#3b8cff', '#2fd5a0', '#7c5cff'] },
  luna: { colors: ['#eceef7', '#9aa1bd'], craters: true, surface: ['#8f95b0', '#5a5f7b', '#2a2c3f'], rim: '#dfe6ff', sky: ['#6f7bff', '#8d93b3', '#3b6cff'] },
  marte: { colors: ['#ff9a62', '#c9432b'], craters: true, surface: ['#d2603a', '#8e3322', '#3e1717'], rim: '#ffb37a', sky: ['#ff6a3d', '#ff5ea8', '#7c3aed'] },
  giove: { colors: ['#ffd9a8', '#d98a4e'], bands: ['#c9713a', '#f3b67a', '#b85f33'], surface: ['#d99a63', '#9a5d37', '#40251b'], rim: '#ffe0b0', sky: ['#ffb547', '#ff8a4c', '#a855f7'] },
  saturno: { colors: ['#ffe6a8', '#e0a83c'], bands: ['#d1932f', '#f6d488'], ring: ['#f7dd9a', '#c08a34'], surface: ['#d9b25a', '#94712f', '#3b2d17'], rim: '#ffeeb8', sky: ['#ffcf4a', '#ff9b6b', '#7c5cff'] },
  urano: { colors: ['#b6fff2', '#3fb9c9'], ring: ['#d7fff8', '#5fb7c4'], tilt: 1.1, surface: ['#5fcfd0', '#2b7f8f', '#143640'], rim: '#c9fff6', sky: ['#36c9ff', '#2fd5a0', '#5b8cff'] },
  nettuno: { colors: ['#7aa8ff', '#2742d1'], bands: ['#1c2fa8', '#9cc2ff'], surface: ['#3f63e0', '#22328f', '#121a44'], rim: '#9fc3ff', sky: ['#3b5cff', '#36c9ff', '#8a3fe0'] },
  plutone: { colors: ['#f2ddcf', '#a9826f'], craters: true, spots: '#fff4ea', surface: ['#a98d80', '#6a5349', '#2d2322'], rim: '#ffe9dc', sky: ['#8d7bff', '#ff8fb1', '#4b5bb8'] },
  andromeda: { galaxy: true, colors: ['#ffd6ff', '#8a3fe0'], surface: ['#7b46c9', '#43246f', '#1c1030'], rim: '#ffb3ff', sky: ['#c77bff', '#ff5fd2', '#5b8cff'] },
  buconero: { hole: true, colors: ['#ffb547', '#ff5a1f'], surface: ['#3a2a3f', '#1e1526', '#0a070f'], rim: '#ffb547', sky: ['#ff8a4c', '#7a2bd6', '#1b1140'] },
  endless: { colors: ['#a78bff', '#4a3fd6'], bands: ['#3b32b8', '#c4b2ff'], ring: ['#ffe08a', '#e09a1f'], surface: ['#6a5bf0', '#3a2fa8', '#17123f'], rim: '#cdbcff', sky: ['#8a6bff', '#ffcf4a', '#ff5ea8'] },
};

function ring(ctx, r, p, front) {
  ctx.save(); ctx.rotate(p.tilt ?? -0.34); ctx.beginPath(); ctx.rect(-r * 3, front ? 0 : -r * 3, r * 6, r * 3); ctx.clip();
  for (const [w, color] of [[r * 0.34, INK], [r * 0.24, p.ring[1]], [r * 0.1, p.ring[0]]]) { ctx.beginPath(); ctx.ellipse(0, 0, r * 1.62, r * 0.42, 0, 0, 7); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
  ctx.restore();
}
export function drawPlanet(ctx, key, x, y, r, { glow = true } = {}) {
  const p = PLANETS[key] ?? PLANETS.luna;
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  if (glow) { const g = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.9); g.addColorStop(0, rgba(p.colors[0], 0.42)); g.addColorStop(1, rgba(p.colors[0], 0)); ctx.fillStyle = g; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4); }
  if (p.hole) {
    // buco nero: disco di fuoco attorno al buio
    ctx.save(); ctx.rotate(-0.22);
    for (const [w, h, c] of [[1.75, 0.46, INK], [1.68, 0.4, '#ff5a1f'], [1.45, 0.3, '#ffb547'], [1.2, 0.2, '#fff1c2']]) { ctx.beginPath(); ctx.ellipse(0, 0, r * w, r * h, 0, 0, 7); ctx.fillStyle = c; ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, 7); ctx.fillStyle = '#ffb547'; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, 7); ctx.fillStyle = '#0a070f'; ctx.fill();
    ctx.save(); ctx.rotate(-0.22); ctx.beginPath(); ctx.rect(-r * 2, 0, r * 4, r); ctx.clip();
    for (const [w, h, c] of [[1.68, 0.4, '#ff7a2f'], [1.45, 0.3, '#ffc46b'], [1.2, 0.18, '#fff1c2']]) { ctx.beginPath(); ctx.ellipse(0, 0, r * w, r * h, 0, 0, Math.PI); ctx.ellipse(0, 0, r * w * 0.8, r * h * 0.35, 0, Math.PI, 0, true); ctx.fillStyle = c; ctx.fill(); }
    ctx.restore(); ctx.restore(); return;
  }
  if (p.galaxy) {
    ctx.rotate(-0.35); ctx.scale(1, 0.58);
    for (const [s, a] of [[1.5, 0.22], [1.15, 0.35], [0.8, 0.55]]) { const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r * s); g.addColorStop(0, rgba(p.colors[0], a)); g.addColorStop(1, rgba(p.colors[1], 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * s, 0, 7); ctx.fill(); }
    ctx.lineCap = 'round';
    for (const arm of [0, Math.PI]) for (let k = 0; k < 90; k++) { const a = arm + k * 0.05, d = r * (0.16 + k * 0.0145); ctx.globalAlpha = 0.95 - k * 0.0085; ctx.fillStyle = k % 3 ? p.colors[0] : '#8fd3ff'; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.09 - k * 0.0006), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, 7); ctx.fillStyle = '#fff6ff'; ctx.fill(); ctx.restore(); return;
  }
  if (p.ring) ring(ctx, r, p, false);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = INK; ctx.fill();
  const q = r * 0.93; ctx.save(); ctx.beginPath(); ctx.arc(0, 0, q, 0, 7); ctx.clip();
  ctx.fillStyle = lin(ctx, -q, -q, q, q, ...p.colors); ctx.fillRect(-q, -q, q * 2, q * 2);
  (p.bands ?? []).forEach((c, k, all) => { const h = q * 0.22, by = -q * 0.62 + (k * q * 1.3) / Math.max(1, all.length - 0.4); ctx.save(); ctx.rotate(-0.12); rr(ctx, -q * 1.3, by, q * 2.6, h, h / 2); ctx.fillStyle = c; ctx.globalAlpha = 0.75; ctx.fill(); ctx.restore(); });
  if (p.spots) for (const [dx, dy, w, h] of [[-0.34, -0.3, 0.46, 0.3], [0.4, 0.08, 0.34, 0.42], [-0.28, 0.5, 0.4, 0.2], [0.24, -0.66, 0.26, 0.14]]) { ctx.beginPath(); ctx.ellipse(dx * q, dy * q, w * q, h * q, dx, 0, 7); ctx.fillStyle = p.spots; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1; }
  if (p.craters) for (const [dx, dy, s] of [[-0.36, -0.28, 0.24], [0.34, 0.12, 0.3], [-0.12, 0.52, 0.18], [0.2, -0.54, 0.13], [-0.62, 0.26, 0.12]]) { ctx.beginPath(); ctx.arc(dx * q, dy * q, s * q, 0, 7); ctx.fillStyle = 'rgba(40,20,60,0.24)'; ctx.fill(); ctx.beginPath(); ctx.arc(dx * q + s * q * 0.16, dy * q + s * q * 0.16, s * q * 0.8, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill(); }
  // ombra da una parte, luce dall'altra
  const sh = ctx.createRadialGradient(-q * 0.4, -q * 0.45, q * 0.3, -q * 0.1, -q * 0.1, q * 1.35); sh.addColorStop(0, 'rgba(20,8,40,0)'); sh.addColorStop(1, 'rgba(20,8,40,0.62)'); ctx.fillStyle = sh; ctx.fillRect(-q, -q, q * 2, q * 2);
  ctx.beginPath(); ctx.ellipse(-q * 0.46, -q * 0.52, q * 0.26, q * 0.13, -0.7, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill(); ctx.restore();
  if (p.ring) ring(ctx, r, p, true);
  ctx.restore();
}

// ─── L'astronave ──────────────────────────────────────────────────────────

export const PAINTS = {
  rosso: ['#ff3b46', '#c01f36'], blu: ['#4a8cff', '#2550c8'], verde: ['#35cf6b', '#1b8a45'], viola: ['#9b6bff', '#5f36cf'],
  rosa: ['#ff6fb5', '#d43a86'], arancio: ['#ff9a3d', '#d9651a'], oro: ['#ffd45c', '#d99219'], nero: ['#4b4766', '#262338'],
};
// Un pezzo con il contorno della mascotte.
function part(ctx, path, fill, line = 9) { path(); ctx.strokeStyle = INK; ctx.lineWidth = line * 2; ctx.lineJoin = 'round'; ctx.stroke(); path(); ctx.fillStyle = fill; ctx.fill(); }

// Dritta, con la punta in alto. s = altezza dello scafo. I livelli (1-10) si vedono:
// motore → propulsori e fiamma · stiva → container ai lati · trivella → punta e bracci · radar → parabola.
export function drawShip(ctx, x, y, s, { color = 'rosso', drill = 1, cargo = 1, engine = 1, radar = 1, thrust = 0.6, angle = 0 } = {}) {
  const [c1, c2] = PAINTS[color] ?? PAINTS.rosso, u = s / 400; // disegnata alta 400
  const tier = (n) => (n >= 10 ? 4 : n >= 7 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0); // quanto è cresciuto un pezzo
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(u, u);
  const E = tier(engine), G = tier(cargo), D = tier(drill), A = tier(radar);
  const flame = (fx, fy, w, h) => {
    if (thrust <= 0) return;
    for (const [k, col] of [[1, '#ff5a1f'], [0.72, '#ffb547'], [0.42, '#fff3c4']]) {
      ctx.save(); if (k === 1) { ctx.shadowColor = '#ff7a2f'; ctx.shadowBlur = 50; }
      ctx.beginPath(); ctx.moveTo(fx - w * k, fy); ctx.quadraticCurveTo(fx - w * k * 1.15, fy + h * k * 0.5, fx, fy + h * k); ctx.quadraticCurveTo(fx + w * k * 1.15, fy + h * k * 0.5, fx + w * k, fy); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.restore();
    }
  };
  // fiamme e propulsori laterali (motore)
  flame(0, 208, 40 + E * 5, (90 + E * 26) * (0.5 + thrust));
  if (E >= 2) for (const d of [-1, 1]) {
    const bx = d * (118 + (E >= 3 ? 10 : 0)), bh = 120 + E * 16, by = 196 - bh;
    flame(bx, 204, 20 + E * 2, (54 + E * 14) * (0.5 + thrust));
    part(ctx, () => rr(ctx, bx - 20, 188, 40, 20, 6), lin(ctx, bx - 20, 0, bx + 20, 0, ...METAL));
    part(ctx, () => { ctx.beginPath(); ctx.moveTo(bx - 26, 190); ctx.lineTo(bx - 26, by + 34); ctx.quadraticCurveTo(bx - 24, by, bx, by - 24); ctx.quadraticCurveTo(bx + 24, by, bx + 26, by + 34); ctx.lineTo(bx + 26, 190); ctx.closePath(); }, lin(ctx, bx - 26, 0, bx + 26, 0, HULL, HULL_SHADE));
    part(ctx, () => { ctx.beginPath(); ctx.moveTo(bx - 24, by + 22); ctx.quadraticCurveTo(bx - 20, by - 4, bx, by - 24); ctx.quadraticCurveTo(bx + 20, by - 4, bx + 24, by + 22); ctx.closePath(); }, c1, 6);
  }
  // container della stiva
  if (G >= 1) for (const d of [-1, 1]) for (let k = 0; k < G; k++) {
    const w = 58, h = 40, cx = d * (102 + (E >= 2 ? 66 : 0) * 0), cy = 118 - k * 52;
    if (k > 2) break;
    part(ctx, () => rr(ctx, cx - w / 2, cy - h / 2, w, h, 9), lin(ctx, 0, cy - h / 2, 0, cy + h / 2, '#ffc24d', '#e08a1a'), 7);
    ctx.fillStyle = 'rgba(120,60,0,0.35)'; ctx.fillRect(cx - 5, cy - h / 2 + 5, 10, h - 10); ctx.fillStyle = 'rgba(255,255,255,0.5)'; rr(ctx, cx - w / 2 + 7, cy - h / 2 + 7, 14, 7, 3); ctx.fill();
  }
  // bracci con la trivella ai lati della punta
  if (D >= 2) for (const d of [-1, 1]) {
    ctx.save(); ctx.translate(d * 86, -62); ctx.rotate(d * 0.32);
    part(ctx, () => rr(ctx, -11, -6, 22, 60, 9), lin(ctx, -11, 0, 11, 0, ...METAL), 7);
    drillBit(ctx, 0, -6, 24 + D * 3, 62 + D * 12); ctx.restore();
  }
  // pinne
  const fin = (d) => () => { ctx.beginPath(); ctx.moveTo(d * 74, 62); ctx.bezierCurveTo(d * 138, 92, d * 156, 150, d * 142, 222); ctx.bezierCurveTo(d * 124, 190, d * 100, 176, d * 62, 172); ctx.closePath(); };
  if (E < 2) for (const d of [-1, 1]) part(ctx, fin(d), lin(ctx, 0, 62, 0, 222, c1, c2));
  // ugello
  part(ctx, () => rr(ctx, -46 - E * 3, 176, 92 + E * 6, 34, 9), lin(ctx, -50, 0, 50, 0, '#4a9bff', '#2a62c9'));
  // scafo
  const hull = () => { ctx.beginPath(); ctx.moveTo(0, -200); ctx.bezierCurveTo(70, -150, 98, -60, 98, 30); ctx.bezierCurveTo(98, 100, 84, 150, 62, 184); ctx.lineTo(-62, 184); ctx.bezierCurveTo(-84, 150, -98, 100, -98, 30); ctx.bezierCurveTo(-98, -60, -70, -150, 0, -200); ctx.closePath(); };
  part(ctx, hull, HULL, 10);
  ctx.save(); hull(); ctx.clip();
  ctx.beginPath(); ctx.moveTo(-98, 40); ctx.bezierCurveTo(-60, 120, -40, 160, -30, 200); ctx.lineTo(-110, 200); ctx.lineTo(-110, 0); ctx.closePath(); ctx.fillStyle = HULL_SHADE; ctx.fill();
  // punta e fascia colorate
  ctx.beginPath(); ctx.moveTo(0, -210); ctx.lineTo(90, -112); ctx.quadraticCurveTo(0, -78, -90, -112); ctx.closePath(); ctx.fillStyle = c1; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-14, -200); ctx.quadraticCurveTo(-52, -160, -70, -110); ctx.lineTo(-44, -100); ctx.quadraticCurveTo(-30, -150, -4, -190); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
  ctx.fillStyle = c1; ctx.fillRect(-110, 116, 220, 30); ctx.fillStyle = c2; ctx.fillRect(-110, 136, 220, 10);
  ctx.beginPath(); ctx.moveTo(-90, -112); ctx.quadraticCurveTo(0, -78, 90, -112); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke();
  ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-110, 114); ctx.lineTo(110, 114); ctx.moveTo(-110, 148); ctx.lineTo(110, 148); ctx.stroke(); ctx.restore();
  // trivella sulla punta
  if (D >= 1) drillBit(ctx, 0, -176, 26 + D * 4, 56 + D * 14);
  // oblò
  for (const [oy, r] of [[-26, 46], ...(G >= 2 || E >= 3 ? [[70, 22]] : [])]) {
    ctx.beginPath(); ctx.arc(0, oy, r + 9, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.arc(0, oy, r, 0, 7); ctx.fillStyle = '#2f8fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, oy, r * 0.72, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.arc(0, oy, r * 0.62, 0, 7); ctx.fillStyle = lin(ctx, -r, oy - r, r, oy + r, '#d5f0ff', '#6cb8f5'); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, oy, r * 0.62, 0, 7); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.moveTo(-r * 0.6, oy + r * 0.35); ctx.lineTo(r * 0.35, oy - r * 0.6); ctx.stroke(); ctx.restore();
  }
  // parabola del radar
  if (A >= 1) {
    const k = 0.7 + A * 0.13; ctx.save(); ctx.translate(92, -6); ctx.rotate(0.55); ctx.scale(k, k);
    part(ctx, () => rr(ctx, -6, -34, 12, 40, 4), METAL[1], 7);
    part(ctx, () => { ctx.beginPath(); ctx.arc(0, -52, 40, 0.12, Math.PI - 0.12); ctx.closePath(); }, lin(ctx, 0, -60, 0, -10, ...METAL), 8);
    part(ctx, () => { ctx.beginPath(); ctx.arc(0, -74, 8, 0, 7); }, c1, 6);
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -68); ctx.stroke();
    ctx.lineCap = 'round'; for (let w = 0; w < A; w++) { ctx.beginPath(); ctx.arc(0, -74, 26 + w * 17, -2.3, -0.84); ctx.strokeStyle = rgba('#7fe0ff', 0.9 - w * 0.2); ctx.lineWidth = 6; ctx.stroke(); }
    ctx.restore();
  }
  // pinna davanti
  part(ctx, () => { ctx.beginPath(); ctx.moveTo(0, 96); ctx.quadraticCurveTo(22, 140, 18, 214); ctx.quadraticCurveTo(0, 236, -18, 214); ctx.quadraticCurveTo(-22, 140, 0, 96); ctx.closePath(); }, lin(ctx, 0, 96, 0, 230, c1, c2), 8);
  ctx.restore();
}
function drillBit(ctx, x, y, w, h) {
  ctx.save(); ctx.translate(x, y);
  const bit = () => { ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 0.55, -h * 0.62, 0, -h); ctx.quadraticCurveTo(w * 0.55, -h * 0.62, w, 0); ctx.closePath(); };
  part(ctx, bit, lin(ctx, -w, 0, w, 0, '#f3f5ff', '#9aa0c2'), 8);
  ctx.save(); bit(); ctx.clip(); ctx.strokeStyle = 'rgba(55,26,70,0.55)'; ctx.lineWidth = 6; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(-w * 1.1, -k * h * 0.22 + 4); ctx.lineTo(w * 1.1, -k * h * 0.22 - h * 0.14); ctx.stroke(); } ctx.restore();
  part(ctx, () => rr(ctx, -w - 4, -4, w * 2 + 8, 16, 6), '#e0a22a', 6); ctx.restore();
}
