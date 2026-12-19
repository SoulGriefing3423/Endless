// Descrizione partnership, impaginazione "da poster" (dicembre 2026):
// bagliore in alto, pillola con l'etichetta, titolo enorme con una parola nel
// riquadro inclinato, sottotitolo, e sotto una card che galleggia con una riga in evidenza.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { topicIcon } from './cards.js'; // registra anche i caratteri

const W = 1080, H = 1350;
const file = (p) => fileURLToPath(new URL(`../../assets/${p}`, import.meta.url));
const ACCENT = ['#8a93ff', '#4c56d3'];
const WHITE = '#ffffff';
const dim = (a) => `rgba(255,255,255,${a})`;
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const grad = (ctx, x0, y0, x1, y1, [a, b]) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
function shrink(ctx, text, max, size, min, family) {
  let s = size; ctx.font = `${s}px ${family}`;
  while (ctx.measureText(text).width > max && s > min) ctx.font = `${--s}px ${family}`;
  return s;
}

let assets = null;
const img = (p) => loadImage(file(p)).catch(() => null);
const load = () => (assets ??= Promise.all([img('logo-bianco.png'), img('mascotte/pianeta.png'), img('mascotte/comandi.png')]));

// L'astronauta con l'ombra e il bagliore dietro, dentro il riquadro (x, y, w, h) e appoggiato in basso.
function mascot(ctx, m, x, y, w, h, glow = true) {
  if (!m) return;
  const k = Math.min(w / m.width, h / m.height), mw = m.width * k, mh = m.height * k, mx = x + (w - mw) / 2, my = y + h - mh;
  if (glow) {
    const g = ctx.createRadialGradient(mx + mw / 2, my + mh / 2, 10, mx + mw / 2, my + mh / 2, Math.max(mw, mh) * 0.75);
    g.addColorStop(0, 'rgba(98,108,255,0.35)'); g.addColorStop(1, 'rgba(98,108,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.drawImage(m, mx, my, mw, mh); ctx.restore();
}

// Le pillole "E in più": icona nel cerchio e testo, due per riga.
function chips(ctx, list, y) {
  const gap = 20, cw = (W - 120 - gap) / 2, ch = 96;
  ctx.textAlign = 'center'; ctx.fillStyle = dim(0.5); ctx.font = '28px InterS'; ctx.fillText('E IN PIÙ', W / 2, y); ctx.textAlign = 'left';
  list.forEach((c, i) => {
    const x = 60 + (i % 2) * (cw + gap), cy = y + 30 + Math.floor(i / 2) * (ch + 18);
    rr(ctx, x, cy, cw, ch, ch / 2); ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fill();
    rr(ctx, x + 1, cy + 1, cw - 2, ch - 2, ch / 2); ctx.strokeStyle = dim(0.08); ctx.lineWidth = 2; ctx.stroke();
    const r = 34, ix = x + 14 + r, iy = cy + ch / 2;
    ctx.save(); ctx.shadowColor = c.colors[1]; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.arc(ix, iy, r, 0, 7); ctx.fillStyle = grad(ctx, ix - r, iy - r, ix + r, iy + r, c.colors); ctx.fill(); ctx.restore();
    topicIcon(ctx, c.icon, ix, iy, r * 1.1);
    ctx.fillStyle = WHITE; shrink(ctx, c.text, cw - 2 * r - 60, 34, 22, 'MontB'); ctx.fillText(c.text, ix + r + 20, iy + 12);
  });
}

function background(ctx) {
  ctx.fillStyle = '#09090f'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, 250, 20, W / 2, 250, 760);
  g.addColorStop(0, 'rgba(98,108,255,0.42)'); g.addColorStop(0.45, 'rgba(76,86,211,0.16)'); g.addColorStop(1, 'rgba(76,86,211,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // righe sottili verticali che svaniscono
  ctx.save(); ctx.strokeStyle = dim(0.035); ctx.lineWidth = 1.5;
  for (let x = 60; x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  const v = ctx.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(9,9,15,0)'); v.addColorStop(0.55, 'rgba(9,9,15,0.5)'); v.addColorStop(1, 'rgba(9,9,15,0.95)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); ctx.restore();
}

// La pillola in alto: logo nel cerchio, etichetta colorata e titolo.
function topPill(ctx, logo, kicker, title, y = 110) {
  ctx.font = '27px InterS'; const kw = ctx.measureText(kicker).width;
  ctx.font = '36px InterS'; const tw = ctx.measureText(title).width;
  const h = 120, cs = 84, w = 28 + cs + 26 + Math.max(kw, tw) + 52, x = W / 2 - w / 2;
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = 'rgba(20,20,30,0.85)'; ctx.fill();
  rr(ctx, x + 1, y + 1, w - 2, h - 2, h / 2); ctx.strokeStyle = dim(0.13); ctx.lineWidth = 2; ctx.stroke();
  const cx = x + 18 + cs / 2, cy = y + h / 2;
  ctx.beginPath(); ctx.arc(cx, cy, cs / 2, 0, 7); ctx.fillStyle = grad(ctx, cx - 40, cy - 40, cx + 40, cy + 40, ACCENT); ctx.fill();
  if (logo) { const lh = 48, lw = logo.width * lh / logo.height; ctx.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh); }
  const tx = cx + cs / 2 + 26;
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT[0]; ctx.font = '27px InterS'; ctx.fillText(kicker, tx, y + 50);
  ctx.fillStyle = WHITE; ctx.font = '36px InterS'; ctx.fillText(title, tx, y + 93);
}

// "Testo [Parola]": la parola in un riquadro colorato, un po' inclinato, con due tratti accanto.
function headline(ctx, text, word, y) {
  let size = 128;
  const measure = () => {
    ctx.font = `${size}px MontX`; const a = ctx.measureText(text).width, b = ctx.measureText(word).width;
    return { a, b, total: a + 34 + b + 70 };
  };
  let m = measure();
  while (m.total > W - 150 && size > 70) { size -= 2; m = measure(); }
  const left = W / 2 - m.total / 2;
  ctx.textAlign = 'left'; ctx.fillStyle = WHITE; ctx.font = `${size}px MontX`;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; ctx.fillText(text, left, y); ctx.restore();
  const bw = m.b + 70, bh = size * 1.12, bx = left + m.a + 34, by = y - size * 0.92;
  ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); ctx.rotate(-0.05);
  ctx.shadowColor = 'rgba(98,108,255,0.7)'; ctx.shadowBlur = 60;
  rr(ctx, -bw / 2, -bh / 2, bw, bh, 26); ctx.fillStyle = grad(ctx, 0, -bh / 2, 0, bh / 2, ACCENT); ctx.fill(); ctx.shadowBlur = 0;
  rr(ctx, -bw / 2 + 2, -bh / 2 + 2, bw - 4, bh - 4, 24); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = WHITE; ctx.textAlign = 'center'; ctx.fillText(word, 0, size * 0.36);
  ctx.restore();
  // i due tratti "che brillano" sopra a destra
  ctx.save(); ctx.strokeStyle = ACCENT[0]; ctx.lineWidth = 7; ctx.lineCap = 'round';
  const sx = bx + bw + 14, sy = by - 6;
  ctx.beginPath(); ctx.moveTo(sx, sy + 8); ctx.lineTo(sx + 18, sy - 22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 8, sy + 44); ctx.lineTo(sx + 44, sy + 32); ctx.stroke();
  ctx.restore();
}

function heart(ctx, x, y, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(0, 38); ctx.bezierCurveTo(-60, 0, -48, -46, -20, -40); ctx.bezierCurveTo(-8, -38, -2, -28, 0, -20);
  ctx.bezierCurveTo(2, -28, 8, -38, 20, -40); ctx.bezierCurveTo(48, -46, 60, 0, 0, 38); ctx.fill(); ctx.restore();
}
function subtitle(ctx, text, y) {
  shrink(ctx, text, W - 220, 44, 30, 'InterM');
  const tw = ctx.measureText(text).width, hs = 50, left = W / 2 - (tw + 22 + hs) / 2;
  ctx.textAlign = 'left'; ctx.fillStyle = dim(0.78); ctx.fillText(text, left, y);
  heart(ctx, left + tw + 22 + hs / 2, y - 14, hs, '#ff6b9a');
}

// La card che galleggia in basso.
function card(ctx, logo, y, h, header, right) {
  const x = 52, w = W - 104;
  ctx.save(); ctx.translate(W / 2, y + h / 2); ctx.rotate(-0.025); ctx.translate(-W / 2, -(y + h / 2));
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 80; ctx.shadowOffsetY = 30;
  rr(ctx, x, y, w, h, 46); ctx.fillStyle = grad(ctx, 0, y, 0, y + h, ['rgba(30,30,44,0.96)', 'rgba(17,17,25,0.96)']); ctx.fill(); ctx.restore();
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 46); ctx.strokeStyle = dim(0.1); ctx.lineWidth = 2; ctx.stroke();
  const cx = x + 66, cy = y + 74;
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 7); ctx.fillStyle = grad(ctx, cx - 30, cy - 30, cx + 30, cy + 30, ACCENT); ctx.fill();
  if (logo) { const lh = 34, lw = logo.width * lh / logo.height; ctx.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh); }
  ctx.textAlign = 'left'; ctx.fillStyle = WHITE; ctx.font = '44px MontX'; ctx.fillText(header, cx + 48, cy + 15);
  if (right) { ctx.textAlign = 'right'; ctx.fillStyle = dim(0.5); ctx.font = '28px InterM'; ctx.fillText(right, x + w - 44, cy + 10); ctx.textAlign = 'left'; }
  return { x, w, top: y + 140, done: () => ctx.restore() };
}

// Una riga "nascosta": numero, quadratino sfocato e due barre grigie.
function ghostRow(ctx, x, y, w, h, n, color) {
  rr(ctx, x, y, w, h, 30); ctx.fillStyle = 'rgba(255,255,255,0.025)'; ctx.fill();
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 30); ctx.strokeStyle = dim(0.05); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = dim(0.25); ctx.font = '46px MontB'; ctx.fillText(String(n), x + 36, y + h / 2 + 16);
  ctx.save(); ctx.filter = 'blur(7px)'; rr(ctx, x + 96, y + h / 2 - 38, 76, 76, 20); ctx.fillStyle = color; ctx.fill(); ctx.restore();
  rr(ctx, x + 200, y + h / 2 - 26, 260, 20, 10); ctx.fillStyle = dim(0.1); ctx.fill();
  rr(ctx, x + 200, y + h / 2 + 10, 360, 16, 8); ctx.fillStyle = dim(0.06); ctx.fill();
  rr(ctx, x + w - 150, y + h / 2 - 40, 110, 80, 22); ctx.strokeStyle = dim(0.08); ctx.lineWidth = 2; ctx.stroke();
}

// La riga in evidenza: bordo colorato, immagine, titolo, testo e il numero nel riquadro a destra.
function starRow(ctx, x, y, w, h, { n, img, title, text, badge, icon = 'star' }) {
  ctx.save(); ctx.shadowColor = 'rgba(98,108,255,0.45)'; ctx.shadowBlur = 50;
  rr(ctx, x - 14, y, w + 28, h, 34); ctx.fillStyle = grad(ctx, x, 0, x + w, 0, ['rgba(76,86,211,0.32)', 'rgba(40,40,70,0.55)']); ctx.fill(); ctx.restore();
  rr(ctx, x - 13, y + 1, w + 26, h - 2, 34); ctx.strokeStyle = ACCENT[0]; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = WHITE; ctx.font = '54px MontB'; ctx.fillText(String(n), x + 30, y + h / 2 + 19);
  const s = 112, ix = x + 90, iy = y + h / 2 - s / 2;
  rr(ctx, ix, iy, s, s, 28); ctx.fillStyle = '#15151f'; ctx.fill();
  if (img) { ctx.save(); rr(ctx, ix, iy, s, s, 28); ctx.clip(); const k = (s * 0.92) / Math.max(img.width, img.height); ctx.drawImage(img, ix + s / 2 - img.width * k / 2, iy + s / 2 - img.height * k / 2, img.width * k, img.height * k); ctx.restore(); }
  const bw = 190, bx = x + w - bw - 20;
  const tx = ix + s + 30, tmax = bx - tx - 20;
  ctx.fillStyle = WHITE; shrink(ctx, title, tmax, 52, 34, 'MontX'); ctx.fillText(title, tx, y + h / 2 - 4);
  ctx.fillStyle = dim(0.68); shrink(ctx, text, tmax, 30, 22, 'InterM'); ctx.fillText(text, tx, y + h / 2 + 42);
  ctx.save(); ctx.shadowColor = 'rgba(98,108,255,0.6)'; ctx.shadowBlur = 30;
  rr(ctx, bx, y + h / 2 - 66, bw, 132, 26); ctx.fillStyle = grad(ctx, 0, y, 0, y + h, ACCENT); ctx.fill(); ctx.restore();
  topicIcon(ctx, icon, bx + bw / 2, y + h / 2 - 28, 40);
  ctx.textAlign = 'center'; ctx.fillStyle = WHITE; shrink(ctx, badge, bw - 24, 46, 28, 'MontX'); ctx.fillText(badge, bx + bw / 2, y + h / 2 + 46); ctx.textAlign = 'left';
}

// Riga di una funzione: icona colorata, titolo, testo e un'etichetta a destra.
function featureRow(ctx, x, y, w, h, f, hot = false) {
  if (hot) {
    ctx.save(); ctx.shadowColor = 'rgba(98,108,255,0.45)'; ctx.shadowBlur = 50;
    rr(ctx, x - 14, y, w + 28, h, 34); ctx.fillStyle = grad(ctx, x, 0, x + w, 0, ['rgba(76,86,211,0.32)', 'rgba(40,40,70,0.55)']); ctx.fill(); ctx.restore();
    rr(ctx, x - 13, y + 1, w + 26, h - 2, 34); ctx.strokeStyle = ACCENT[0]; ctx.lineWidth = 3; ctx.stroke();
  } else {
    rr(ctx, x, y, w, h, 30); ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fill();
    rr(ctx, x + 1, y + 1, w - 2, h - 2, 30); ctx.strokeStyle = dim(0.06); ctx.lineWidth = 2; ctx.stroke();
  }
  const s = 88, ix = x + 30, iy = y + h / 2 - s / 2;
  ctx.save(); ctx.shadowColor = f.colors[1]; ctx.shadowBlur = 30;
  rr(ctx, ix, iy, s, s, 26); ctx.fillStyle = grad(ctx, ix, iy, ix + s, iy + s, f.colors); ctx.fill(); ctx.restore();
  topicIcon(ctx, f.icon, ix + s / 2, iy + s / 2, s * 0.52);
  ctx.font = '26px InterS'; const tagW = ctx.measureText(f.tag).width + 40, tagX = x + w - 30 - tagW;
  rr(ctx, tagX, y + h / 2 - 24, tagW, 48, 24); ctx.fillStyle = hot ? grad(ctx, tagX, 0, tagX + tagW, 0, ACCENT) : dim(0.08); ctx.fill();
  ctx.fillStyle = hot ? WHITE : dim(0.75); ctx.textAlign = 'center'; ctx.fillText(f.tag, tagX + tagW / 2, y + h / 2 + 9); ctx.textAlign = 'left';
  const tx = ix + s + 28, tmax = tagX - tx - 18;
  ctx.fillStyle = WHITE; shrink(ctx, f.title, tmax, 44, 30, 'MontX'); ctx.fillText(f.title, tx, y + h / 2 - 6);
  ctx.fillStyle = dim(0.62); shrink(ctx, f.text, tmax, 28, 20, 'InterM'); ctx.fillText(f.text, tx, y + h / 2 + 36);
}

export const HERO = {
  one: {
    kicker: '#COMMUNITY ITALIANA', pill: 'Dal 2022', text: 'Atterra su', word: 'Endless', sub: 'Il server che mette te al primo posto',
    chips: [
      { icon: 'dice', colors: ['#2fd5a0', '#159b74'], text: 'Minigiochi' },
      { icon: 'star', colors: ['#ffe08a', '#e09a1f'], text: 'Livelli con premi' },
      { icon: 'mic', colors: ['#7fd0ff', '#3498db'], text: 'Vocali al volo' },
      { icon: 'gift', colors: ['#ff8fb1', '#e0457b'], text: 'Eventi e Nitro' },
    ],
  },
  two: {
    kicker: '#SOLO SU ENDLESS', pill: 'Cose che non trovi altrove', text: 'Tutto', word: 'automatico', sub: 'Un bot fatto su misura, solo per noi',
    features: [
      { icon: 'bars', colors: ['#6f7bff', '#4752e0'], title: 'Dashboard tua', text: 'Livello, stelle e streak sul sito', tag: 'SITO' },
      { icon: 'sparkle', colors: ['#a77bff', '#7344e0'], title: 'Bot su misura', text: 'Ticket, partnership e livelli da soli', tag: 'AUTO', hot: true },
      { icon: 'flame', colors: ['#ffb03a', '#ff3d6e'], title: 'Streak e premi', text: 'Stelle ogni giorno, gradi da sbloccare', tag: 'OGNI GIORNO' },
      { icon: 'lock', colors: ['#2fd5a0', '#159b74'], title: 'Club privati', text: 'Chat e vocale per te e i tuoi amici', tag: 'PRIVATI' },
    ],
  },
};

export async function heroArt() {
  const [logo, planet, desk] = await load();
  // ── 1: la pillola, l'astronauta grande, "Atterra su Endless" e le cose in più
  const c1 = createCanvas(W, H), a = c1.getContext('2d');
  background(a);
  topPill(a, logo, HERO.one.kicker, HERO.one.pill, 70);
  mascot(a, planet, 200, 230, 680, 460);
  headline(a, HERO.one.text, HERO.one.word, 840);
  subtitle(a, HERO.one.sub, 945);
  chips(a, HERO.one.chips, 1050);
  // ── 2: "Tutto automatico", la scheda con le cose che ci sono solo da noi e l'astronauta appoggiato sopra
  const c2 = createCanvas(W, H), b = c2.getContext('2d');
  background(b);
  topPill(b, logo, HERO.two.kicker, HERO.two.pill, 70);
  headline(b, HERO.two.text, HERO.two.word, 345);
  subtitle(b, HERO.two.sub, 450);
  const k2 = card(b, logo, 690, 620, 'Solo su Endless', null);
  HERO.two.features.forEach((f, i) => featureRow(b, k2.x + 36, k2.top + i * 112, k2.w - 72, 100, f, f.hot));
  k2.done();
  mascot(b, desk, 720, 500, 300, 230, false);
  return [c1.toBuffer('image/png'), c2.toBuffer('image/png')];
}
