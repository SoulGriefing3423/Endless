// Tema delle feste per tutte le grafiche disegnate dal bot.
// Si accende da solo dal 1° dicembre al 6 gennaio (impostazione `season.mode`:
// 'auto', 'natale' per tenerlo sempre acceso, 'off' per spegnerlo).
// Sopra ogni immagine, alla fine: neve che scende, luci di Natale in alto e un
// bordo di neve in fondo. I fiocchi si "illuminano" sullo sfondo scuro e non
// sporcano il testo bianco (composizione "lighten").
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { getSettings } from './settings.js';

const ROME = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });
export function season(now = new Date()) {
  const mode = getSettings('season')?.mode ?? 'auto';
  if (mode === 'off') return null;
  if (mode === 'natale') return 'natale';
  // ora italiana: dal 1/12 al 6/1 compresi
  const [m, d] = ROME.format(now).split('-').slice(1).map(Number);
  return m === 12 || (m === 1 && d <= 6) ? 'natale' : null;
}

// Da mettere nella "versione" dei pannelli: quando cambia stagione si ridisegnano.
export const seasonTag = () => season() ?? '';

// Numeri casuali ma sempre uguali (stessa immagine → stesso risultato).
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function flake(ctx, x, y, r, a) {
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.28, -r * 0.8); ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.28, -r * 0.8); ctx.stroke();
  }
  ctx.restore();
}

function snowfall(ctx, W, H, k) {
  const rand = rng(W * 7 + H * 13);
  ctx.save(); ctx.globalCompositeOperation = 'lighten';
  const dots = Math.round((W * H) / 9000);
  for (let i = 0; i < dots; i++) {
    const x = rand() * W, y = rand() * H, r = (0.8 + rand() * 2.4) * k;
    ctx.globalAlpha = 0.18 + rand() * 0.4; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const big = Math.max(4, Math.round((W * H) / 110000));
  // i fiocchi grandi solo ai lati, dove di solito non ci sono scritte
  for (let i = 0; i < big; i++) {
    const side = i % 2 ? W - rand() * W * 0.07 : rand() * W * 0.07;
    flake(ctx, side, H * 0.08 + rand() * H * 0.84, (9 + rand() * 11) * k, 0.2 + rand() * 0.25);
  }
  ctx.restore();
}

// Filo di luci che pende dal bordo in alto.
function lights(ctx, W, k) {
  const colors = ['#ff4d5e', '#ffd166', '#3ddc84', '#6fb6ff', '#ff9de2'];
  const span = 140 * k, sag = 14 * k, top = -2 * k;
  const n = Math.ceil(W / span);
  const at = (t) => { const i = Math.min(n - 1, Math.floor(t)), f = t - i; return [i * span + f * span, top + 4 * sag * f * (1 - f)]; };
  ctx.save();
  ctx.strokeStyle = 'rgba(20,26,22,0.95)'; ctx.lineWidth = 3 * k;
  ctx.beginPath();
  for (let i = 0; i < n; i++) { ctx.moveTo(i * span, top); ctx.quadraticCurveTo(i * span + span / 2, top + 2 * sag, (i + 1) * span, top); }
  ctx.stroke();
  let c = 0;
  for (let t = 0.2; t < n; t += 0.3) {
    const [x, y] = at(t); const color = colors[c++ % colors.length];
    const r = 9 * k;
    ctx.save(); ctx.translate(x, y + 4 * k);
    // portalampada
    ctx.fillStyle = '#2a2f2c'; ctx.fillRect(-3.5 * k, -2 * k, 7 * k, 7 * k);
    // lampadina con alone
    ctx.shadowColor = color; ctx.shadowBlur = 24 * k;
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, 5 * k + r, r * 0.72, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-r * 0.25, 5 * k + r * 0.7, r * 0.18, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Bordo di neve morbida in fondo (basso: non copre il testo).
function snowEdge(ctx, W, H, k) {
  const h = 15 * k, rand = rng(W + H);
  ctx.save();
  const g = ctx.createLinearGradient(0, H - h * 1.6, 0, H);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dfe8ff');
  ctx.fillStyle = g; ctx.shadowColor = 'rgba(255,255,255,0.35)'; ctx.shadowBlur = 18 * k;
  ctx.beginPath(); ctx.moveTo(0, H);
  let x = 0;
  ctx.lineTo(0, H - h * 0.7);
  while (x < W) {
    const w = (70 + rand() * 90) * k, peak = h * (0.7 + rand() * 0.9);
    ctx.quadraticCurveTo(x + w / 2, H - peak * 1.5, x + w, H - h * (0.5 + rand() * 0.4));
    x += w;
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Da chiamare sul canvas finito, appena prima di trasformarlo in immagine.
export function decorate(canvas, { lights: withLights = true } = {}) {
  if (season() !== 'natale') return canvas;
  const W = canvas.width, H = canvas.height;
  if (W < 200 || H < 120) return canvas; // le immagini piccole restano pulite
  const ctx = canvas.getContext('2d');
  const k = Math.max(0.45, Math.min(1.2, W / 1080, H / 420));
  ctx.save();
  snowfall(ctx, W, H, k);
  if (withLights) lights(ctx, W, k);
  snowEdge(ctx, W, H, k);
  ctx.restore();
  return canvas;
}

// Comodo: decora e restituisce il PNG.
export const png = (canvas, opts) => decorate(canvas, opts).toBuffer('image/png');

// Per le immagini già pronte (file PNG): stessa decorazione. Fuori stagione torna l'originale.
export async function decorateImage(buffer) {
  if (season() !== 'natale') return buffer;
  const img = await loadImage(buffer);
  const c = createCanvas(img.width, img.height);
  c.getContext('2d').drawImage(img, 0, 0);
  return png(c);
}
