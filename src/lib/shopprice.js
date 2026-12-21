import { createCanvas, loadImage } from '@napi-rs/canvas';
import { png } from './season.js';
import './cards.js'; // registra i caratteri

// Le card dello shop sono le grafiche originali, con il prezzo scritto sopra
// ("Prezzo: 18000★"). Quando il prezzo cambia, il bot cerca quella riga nel
// riquadro bianco in basso, la copre con lo stesso bianco e la riscrive con
// lo stesso colore. Se non la trova, la card resta com'è (e lo dice).

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.22;
  ctx.stroke();
  ctx.fill();
}

// Trova la riga del prezzo: la prima riga di testo colorato dentro il riquadro bianco in basso.
function findPriceLine(data, W, H) {
  const x0 = Math.round(W * 0.15), x1 = Math.round(W * 0.85), edge = Math.round(W * 0.03);
  const isText = (i) => {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    // il viola/blu delle scritte (non il verde delle banconote, non i contorni neri)
    return b - g > 60 && b >= r && lumOf(r, g, b) < 175;
  };
  const isWhite = (i) => lumOf(data[i], data[i + 1], data[i + 2]) > 232;
  // il riquadro bianco: righe quasi tutte bianche nella zona bassa
  const rows = [];
  for (let y = Math.round(H * 0.6); y < Math.round(H * 0.97); y++) {
    let text = 0, white = 0, sides = 0;
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      if (isText(i)) text++; else if (isWhite(i)) { white++; if (x < x0 + edge || x >= x1 - edge) sides++; }
    }
    rows.push({ y, text, white, sides, n: x1 - x0 });
  }
  const bands = [];
  let cur = null;
  for (const r of rows) {
    // riga di testo nel riquadro: un po' di colore, tanto bianco (le zone blu dello sfondo sono quasi tutte colore)
    const textRow = r.text > r.n * 0.02 && r.text + r.white > r.n * 0.85 && r.sides > edge * 2 * 0.9;
    if (textRow) { cur ??= { y0: r.y, y1: r.y }; cur.y1 = r.y; } else if (cur) { bands.push(cur); cur = null; }
  }
  if (cur) bands.push(cur);
  // si uniscono i pezzi della stessa riga (puntini, accenti) e si buttano le briciole
  for (let k = bands.length - 1; k > 0; k--) if (bands[k].y0 - bands[k - 1].y1 <= Math.max(3, H * 0.004)) { bands[k - 1].y1 = bands[k].y1; bands.splice(k, 1); }
  for (let k = bands.length - 1; k >= 0; k--) if (bands[k].y1 - bands[k].y0 < H * 0.006) bands.splice(k, 1);
  // il prezzo è la riga grande sopra le due righe più piccole "Acquistalo o vedi / i vantaggi qua sotto",
  // con sopra solo bianco (il bordo del riquadro). Se non è proprio così, meglio non toccare niente.
  const hOf = (b) => b.y1 - b.y0 + 1;
  const blankAbove = (b) => {
    const from = b.y0 - Math.round(hOf(b) * 0.4);
    const list = rows.filter((r) => r.y >= from && r.y < b.y0 - hOf(b) * 0.12); // senza la sfumatura delle lettere
    return list.length > 0 && list.every((r) => r.white > r.n * 0.9);
  };
  const band = bands.find((b, k) => {
    const [l1, l2] = [bands[k + 1], bands[k + 2]];
    return hOf(b) >= H * 0.025 && l1 && l2 && blankAbove(b)
      && l1.y0 - b.y1 < hOf(b) * 1.2 && l2.y0 - l1.y1 < hOf(b)
      && hOf(l1) < hOf(b) * 0.85 && hOf(l2) < hOf(b) * 0.85;
  });
  if (!band) return null;
  let bx0 = W, bx1 = 0;
  const textPx = [], whitePx = [];
  for (let y = band.y0; y <= band.y1; y++) {
    for (let x = Math.round(W * 0.1); x < Math.round(W * 0.9); x++) {
      const i = (y * W + x) * 4;
      if (isText(i)) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); textPx.push(i); } else if (isWhite(i)) whitePx.push(i);
    }
  }
  const median = (list) => {
    const pick = (k) => list.map((i) => data[i + k]).sort((a, b) => a - b)[Math.floor(list.length / 2)];
    return `rgb(${pick(0)}, ${pick(1)}, ${pick(2)})`;
  };
  // la scritta è centrata nella card
  if (bx1 - bx0 < W * 0.3 || Math.abs((bx0 + bx1) / 2 - W / 2) > W * 0.06) return null;
  return { x0: bx0, x1: bx1, y0: band.y0, y1: band.y1, ink: median(textPx), paper: median(whitePx) };
}

export async function repriceCard(buffer, price) {
  const img = await loadImage(buffer);
  const W = img.width, H = img.height;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const line = findPriceLine(ctx.getImageData(0, 0, W, H).data, W, H);
  if (!line) return { buffer, changed: false };
  const h = line.y1 - line.y0 + 1;
  const pad = Math.ceil(h * 0.18);
  ctx.fillStyle = line.paper;
  ctx.fillRect(line.x0 - pad, line.y0 - pad, line.x1 - line.x0 + pad * 2, h + pad * 2);
  // testo alto come quello di prima, centrato nello stesso punto
  const text = `Prezzo: ${price}`;
  let size = h * 1.22;
  ctx.font = `${size}px MontX`;
  const starR = h * 0.52, gap = h * 0.12;
  const max = W * 0.68;
  // un po' stretto e più spesso, come il carattere delle card
  const SX = 0.88;
  let width = ctx.measureText(text).width * SX + gap + starR * 2;
  if (width > max) { size *= max / width; ctx.font = `${size}px MontX`; width = max; }
  const cx = (line.x0 + line.x1) / 2, cy = (line.y0 + line.y1) / 2;
  const left = cx - width / 2;
  ctx.fillStyle = line.ink; ctx.strokeStyle = line.ink;
  ctx.textBaseline = 'middle';
  ctx.save(); ctx.translate(left, cy + size * 0.04); ctx.scale(SX, 1);
  ctx.lineWidth = size * 0.04; ctx.lineJoin = 'round';
  ctx.strokeText(text, 0, 0); ctx.fillText(text, 0, 0);
  ctx.restore();
  star(ctx, left + width - starR, cy - h * 0.02, starR * (size / (h * 1.22)));
  return { buffer: png(c), changed: true };
}
